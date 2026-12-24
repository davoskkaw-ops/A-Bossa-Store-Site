import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Address, Order } from '@/lib/data/types';
import {
  isFailedAttempt,
  isLateApproval,
  isPixOverdue,
  shouldReleaseReservation,
} from '@/lib/domain/orders';
import { resolverConciliacao } from '@/lib/services/fulfillment';
import { createCheckout, FAILED_ATTEMPT_MESSAGE } from '@/lib/services/checkout';
import { applyPaymentEvent, expireOverduePix, releaseExpiredReservations } from '@/lib/services/payments';

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const customer = { id: 'u-test', name: 'Teste', email: 't@t.com' };
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const lines = [{ productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 1 }];
const T0 = new Date('2026-12-23T12:00:00Z');
const minutes = (m: number) => new Date(T0.getTime() + m * 60_000);

function variant(sku: string) {
  return getState().products.flatMap((p) => p.variants).find((x) => x.sku === sku)!;
}
function orderByKey(key: string): Order | undefined {
  return getState().orders.find((o) => o.payment.idempotencyKey === key);
}
function checkout(key: string, now: Date, extra: Partial<Parameters<typeof createCheckout>[0]> = {}) {
  return createCheckout({ customer, lines, address, method: 'pix', idempotencyKey: key, now, env, ...extra });
}

beforeEach(() => resetState());

describe('compra: idempotência atômica', () => {
  it('requisições simultâneas com a mesma chave criam um único pedido e reservam uma vez', async () => {
    const [a, b] = await Promise.all([checkout('conc-key-1', T0), checkout('conc-key-1', T0)]);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.orderId).toBe(b.orderId);
    expect(getState().orders.filter((o) => o.payment.idempotencyKey === 'conc-key-1')).toHaveLength(1);
    expect(variant('CAM-LIN-MAR-M').reserved).toBe(1);
  });
});

describe('compra: total revisado pelo cliente', () => {
  it('total diferente do calculado no servidor não cria pedido nem reserva e devolve o novo total', async () => {
    const before = getState().nextOrderNumber;
    const r = await checkout('total-x', T0, { expectedTotalCents: 19999 });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.totalChanged?.totalCents).toBe(18900 + 1200);
    expect(orderByKey('total-x')).toBeUndefined();
    expect(getState().nextOrderNumber).toBe(before);
    expect(variant('CAM-LIN-MAR-M').reserved).toBe(0);
  });

  it('total igual ao calculado segue normalmente', async () => {
    const r = await checkout('total-ok', T0, { expectedTotalCents: 18900 + 1200 });
    expect(r.ok).toBe(true);
  });
});

describe('compra: reservas vencidas e Pix vencido', () => {
  it('uma nova compra libera antes de reservar a reserva vencida de outro pedido', async () => {
    const a = await checkout('old-res', T0);
    expect(a.ok).toBe(true);
    expect(variant('CAM-LIN-MAR-M').reserved).toBe(1);
    const b = await checkout('new-res', minutes(16), { customer: { ...customer, id: 'u-outra' } });
    expect(b.ok).toBe(true);
    expect(orderByKey('old-res')!.reservationExpiresAt).toBeUndefined();
    expect(variant('CAM-LIN-MAR-M').reserved).toBe(1);
  });

  it('Pix vencido vira expirado; repetir a chave pede nova tentativa; nova chave tenta de novo no mesmo pedido', async () => {
    const first = await checkout('pix-venceu', T0);
    expect(first.ok).toBe(true);
    await expireOverduePix(minutes(31));
    expect(orderByKey('pix-venceu')!.payment.status).toBe('expirado');
    expect(orderByKey('pix-venceu')!.fulfillment).toBe('cancelado');

    const repetida = await checkout('pix-venceu', minutes(32));
    expect(repetida.ok).toBe(false);
    if (!repetida.ok) {
      expect(repetida.retryable).toBe(true);
      expect(repetida.errors[0]).toBe(FAILED_ATTEMPT_MESSAGE);
    }

    const nova = await checkout('pix-venceu-2', minutes(33));
    expect(nova.ok && first.ok && nova.orderId === first.orderId).toBe(true);
    expect(getState().orders.filter((o) => o.customerId === customer.id)).toHaveLength(1);
    expect(orderByKey('pix-venceu-2')!.payment.status).toBe('pendente');
  });

  it('expireOverduePix marca só os Pix pendentes vencidos', async () => {
    await checkout('exp-a', T0);
    expect(variant('CAM-LIN-MAR-M').reserved).toBe(1);
    // A demonstração já traz pedidos Pix vencidos: o número esperado é o de pedidos vencidos naquele horário.
    const vencidos = getState().orders.filter((o) => isPixOverdue(o, minutes(31))).length;
    const changed = await expireOverduePix(minutes(31));
    expect(changed).toBe(vencidos);
    expect(orderByKey('exp-a')!.payment.status).toBe('expirado');
    expect(orderByKey('exp-a')!.reservationExpiresAt).toBeUndefined();
    expect(variant('CAM-LIN-MAR-M').reserved).toBe(0);
    expect(getState().orders.filter((o) => isPixOverdue(o, minutes(31)))).toHaveLength(0);
  });
});

