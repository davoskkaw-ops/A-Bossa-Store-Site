import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listarClientes } from '@/components/admin/clientes';
import { getState, resetState } from '@/lib/data/store';
import type { Address, Order } from '@/lib/data/types';
import { conciliarPedidos, movimentoDoPedido, resumoConciliacao, valorDaVendaCents } from '@/lib/domain/finance';
import { resumoPeriodo, serieDiaria } from '@/lib/services/admin-catalog';
import { createCheckout } from '@/lib/services/checkout';
import { applyPaymentEvent } from '@/lib/services/payments';
import { aceitarRecebido, devolverRecebido } from '@/lib/services/recebimento';

vi.mock('server-only', () => ({}));

// Pagamento que entrou com valor diferente do total: depois da decisão da gestão, vendas, lucro, conciliação e o total
// do cliente contam o dinheiro que de fato entrou e saiu. Pedido de R$ 189,00 mais R$ 12,00 de frete; custo de R$ 72,00.
const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const lines = [{ productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 1 }];
const T0 = new Date('2026-12-23T12:00:00Z');
const min = (m: number) => new Date(T0.getTime() + m * 60_000);
const HOJE = new Date('2026-12-24T15:00:00.000Z');
const MOTIVO = 'Conferido no extrato do provedor';
const GESTAO = 'Gestão demonstração';

let id: string;
let clienteId: string;
const pedido = (): Order => getState().orders.find((o) => o.id === id)!;

beforeEach(async () => {
  resetState();
  getState().products = structuredClone(getState().products);
  const u = getState().users.find((x) => x.roles.includes('cliente'))!;
  clienteId = u.id;
  const r = await createCheckout({ customer: { id: u.id, name: u.name, email: u.email }, lines, address, method: 'pix', idempotencyKey: 'uniao-1', now: T0, env });
  if (!r.ok) throw new Error('checkout deveria passar');
  id = r.orderId;
  expect(pedido().totalCents).toBe(20100);
});

/** Deixa só o pedido do teste, para as somas da loja falarem dele. */
const somas = () => {
  const s = getState();
  s.orders = [pedido()];
  const r = resumoPeriodo(s, HOJE, 7);
  const c = resumoConciliacao(s.orders);
  return {
    vendas: r.vendasCents,
    lucro: r.lucroCents,
    serie: serieDiaria(s, HOJE, 7).reduce((soma, p) => soma + p.vendasCents, 0),
    recebido: c.recebidoCents,
    devolvido: c.devolvidoCents,
    liquido: c.liquidoCents,
    cliente: listarClientes(s).find((x) => x.id === clienteId)?.pagoCents ?? 0,
    divergencias: conciliarPedidos(s.orders).map((d) => d.tipo),
  };
};

describe('valor aceito pela gestão nas contas da loja', () => {
  it('a mais, com a diferença devolvida: entra o que foi pago, sai a diferença e sobra o total do pedido', async () => {
    await applyPaymentEvent({ eventId: 'ev-1', orderId: id, providerRef: 'pag-1', status: 'aprovado', amountCents: 25000 }, min(2));
    expect(aceitarRecebido(getState(), id, { motivo: MOTIVO, diferencaDevolvida: true }, GESTAO, min(3)).ok).toBe(true);
    expect(valorDaVendaCents(pedido())).toBe(25000);
    expect(movimentoDoPedido(pedido())).toMatchObject({ vendaCents: 25000, devolvidoCents: 4900, desfeito: false });
    expect(somas()).toEqual({ vendas: 20100, lucro: 11700, serie: 20100, recebido: 25000, devolvido: 4900, liquido: 20100, cliente: 20100, divergencias: [] });
  });

  it('a menos, aceito: vale o valor recebido, e a diferença é desconto da loja', async () => {
    await applyPaymentEvent({ eventId: 'ev-1', orderId: id, providerRef: 'pag-1', status: 'aprovado', amountCents: 15000 }, min(2));
    expect(aceitarRecebido(getState(), id, { motivo: MOTIVO }, GESTAO, min(3)).ok).toBe(true);
    expect(valorDaVendaCents(pedido())).toBe(15000);
    expect(somas()).toEqual({ vendas: 15000, lucro: 6600, serie: 15000, recebido: 15000, devolvido: 0, liquido: 15000, cliente: 15000, divergencias: [] });
  });

  it('devolvido e cancelado: entrou e saiu o valor recebido, e não o total do pedido', async () => {
    await applyPaymentEvent({ eventId: 'ev-1', orderId: id, providerRef: 'pag-1', status: 'aprovado', amountCents: 15000 }, min(2));
    expect(devolverRecebido(getState(), id, { motivo: MOTIVO, devolvido: true }, GESTAO, min(3)).ok).toBe(true);
    expect(valorDaVendaCents(pedido())).toBe(15000);
    expect(movimentoDoPedido(pedido())).toMatchObject({ vendaCents: 15000, devolvidoCents: 15000, desfeito: true });
    const s = somas();
    expect(s).toMatchObject({ vendas: 0, lucro: 0, serie: 0, recebido: 15000, devolvido: 15000, liquido: 0, cliente: 0 });
  });

  it('enquanto a gestão não decide, o dinheiro não entra nas vendas e a conciliação diz o que espera', async () => {
    await applyPaymentEvent({ eventId: 'ev-1', orderId: id, providerRef: 'pag-1', status: 'aprovado', amountCents: 15000 }, min(2));
    expect(somas()).toMatchObject({ vendas: 0, lucro: 0, serie: 0, recebido: 0, liquido: 0, cliente: 0, divergencias: ['valor_recebido_diferente'] });
    const [d] = conciliarPedidos([pedido()]);
    expect(d.texto.replace(/\s/g, ' ')).toBe('Entraram R$ 150,00 e o total é R$ 201,00: aceite ou devolva no pedido');
  });

  it('pagamento que chega depois do vencimento continua com o aviso próprio', async () => {
    const o = pedido();
    o.reconciliationNeeded = true;
    expect(conciliarPedidos([o]).map((d) => d.texto)).toEqual(['Pagamento a conferir no pedido']);
  });
});
