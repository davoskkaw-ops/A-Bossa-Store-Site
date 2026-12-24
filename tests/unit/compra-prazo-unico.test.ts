import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Address } from '@/lib/data/types';
import { avisoDaReserva, PRAZO_DO_PAGAMENTO_MIN } from '@/lib/domain/prazos';
import { createCheckout } from '@/lib/services/checkout';
import { applyPaymentEvent, expireOverduePix, releaseExpiredReservations } from '@/lib/services/payments';

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const SKU = 'CAM-LIN-MAR-M';
const T0 = new Date('2026-12-23T12:00:00Z');
const min = (m: number) => new Date(T0.getTime() + m * 60_000);
const peca = () => getState().products.flatMap((p) => p.variants).find((v) => v.sku === SKU)!;
const comprar = async (method: 'pix' | 'cartao') => {
  const r = await createCheckout({
    customer: { id: 'u-test', name: 'Teste', email: 't@t.com' }, lines: [{ productId: 'p-camisa-linho', variantId: SKU, qty: 1 }],
    address, method, idempotencyKey: `prazo-${method}`, now: T0, env: { NODE_ENV: 'test' } as NodeJS.ProcessEnv,
  });
  if (!r.ok) throw new Error(r.errors.join());
  return getState().orders.find((o) => o.id === r.orderId)!;
};

beforeEach(() => {
  resetState();
  getState().products = structuredClone(getState().products);
});

describe('P10: reserva e Pix com o mesmo prazo', () => {
  it('a peça fica guardada enquanto o Pix vale: pagar aos 29 minutos segue direto para a separação', async () => {
    const o = await comprar('pix');
    expect(o.reservationExpiresAt).toBe(o.payment.expiresAt);
    expect(o.payment.expiresAt).toBe(min(PRAZO_DO_PAGAMENTO_MIN).toISOString());
    await releaseExpiredReservations(min(29));
    expect(peca().reserved).toBe(1);
    await applyPaymentEvent({ eventId: 'e1', orderId: o.id, status: 'aprovado', amountCents: o.totalCents }, min(29));
    expect(o).toMatchObject({ reconciliationNeeded: false, stockConsumed: true });
  });

  it('no cartão, a reserva vale até a resposta, e a aprovação demorada não é tardia', async () => {
    const o = await comprar('cartao');
    await releaseExpiredReservations(min(180));
    await expireOverduePix(min(180));
    expect(peca().reserved).toBe(1);
    await applyPaymentEvent({ eventId: 'e1', orderId: o.id, status: 'aprovado', amountCents: o.totalCents }, min(181));
    expect(o).toMatchObject({ reconciliationNeeded: false, stockConsumed: true });
    expect(peca().reserved).toBe(0);
  });

  it('cartão recusado solta a peça na hora', async () => {
    const o = await comprar('cartao');
    await applyPaymentEvent({ eventId: 'e1', orderId: o.id, status: 'recusado' }, min(90));
    expect(peca().reserved).toBe(0);
  });

  it('a frase do checkout sai do mesmo prazo', () => {
    expect(avisoDaReserva('pix')).toBe('O estoque fica reservado por 30 minutos, o mesmo prazo do Pix.');
    expect(avisoDaReserva('cartao')).toBe('O estoque fica reservado até a resposta do cartão.');
    expect(readFileSync('components/store/CheckoutFlow.tsx', 'utf8')).not.toMatch(/\d+ minutos/);
  });
});