describe('compra: QR Code, valores e telefone registrados', () => {
  it('Pix simulado devolve QR Code como data URL e grava no pagamento', async () => {
    const r = await checkout('qr-1', T0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pix?.qrCodeImage?.startsWith('data:image/png;base64,')).toBe(true);
    expect(orderByKey('qr-1')!.payment.qrCodeImage).toBe(r.pix?.qrCodeImage);
  });

  it('grava desconto Pix, cupom e telefone com DDD no pedido', async () => {
    getState().settings.pixDiscountPercent = 5;
    const r = await checkout('valores-1', T0, { customer: { ...customer, phone: '81912345678' } });
    expect(r.ok).toBe(true);
    const o = orderByKey('valores-1')!;
    expect(o.pixDiscountCents).toBe(Math.round(18900 * 0.05));
    expect(o.couponDiscountCents).toBe(0);
    expect(o.customerPhone).toBe('81912345678');
  });
});

describe('pagamento tardio e conciliação', () => {
  it('aprovação com reserva vencida vai para conciliação mesmo com estoque disponível', async () => {
    const r = await checkout('late-stock', T0);
    if (!r.ok) throw new Error('checkout deveria passar');
    await releaseExpiredReservations(minutes(20));
    await applyPaymentEvent({ eventId: 'evt-late-stock', orderId: r.orderId, status: 'aprovado', amountCents: r.totals.totalCents }, minutes(25));
    const o = getState().orders.find((x) => x.id === r.orderId)!;
    expect(o.payment.status).toBe('aprovado');
    expect(o.reconciliationNeeded).toBe(true);
    expect(o.stockConsumed).toBe(true);
  });

  it('Pix vencido pago depois segue para conciliação e não vira expedição direta', async () => {
    const r = await checkout('late-pix', T0);
    if (!r.ok) throw new Error('checkout deveria passar');
    await expireOverduePix(minutes(31));
    const outcome = await applyPaymentEvent({ eventId: 'evt-late-pix', orderId: r.orderId, status: 'aprovado', amountCents: r.totals.totalCents }, minutes(40));
    expect(outcome.ok).toBe(true);
    const o = getState().orders.find((x) => x.id === r.orderId)!;
    expect(o.payment.status).toBe('aprovado');
    expect(o.reconciliationNeeded).toBe(true);
    expect(o.fulfillment).toBe('a_separar');
  });

  it('liberar uma conciliação com estoque baixa o estoque, limpa a flag e registra motivo no histórico', async () => {
    const r = await checkout('res-lib', T0);
    if (!r.ok) throw new Error('checkout deveria passar');
    await releaseExpiredReservations(minutes(20));
    await applyPaymentEvent({ eventId: 'evt-res-lib', orderId: r.orderId, status: 'aprovado', amountCents: r.totals.totalCents }, minutes(25));
    const res = resolverConciliacao(getState(), r.orderId, 'liberar', 'Estoque conferido na prateleira', 'Gestão', minutes(26));
    expect(res.ok).toBe(true);
    const o = getState().orders.find((x) => x.id === r.orderId)!;
    expect(o.reconciliationNeeded).toBe(false);
    expect(o.events.some((e) => e.text.includes('Estoque conferido na prateleira'))).toBe(true);
    expect(getState().audit.some((a) => a.text.includes('conciliação resolvida'))).toBe(true);
  });

  it('estornar uma conciliação devolve o estoque baixado e encerra o pedido', async () => {
    const r = await checkout('res-est', T0);
    if (!r.ok) throw new Error('checkout deveria passar');
    await releaseExpiredReservations(minutes(20));
    await applyPaymentEvent({ eventId: 'evt-res-est', orderId: r.orderId, status: 'aprovado', amountCents: r.totals.totalCents }, minutes(25));
    const stockBefore = variant('CAM-LIN-MAR-M').stock;
    const res = resolverConciliacao(getState(), r.orderId, 'estornar', 'Cliente desistiu', 'Gestão', minutes(26));
    expect(res.ok).toBe(true);
    const o = getState().orders.find((x) => x.id === r.orderId)!;
    expect(o.payment.status).toBe('estornado');
    expect(o.fulfillment).toBe('cancelado');
    expect(o.reconciliationNeeded).toBe(false);
    expect(variant('CAM-LIN-MAR-M').stock).toBe(stockBefore + 1);
  });

  it('não resolve pedido fora de conciliação nem sem motivo', async () => {
    const r = await checkout('res-neg', T0);
    if (!r.ok) throw new Error('checkout deveria passar');
    expect(resolverConciliacao(getState(), r.orderId, 'liberar', 'Motivo válido', 'Gestão', T0).ok).toBe(false);
    await releaseExpiredReservations(minutes(20));
    await applyPaymentEvent({ eventId: 'evt-res-neg', orderId: r.orderId, status: 'aprovado', amountCents: r.totals.totalCents }, minutes(25));
    expect(resolverConciliacao(getState(), r.orderId, 'liberar', 'a', 'Gestão', minutes(26)).ok).toBe(false);
  });
});

