import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Address } from '@/lib/data/types';
import { createCheckout } from '@/lib/services/checkout';
import { applyPaymentEvent } from '@/lib/services/payments';

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const T0 = new Date('2026-12-23T12:00:00Z');
const min = (m: number) => new Date(T0.getTime() + m * 60_000);

let cliente: { id: string; name: string; email: string };
const comprar = (key: string, now: Date, qty = 1, method: 'pix' | 'cartao' = 'pix') =>
  createCheckout({
    customer: cliente,
    lines: [{ productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty }],
    address,
    method,
    couponCode: 'UMAVEZ',
    idempotencyKey: key,
    now,
    env,
  });
const configurar = (percent: number, acumula: boolean) => {
  const s = getState();
  s.settings.pixDiscountPercent = 5;
  s.settings.discountsAccumulate = acumula;
  s.coupons.push({
    id: 'cup-teste', code: 'UMAVEZ', percent, active: true, minSubtotalCents: 0, perCustomerLimit: 1,
    expiresAt: '2027-12-31T00:00:00Z',
  } as (typeof s.coupons)[number]);
};

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  s.coupons = [...s.coupons];
  s.settings = { ...s.settings };
  s.products.flatMap((p) => p.variants).find((v) => v.sku === 'CAM-LIN-MAR-M')!.stock = 10;
  const u = s.users.find((x) => x.roles.includes('cliente'))!;
  cliente = { id: u.id, name: u.name, email: u.email };
});

describe('P2: o pedido guarda o cupom sempre que ele dá desconto', () => {
  it('com Pix e cupom somando, o segundo uso do cupom de uma vez por pessoa é recusado', async () => {
    configurar(10, true);
    const a = await comprar('soma-1', T0);
    if (!a.ok) throw new Error(a.errors.join());
    const pedido = getState().orders.find((o) => o.id === a.orderId)!;
    expect(pedido.couponCode).toBe('UMAVEZ');
    expect(pedido.pixDiscountCents).toBeGreaterThan(0);
    expect(pedido.couponDiscountCents).toBeGreaterThan(0);
    expect(pedido.discountCents).toBe(pedido.pixDiscountCents! + pedido.couponDiscountCents!);
    await applyPaymentEvent({ eventId: 'ev-1', orderId: a.orderId, status: 'aprovado', amountCents: pedido.totalCents }, min(1));
    for (const metodo of ['pix', 'cartao'] as const) {
      const b = await comprar(`soma-2-${metodo}`, min(5), 2, metodo);
      expect(b).toMatchObject({ ok: false, errors: ['Você já usou este cupom o número máximo de vezes.'] });
    }
  });

  it('sem somar, vale o maior: o cupom que perdeu para o Pix não gasta o uso', async () => {
    configurar(2, false);
    const a = await comprar('maior-1', T0);
    if (!a.ok) throw new Error(a.errors.join());
    expect(getState().orders.find((o) => o.id === a.orderId)).toMatchObject({ couponCode: undefined, couponDiscountCents: 0, requestedCoupon: 'UMAVEZ' });
  });

  it('sem somar, o cupom maior que o Pix fica no pedido', async () => {
    configurar(10, false);
    const a = await comprar('cupom-1', T0);
    if (!a.ok) throw new Error(a.errors.join());
    expect(getState().orders.find((o) => o.id === a.orderId)).toMatchObject({ couponCode: 'UMAVEZ', pixDiscountCents: 0 });
  });
});
