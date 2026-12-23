import { beforeEach, describe, expect, it } from 'vitest';
import { resetState, getState } from '@/lib/data/store';
import { createCheckout } from '@/lib/services/checkout';
import { applyPaymentEvent, releaseExpiredReservations } from '@/lib/services/payments';
import type { Address } from '@/lib/data/types';

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const customer = { id: 'u-test', name: 'Teste', email: 't@t.com' };
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const lines = [{ productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 1 }];

function variantStock(sku: string) {
  const v = getState().products.flatMap((p) => p.variants).find((x) => x.sku === sku)!;
  return { stock: v.stock, reserved: v.reserved };
}

beforeEach(() => resetState());

describe('checkout Pix (simulado)', () => {
  it('cria pedido, reserva estoque e gera Pix', async () => {
    const before = variantStock('CAM-LIN-MAR-M');
    const r = await createCheckout({ customer, lines, address, method: 'pix', idempotencyKey: 'k1', now: new Date(), env });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pix?.simulated).toBe(true);
    expect(r.totals.totalCents).toBe(18900 + 1200);
    expect(variantStock('CAM-LIN-MAR-M').reserved).toBe(before.reserved + 1);
  });

  it('clique repetido com a mesma chave não cria segundo pedido', async () => {
    const a = await createCheckout({ customer, lines, address, method: 'pix', idempotencyKey: 'dup', now: new Date(), env });
    const b = await createCheckout({ customer, lines, address, method: 'pix', idempotencyKey: 'dup', now: new Date(), env });
    expect(a.ok && b.ok && a.orderId === b.orderId).toBe(true);
    expect(getState().orders.filter((o) => o.payment.idempotencyKey === 'dup')).toHaveLength(1);
  });

  it('recusa item sem estoque sem reservar nada parcial', async () => {
    const before = variantStock('CAM-LIN-MAR-GG');
    const r = await createCheckout({
      customer,
      lines: [...lines, { productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-GG', qty: 1 }],
      address, method: 'pix', idempotencyKey: 'sem-estoque', now: new Date(), env,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.shortages?.[0].variantId).toBe('CAM-LIN-MAR-GG');
    expect(variantStock('CAM-LIN-MAR-M').reserved).toBe(0);
    expect(variantStock('CAM-LIN-MAR-GG')).toEqual(before);
  });

  it('CEP fora da área recusa com mensagem, sem zerar o frete', async () => {
    const r = await createCheckout({ customer, lines, address: { ...address, cep: '01310100' }, method: 'pix', idempotencyKey: 'cep', now: new Date(), env });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toContain('indisponível');
  });

  it('aprovação consome estoque uma vez e avisos repetidos não mudam nada', async () => {
    const r = await createCheckout({ customer, lines, address, method: 'pix', idempotencyKey: 'pay1', now: new Date(), env });
    if (!r.ok) throw new Error('checkout deveria passar');
    const ev = { eventId: 'evt-1', orderId: r.orderId, status: 'aprovado' as const, amountCents: r.totals.totalCents };
    const first = await applyPaymentEvent(ev, new Date());
    const second = await applyPaymentEvent(ev, new Date());
    expect(first.ok && !first.duplicate).toBe(true);
    expect(second.ok && second.duplicate).toBe(true);
    const order = getState().orders.find((o) => o.id === r.orderId)!;
    expect(order.payment.status).toBe('aprovado');
    expect(order.stockConsumed).toBe(true);
    expect(variantStock('CAM-LIN-MAR-M').stock).toBe(8 - 1);
    expect(variantStock('CAM-LIN-MAR-M').reserved).toBe(0);
  });

  it('valor divergente vai para conciliação e não aprova', async () => {
    const r = await createCheckout({ customer, lines, address, method: 'pix', idempotencyKey: 'div', now: new Date(), env });
    if (!r.ok) throw new Error('checkout deveria passar');
    await applyPaymentEvent({ eventId: 'evt-div', orderId: r.orderId, status: 'aprovado', amountCents: 1 }, new Date());
    const order = getState().orders.find((o) => o.id === r.orderId)!;
    expect(order.reconciliationNeeded).toBe(true);
    expect(order.payment.status).toBe('pendente');
  });

  it('pagamento que chega depois da liberação sem estoque vai para conciliação', async () => {
    const now = new Date('2026-12-23T12:00:00Z');
    const r = await createCheckout({ customer, lines, address, method: 'pix', idempotencyKey: 'late', now, env });
    if (!r.ok) throw new Error('checkout deveria passar');
    // Reserva expira; outra venda consome o estoque restante.
    await releaseExpiredReservations(new Date(now.getTime() + 20 * 60_000));
    const state = getState();
    const v = state.products.find((p) => p.id === 'p-camisa-linho')!.variants.find((x) => x.sku === 'CAM-LIN-MAR-M')!;
    v.stock = 0;
    await applyPaymentEvent({ eventId: 'evt-late', orderId: r.orderId, status: 'aprovado', amountCents: r.totals.totalCents }, new Date(now.getTime() + 25 * 60_000));
    const order = state.orders.find((o) => o.id === r.orderId)!;
    expect(order.reconciliationNeeded).toBe(true);
    expect(order.stockConsumed).toBe(false);
  });

  it('recusa libera a reserva e cancela a expedição', async () => {
    const r = await createCheckout({ customer, lines, address, method: 'pix', idempotencyKey: 'ref', now: new Date(), env });
    if (!r.ok) throw new Error('checkout deveria passar');
    await applyPaymentEvent({ eventId: 'evt-ref', orderId: r.orderId, status: 'recusado' }, new Date());
    const order = getState().orders.find((o) => o.id === r.orderId)!;
    expect(order.payment.status).toBe('recusado');
    expect(order.fulfillment).toBe('cancelado');
    expect(variantStock('CAM-LIN-MAR-M').reserved).toBe(0);
  });

  it('cartão não é aceito quando o Mercado Pago está configurado sem integração pronta', async () => {
    const r = await createCheckout({
      customer, lines, address, method: 'cartao', idempotencyKey: 'card', now: new Date(),
      env: { NODE_ENV: 'test', MERCADO_PAGO_ACCESS_TOKEN: 'TEST-x' } as NodeJS.ProcessEnv,
    });
    expect(r.ok).toBe(false);
  });
});