describe('regras de pedido (funções puras)', () => {
  const base = {
    reservationExpiresAt: minutes(15).toISOString(),
    payment: { method: 'pix' as const, status: 'pendente' as const, providerRef: '', idempotencyKey: 'x', expiresAt: minutes(30).toISOString() },
    fulfillment: 'a_separar' as const,
  };

  it('reserva vence no prazo; recusado, expirado, estornado ou cancelado também liberam', () => {
    expect(shouldReleaseReservation(base, minutes(14))).toBe(false);
    expect(shouldReleaseReservation(base, minutes(16))).toBe(true);
    expect(shouldReleaseReservation({ ...base, payment: { ...base.payment, status: 'recusado' } }, minutes(1))).toBe(true);
    expect(shouldReleaseReservation({ ...base, fulfillment: 'cancelado' }, minutes(1))).toBe(true);
  });

  it('Pix pendente só é vencido depois do prazo; tentativa recusada, expirada ou estornada não é reaproveitada', () => {
    expect(isPixOverdue(base, minutes(29))).toBe(false);
    expect(isPixOverdue(base, minutes(31))).toBe(true);
    expect(isFailedAttempt({ payment: { ...base.payment, status: 'pendente' } })).toBe(false);
    expect(isFailedAttempt({ payment: { ...base.payment, status: 'expirado' } })).toBe(true);
    expect(isFailedAttempt({ payment: { ...base.payment, status: 'estornado' } })).toBe(true);
  });

  it('aprovação com reserva vencida é tardia; com reserva ativa não é', () => {
    expect(isLateApproval(base, minutes(10))).toBe(false);
    expect(isLateApproval(base, minutes(20))).toBe(true);
    expect(isLateApproval({ ...base, payment: { ...base.payment, status: 'expirado' } }, minutes(10))).toBe(true);
  });
});
