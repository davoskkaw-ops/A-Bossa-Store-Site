import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fraseDoCancelado } from '@/app/(loja)/conta/situacao';
import { toOrderView } from '@/components/store/data';
import { getState, resetState } from '@/lib/data/store';
import type { Address, Order } from '@/lib/data/types';
import { cancelarPedidoComCobranca } from '@/lib/services/cancelamento';
import { createCheckout } from '@/lib/services/checkout';
import { cancelarPedido, iniciarSeparacao } from '@/lib/services/fulfillment';
import { applyPaymentEvent } from '@/lib/services/payments';

vi.mock('server-only', () => ({}));

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const simulado = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const provedor = { NODE_ENV: 'test', MERCADO_PAGO_ACCESS_TOKEN: 'token-inventado' } as NodeJS.ProcessEnv;
const SKU = 'CAM-LIN-MAR-M';
const T0 = new Date('2026-12-23T12:00:00Z');
const min = (m: number) => new Date(T0.getTime() + m * 60_000);

let cliente: { id: string; name: string; email: string };
const pedido = (id: string): Order => getState().orders.find((o) => o.id === id)!;
const peca = () => getState().products.flatMap((p) => p.variants).find((v) => v.sku === SKU)!;
const historico = (id: string) => pedido(id).events.map((e) => e.text).join('\n');
const avisos = () => getState().audit.filter((a) => a.area === 'integracoes').map((a) => a.text);
const comprar = (env: NodeJS.ProcessEnv) =>
  createCheckout({ customer: cliente, lines: [{ productId: 'p-camisa-linho', variantId: SKU, qty: 1 }], address, method: 'pix', idempotencyKey: 'cancelar-1', now: T0, env });
const cancelar = (id: string, env: NodeJS.ProcessEnv) =>
  cancelarPedidoComCobranca(id, (s) => cancelarPedido(s, id, 'Desisti da compra', 'Gestão', min(3)), min(3), env);

/** Provedor de teste: cria o Pix e responde ao encerramento com o que o teste pedir. */
function provedorDeTeste(aoEncerrar: () => Response) {
  const chamadas: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    chamadas.push(`${init.method} ${url}`);
    return init.method === 'PUT' ? aoEncerrar() : Response.json({ id: 'mp-77', point_of_interaction: { transaction_data: { qr_code: 'codigo' } } });
  });
  return chamadas;
}

beforeEach(() => {
  resetState();
  getState().products = structuredClone(getState().products);
  const u = getState().users.find((x) => x.roles.includes('cliente'))!;
  cliente = { id: u.id, name: u.name, email: u.email };
});
afterEach(() => vi.unstubAllGlobals());

