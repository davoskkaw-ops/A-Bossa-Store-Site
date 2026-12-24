import { beforeEach, describe, expect, it, vi } from 'vitest';
import { linhaDoPagamento, situacaoDoPedido } from '@/app/(loja)/conta/situacao';
import { toOrderView } from '@/components/store/data';
import { getState, resetState } from '@/lib/data/store';
import type { Address, Order } from '@/lib/data/types';
import { recebimentoEmAberto, valorPago } from '@/lib/domain/recebimento';
import { restanteADevolver, totalDevolvido } from '@/lib/domain/reembolso';
import { podeTentarDeNovo } from '@/lib/domain/tentativas';
import { cancelarPedido, iniciarSeparacao, resolverConciliacao } from '@/lib/services/fulfillment';
import { createCheckout } from '@/lib/services/checkout';
import { applyPaymentEvent, expireOverduePix, releaseExpiredReservations } from '@/lib/services/payments';
import { aceitarRecebido, devolverRecebido } from '@/lib/services/recebimento';

vi.mock('server-only', () => ({}));

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const SKU = 'CAM-LIN-MAR-M';
const lines = [{ productId: 'p-camisa-linho', variantId: SKU, qty: 1 }];
const T0 = new Date('2026-12-23T12:00:00Z');
const min = (m: number) => new Date(T0.getTime() + m * 60_000);
const TOTAL = 20100;
const MOTIVO = 'Conferido no extrato do provedor';
const GESTAO = 'Gestão demonstração';
const texto = (t: string) => t.replace(/\s/g, ' ');

let id: string;
let cliente: { id: string; name: string; email: string };
const pedido = (): Order => getState().orders.find((o) => o.id === id)!;
const peca = () => getState().products.flatMap((p) => p.variants).find((v) => v.sku === SKU)!;
const comprar = (key: string, now: Date, extra: Partial<Parameters<typeof createCheckout>[0]> = {}) =>
  createCheckout({ customer: cliente, lines, address, method: 'pix', idempotencyKey: key, now, env, ...extra });
const avisar = (eventId: string, amountCents: number, now: Date, extra: Partial<Parameters<typeof applyPaymentEvent>[0]> = {}) =>
  applyPaymentEvent({ eventId, orderId: id, providerRef: 'pag-1', status: 'aprovado', amountCents, ...extra }, now);
const mensagens = (kind: string) => (getState().orderEmails ?? []).filter((m) => m.orderId === id && m.kind === kind);

beforeEach(async () => {
  resetState();
  getState().products = structuredClone(getState().products);
  const u = getState().users.find((x) => x.roles.includes('cliente'))!;
  cliente = { id: u.id, name: u.name, email: u.email };
  const r = await comprar('divergente-1', T0);
  if (!r.ok) throw new Error('checkout deveria passar');
  id = r.orderId;
});

describe('P1: o valor de fato recebido fica no pedido', () => {
  it('guarda quanto entrou e quando, sem aprovar nem perder a reserva', async () => {
    const antes = peca().stock;
    await avisar('ev-1', 20000, min(2));
    expect(pedido().received).toMatchObject({ amountCents: 20000, orderTotalCents: TOTAL, at: min(2).toISOString() });
    expect(pedido().payment.status).toBe('pendente');
    expect(pedido().reconciliationNeeded).toBe(true);
    expect(peca()).toMatchObject({ stock: antes, reserved: 1 });
    expect(texto(pedido().events.at(-1)!.text)).toBe('Recebemos R$ 200,00, diferente do total do pedido, de R$ 201,00. A loja está conferindo.');
  });

  it('não vence como não pago, segura a reserva e não aceita nova cobrança', async () => {
    await avisar('ev-1', 20000, min(2));
    await releaseExpiredReservations(min(90));
    await expireOverduePix(min(90));
    expect(pedido().payment.status).toBe('pendente');
    expect(pedido().fulfillment).toBe('a_separar');
    expect(peca().reserved).toBe(1);
    expect(podeTentarDeNovo(pedido())).toBe(false);
    for (const extra of [{}, { pedidoId: id }, { method: 'cartao' as const }]) {
      const r = await comprar(`nova-${JSON.stringify(extra)}`, min(91), extra);
      expect(r).toMatchObject({ ok: true, orderId: id, duplicate: true, jaAberto: true });
    }
    expect(getState().orders.filter((o) => o.customerId === cliente.id && o.createdAt === T0.toISOString())).toHaveLength(1);
    expect(pedido().previousPayments).toBeUndefined();
    expect(peca().reserved).toBe(1);
  });

  it('valor diferente em Pix que já tinha vencido também espera a decisão', async () => {
    await expireOverduePix(min(31));
    expect(pedido().payment.status).toBe('expirado');
    await avisar('ev-tarde', 25000, min(40));
    expect(recebimentoEmAberto(pedido())?.amountCents).toBe(25000);
    expect(podeTentarDeNovo(pedido())).toBe(false);
    // Repetir a mesma confirmação não pode dizer que o pagamento não aconteceu.
    expect(await comprar('divergente-1', min(41))).toMatchObject({ ok: true, orderId: id, jaAberto: true });
    expect(aceitarRecebido(getState(), id, { motivo: MOTIVO, diferencaDevolvida: true }, GESTAO, min(42)).ok).toBe(true);
    expect(pedido()).toMatchObject({ fulfillment: 'a_separar', reconciliationNeeded: false, stockConsumed: true });
  });

  it('aviso repetido do mesmo pagamento não muda nada, com o mesmo evento ou com outro', async () => {
    await avisar('ev-1', 20000, min(2));
    const foto = JSON.stringify(pedido());
    expect(await avisar('ev-1', 20000, min(3))).toMatchObject({ duplicate: true });
    await avisar('ev-2', 20000, min(3));
    expect(JSON.stringify(pedido())).toBe(foto);
    expect(aceitarRecebido(getState(), id, { motivo: MOTIVO }, GESTAO, min(4)).ok).toBe(true);
    const aceito = JSON.stringify(pedido());
    await avisar('ev-3', 20000, min(5));
    expect(JSON.stringify(pedido())).toBe(aceito);
  });

  it('outro pagamento do mesmo pedido soma ao que já entrou', async () => {
    await avisar('ev-1', 20000, min(2));
    await avisar('ev-2', 100, min(3), { providerRef: 'pag-2' });
    expect(pedido().received?.amountCents).toBe(TOTAL);
    expect(pedido().payment.status).toBe('pendente');
    expect(aceitarRecebido(getState(), id, { motivo: MOTIVO }, GESTAO, min(4)).ok).toBe(true);
    expect(pedido()).toMatchObject({ totalCents: TOTAL, discountCents: 0 });
  });

  it('recusa ou vencimento avisado depois não apaga o dinheiro que entrou', async () => {
    await avisar('ev-1', 20000, min(2));
    await avisar('ev-2', 20000, min(3), { status: 'expirado' });
    expect(pedido().payment.status).toBe('pendente');
    expect(peca().reserved).toBe(1);
  });

  it('valor diferente em uma tentativa trocada volta a ser o pagamento do pedido, à espera da decisão', async () => {
    const ref = pedido().payment.providerRef;
    await comprar('divergente-2', min(3), { method: 'cartao' });
    expect(pedido().payment.method).toBe('cartao');
    await avisar('ev-antiga', 15000, min(5), { providerRef: ref });
    expect(pedido().payment).toMatchObject({ method: 'pix', providerRef: ref });
    expect(recebimentoEmAberto(pedido())?.amountCents).toBe(15000);
    expect(peca().reserved).toBe(1);
  });
});