describe('P3: cancelar o pedido encerra a cobrança no provedor', () => {
  it('chama o provedor e só escreve que encerrou depois da confirmação', async () => {
    const chamadas = provedorDeTeste(() => Response.json({ id: 'mp-77', status: 'cancelled' }));
    const c = await comprar(provedor);
    if (!c.ok) throw new Error(c.errors.join());
    const r = await cancelar(c.orderId, provedor);
    expect(r).toMatchObject({ ok: true, cobrancaAberta: false });
    expect(chamadas.at(-1)).toBe('PUT https://api.mercadopago.com/v1/payments/mp-77');
    expect(pedido(c.orderId)).toMatchObject({ fulfillment: 'cancelado', chargeToClose: undefined });
    expect(historico(c.orderId)).toContain('Cobrança encerrada');
    expect(fraseDoCancelado(toOrderView(pedido(c.orderId)))).toBe('Este pedido foi encerrado sem cobrança.');
    expect(peca().reserved).toBe(0);
    expect(avisos()).toEqual([]);
  });

  it.each([
    ['recusa', () => new Response('', { status: 400 })],
    ['responde sem confirmar', () => Response.json({ id: 'mp-77', status: 'pending' })],
    ['não responde', () => { throw new Error('sem rede'); }],
  ])('quando o provedor %s, o pedido fica cancelado, a reserva sai e a gestão é avisada', async (_nome, resposta) => {
    provedorDeTeste(resposta);
    const c = await comprar(provedor);
    if (!c.ok) throw new Error(c.errors.join());
    const r = await cancelar(c.orderId, provedor);
    expect(r).toMatchObject({ ok: true, cobrancaAberta: true });
    const o = pedido(c.orderId);
    expect(o).toMatchObject({ fulfillment: 'cancelado', chargeToClose: { ref: 'mp-77' } });
    expect(o.payment.status).toBe('expirado');
    expect(peca().reserved).toBe(0);
    expect(historico(c.orderId)).not.toContain('Cobrança encerrada');
    expect(fraseDoCancelado(toOrderView(o))).toBe('Nada foi cobrado até agora, mas a cobrança ainda não foi encerrada. Não pague o código Pix deste pedido.');
    expect(o.events.find((e) => /pode ser paga/.test(e.text))).toMatchObject({ soGestao: true });
    expect(avisos()).toEqual([`Pedido #${o.number} cancelado: o provedor não confirmou o encerramento da cobrança, e ela ainda pode ser paga.`]);

    // Pago depois do cancelamento: conciliação antes da expedição.
    const antes = peca().stock;
    await applyPaymentEvent({ eventId: 'tarde', orderId: o.id, providerRef: 'mp-77', status: 'aprovado', amountCents: o.totalCents }, min(10));
    expect(o).toMatchObject({ reconciliationNeeded: true, chargeToClose: undefined, payment: { status: 'aprovado' } });
    expect(peca().stock).toBe(antes - 1);
    expect(iniciarSeparacao(getState(), o.id, 'Expedição', min(11)).ok).toBe(false);
  });

  it('na simulação o cancelamento da cobrança é confirmado', async () => {
    const c = await comprar(simulado);
    if (!c.ok) throw new Error(c.errors.join());
    expect(await cancelar(c.orderId, simulado)).toMatchObject({ ok: true, cobrancaAberta: false });
    expect(historico(c.orderId)).toContain('Cobrança encerrada');
  });

  it('cancelar sem falar com o provedor não afirma que a cobrança foi encerrada', async () => {
    const c = await comprar(simulado);
    if (!c.ok) throw new Error(c.errors.join());
    cancelarPedido(getState(), c.orderId, 'Desisti da compra', 'Gestão', min(3));
    expect(historico(c.orderId)).not.toContain('Cobrança encerrada');
    expect(pedido(c.orderId).chargeToClose).toBeDefined();
  });

  it('recusa do cancelamento não chega ao provedor', async () => {
    const chamadas = provedorDeTeste(() => Response.json({ status: 'cancelled' }));
    const c = await comprar(provedor);
    if (!c.ok) throw new Error(c.errors.join());
    pedido(c.orderId).payment.status = 'aprovado';
    expect((await cancelar(c.orderId, provedor)).ok).toBe(false);
    expect(chamadas).toHaveLength(1);
  });

  it('pedido cancelado enquanto o Pix era gerado: a cobrança que nasceu é encerrada', async () => {
    const chamadas: string[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      chamadas.push(String(init.method));
      if (init.method === 'PUT') return Response.json({ status: 'cancelled' });
      const o = getState().orders.at(-1)!;
      cancelarPedido(getState(), o.id, 'Desisti da compra', 'cliente', min(1));
      return Response.json({ id: 'mp-88' });
    });
    const c = await comprar(provedor);
    expect(c.ok).toBe(false);
    expect(chamadas).toEqual(['POST', 'PUT']);
    const o = getState().orders.at(-1)!;
    expect(o).toMatchObject({ fulfillment: 'cancelado', chargeToClose: undefined, payment: { status: 'expirado', providerRef: 'mp-88' } });
    expect(o.payment.pixCopyPaste).toBeUndefined();
  });
});