describe('P1: aceitar o valor recebido', () => {
  it('a menos: aprova, baixa o estoque uma vez e registra a diferença como desconto da loja', async () => {
    const antes = peca().stock;
    await avisar('ev-1', 15000, min(2));
    const r = aceitarRecebido(getState(), id, { motivo: MOTIVO }, GESTAO, min(3));
    expect(r.ok).toBe(true);
    const o = pedido();
    expect(o).toMatchObject({ totalCents: 15000, discountCents: 5100, storeDiscountCents: 5100, reconciliationNeeded: false, stockConsumed: true, fulfillment: 'a_separar' });
    expect(o.subtotalCents - o.discountCents + o.shippingCents).toBe(o.totalCents);
    expect(o.payment.status).toBe('aprovado');
    expect(o.received?.decision).toMatchObject({ result: 'aceito', by: GESTAO, at: min(3).toISOString(), reason: MOTIVO });
    expect(peca()).toMatchObject({ stock: antes - 1, reserved: 0 });
    expect(restanteADevolver(o)).toBe(15000);
    expect(mensagens('pagamento_confirmado')).toHaveLength(1);
    expect(iniciarSeparacao(getState(), id, GESTAO, min(4)).ok).toBe(true);
  });

  it('a mais: só aceita com a diferença devolvida no mesmo ato, e a conta fecha', async () => {
    await avisar('ev-1', 25000, min(2));
    const recusa = aceitarRecebido(getState(), id, { motivo: MOTIVO }, GESTAO, min(3));
    expect(recusa.ok).toBe(false);
    expect(pedido().payment.status).toBe('pendente');
    expect(aceitarRecebido(getState(), id, { motivo: MOTIVO, diferencaDevolvida: true }, GESTAO, min(3)).ok).toBe(true);
    const o = pedido();
    expect(o).toMatchObject({ totalCents: TOTAL, discountCents: 0 });
    expect(o.payment.status).toBe('aprovado');
    expect(o.refunds).toMatchObject([{ amountCents: 4900, actor: GESTAO }]);
    expect(valorPago(o)).toBe(25000);
    expect(totalDevolvido(o)).toBe(4900);
    expect(restanteADevolver(o)).toBe(TOTAL);
    expect(texto(mensagens('pagamento_confirmado')[0].text)).toContain('Valor pago por Pix: R$ 250,00');
    expect(mensagens('devolucao')).toHaveLength(1);
  });

  it('sem estoque para um pedido que perdeu a reserva, não aceita', async () => {
    await expireOverduePix(min(31));
    await avisar('ev-1', 15000, min(40));
    peca().stock = 0;
    const r = aceitarRecebido(getState(), id, { motivo: MOTIVO }, GESTAO, min(41));
    expect(r).toMatchObject({ ok: false });
    expect(pedido().payment.status).toBe('pendente');
    expect(recebimentoEmAberto(pedido())).toBeDefined();
  });
});

describe('P1: devolver o valor recebido', () => {
  it('registra o valor recebido, e não o total, cancela o pedido e libera a reserva', async () => {
    const antes = peca().stock;
    await avisar('ev-1', 15000, min(2));
    expect(devolverRecebido(getState(), id, { motivo: MOTIVO, devolvido: true }, GESTAO, min(3)).ok).toBe(true);
    const o = pedido();
    expect(o.payment.status).toBe('estornado');
    expect(o.fulfillment).toBe('cancelado');
    expect(o.reconciliationNeeded).toBe(false);
    expect(o.refunds).toMatchObject([{ amountCents: 15000, reason: MOTIVO, actor: GESTAO }]);
    expect(totalDevolvido(o)).toBe(15000);
    expect(restanteADevolver(o)).toBe(0);
    expect(peca()).toMatchObject({ stock: antes, reserved: 0 });
    expect(texto(mensagens('devolucao')[0].text)).toContain('R$ 150,00');
    expect(mensagens('pagamento_confirmado')).toHaveLength(0);
  });

  it('estorno avisado pelo provedor antes da decisão devolve o valor recebido', async () => {
    await avisar('ev-1', 15000, min(2));
    await avisar('ev-2', 15000, min(3), { status: 'estornado' });
    expect(pedido()).toMatchObject({ fulfillment: 'cancelado', reconciliationNeeded: false });
    expect(pedido().refunds).toMatchObject([{ amountCents: 15000, actor: 'pagamento' }]);
    expect(peca().reserved).toBe(0);
  });
});

describe('P1: quem decide, uma vez só', () => {
  it('motivo e confirmação são obrigatórios', async () => {
    await avisar('ev-1', 15000, min(2));
    expect(aceitarRecebido(getState(), id, { motivo: ' ' }, GESTAO, min(3)).ok).toBe(false);
    expect(devolverRecebido(getState(), id, { motivo: MOTIVO, devolvido: false }, GESTAO, min(3)).ok).toBe(false);
    expect(devolverRecebido(getState(), id, { motivo: '', devolvido: true }, GESTAO, min(3)).ok).toBe(false);
    expect(recebimentoEmAberto(pedido())).toBeDefined();
  });

  it('segunda decisão é recusada e não devolve nem baixa de novo', async () => {
    await avisar('ev-1', 25000, min(2));
    aceitarRecebido(getState(), id, { motivo: MOTIVO, diferencaDevolvida: true }, GESTAO, min(3));
    const foto = JSON.stringify([pedido(), peca()]);
    expect(aceitarRecebido(getState(), id, { motivo: MOTIVO, diferencaDevolvida: true }, GESTAO, min(4)).ok).toBe(false);
    expect(devolverRecebido(getState(), id, { motivo: MOTIVO, devolvido: true }, GESTAO, min(4)).ok).toBe(false);
    expect(JSON.stringify([pedido(), peca()])).toBe(foto);
  });

  it('enquanto espera, cancelar e resolver pela conciliação comum são recusados', async () => {
    await avisar('ev-1', 15000, min(2));
    expect(cancelarPedido(getState(), id, 'Desisti', 'cliente', min(3)).ok).toBe(false);
    for (const d of ['liberar', 'estornar'] as const) expect(resolverConciliacao(getState(), id, d, MOTIVO, GESTAO, min(3)).ok).toBe(false);
    expect(iniciarSeparacao(getState(), id, GESTAO, min(3)).ok).toBe(false);
  });

  it('o motivo fica só com a gestão', async () => {
    await avisar('ev-1', 15000, min(2));
    aceitarRecebido(getState(), id, { motivo: MOTIVO }, GESTAO, min(3));
    expect(pedido().events.filter((e) => e.text.includes(MOTIVO)).every((e) => e.soGestao)).toBe(true);
    expect(getState().audit.at(-1)).toMatchObject({ actor: GESTAO, area: 'pedidos' });
    expect(JSON.stringify(toOrderView(pedido(), getState().products))).not.toContain(MOTIVO);
  });
});

describe('P1: o que a pessoa lê', () => {
  it('pedido e conta dizem quanto entrou e não oferecem o Pix de novo', async () => {
    await avisar('ev-1', 15000, min(2));
    const v = toOrderView(pedido(), getState().products);
    expect(v.recebidoDiferente).toEqual({ recebidoCents: 15000, totalCents: TOTAL });
    expect(v.pixCopyPaste).toBeUndefined();
    expect(v.podeTentarDeNovo).toBe(false);
    for (const quando of [min(3), min(500)]) {
      const s = situacaoDoPedido(v, quando);
      expect(s).toMatchObject({ aguardaPagamento: false, etapas: 0, destaque: { texto: 'Pagamento em conferência' } });
      expect(texto(linhaDoPagamento(v, s))).toBe('Recebemos R$ 150,00, diferente do total de R$ 201,00. A loja está conferindo e fala com você.');
    }
  });

  it('depois da decisão a conferência some', async () => {
    await avisar('ev-1', 15000, min(2));
    devolverRecebido(getState(), id, { motivo: MOTIVO, devolvido: true }, GESTAO, min(3));
    const v = toOrderView(pedido(), getState().products);
    expect(v).toMatchObject({ recebidoDiferente: undefined, devolvidoCents: 15000, paymentStatus: 'estornado' });
    expect(situacaoDoPedido(v, min(4)).pagamento.texto).toBe('Estornado');
  });
});
