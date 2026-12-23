import { describe, expect, it } from 'vitest';
import { computeTotals, validateCoupon } from '@/lib/domain/pricing';
import { quoteShipping } from '@/lib/domain/shipping';
import { addLine, removeLines, setLineQty } from '@/lib/domain/cart';
import { COMMERCIAL_DEFAULTS } from '@/lib/config/brand';
import type { Coupon, SiteSettings } from '@/lib/data/types';

const settings: SiteSettings = {
  ...COMMERCIAL_DEFAULTS,
  localDeliveryCep: { ...COMMERCIAL_DEFAULTS.localDeliveryCep },
  pixDiscountPercent: 5,
  discountsAccumulate: false,
};
const now = new Date('2026-12-23T12:00:00Z');

describe('totais (exemplo do guia, página 11)', () => {
  it('camisa R$ 189 + bolsa R$ 249 + frete R$ 12 = R$ 450 sem desconto', () => {
    const t = computeTotals({
      subtotalCents: 18900 + 24900,
      shippingCents: 1200,
      method: 'cartao',
      settings: { ...settings, pixDiscountPercent: 0 },
      now,
    });
    expect(t.subtotalCents).toBe(43800);
    expect(t.totalCents).toBe(45000);
  });
  it('desconto Pix não acumula com cupom por padrão: vale o maior', () => {
    const coupon: Coupon = { code: 'TESTE10', percent: 10, minSubtotalCents: 0, expiresAt: '2027-01-01T00:00:00Z', active: true };
    const t = computeTotals({ subtotalCents: 10000, shippingCents: 0, method: 'pix', coupon, couponCode: 'TESTE10', settings, now });
    expect(t.discountSource).toBe('cupom');
    expect(t.discountCents).toBe(1000);
    expect(t.totalCents).toBe(9000);
  });
  it('acumula quando configurado', () => {
    const coupon: Coupon = { code: 'TESTE10', percent: 10, minSubtotalCents: 0, expiresAt: '2027-01-01T00:00:00Z', active: true };
    const t = computeTotals({
      subtotalCents: 10000, shippingCents: 0, method: 'pix', coupon, couponCode: 'TESTE10',
      settings: { ...settings, discountsAccumulate: true }, now,
    });
    expect(t.discountCents).toBe(1500);
  });
  it('cupom expirado mostra erro e não aplica desconto (guia, teste T06)', () => {
    const coupon: Coupon = { code: 'OUTONO', percent: 10, minSubtotalCents: 0, expiresAt: '2026-06-01T00:00:00Z', active: true };
    expect(validateCoupon(coupon, 10000, now)).toBe('Este cupom expirou.');
    const t = computeTotals({ subtotalCents: 10000, shippingCents: 0, method: 'cartao', coupon, couponCode: 'OUTONO', settings, now });
    expect(t.couponError).toBe('Este cupom expirou.');
    expect(t.discountCents).toBe(0);
  });
  it('sem desconto Pix configurado, Pix não altera o total', () => {
    const t = computeTotals({ subtotalCents: 10000, shippingCents: 1200, method: 'pix', settings: { ...settings, pixDiscountPercent: 0 }, now });
    expect(t.totalCents).toBe(11200);
  });
});

describe('frete', () => {
  it('entrega local no Recife tem valor provisório', () => {
    const q = quoteShipping('50050-000', 10000, settings);
    expect(q.status).toBe('ok');
    if (q.status === 'ok') expect(q.priceCents).toBe(1200);
  });
  it('fora da área, a cotação fica indisponível e nunca vira zero', () => {
    const q = quoteShipping('01310-100', 10000, settings);
    expect(q.status).toBe('indisponivel');
  });
  it('CEP inválido é recusado', () => {
    expect(quoteShipping('123', 10000, settings).status).toBe('cep_invalido');
  });
  it('frete grátis só quando configurado e atingido', () => {
    const s = { ...settings, freeShippingFromCents: 20000 };
    const q = quoteShipping('50050000', 20000, s);
    if (q.status === 'ok') expect(q.priceCents).toBe(0);
  });
});

describe('sacola', () => {
  it('limita a quantidade ao estoque disponível', () => {
    const lines = addLine([], 'p', 'v', 5, 2);
    expect(lines[0].qty).toBe(2);
  });
  it('sem estoque, não adiciona', () => {
    expect(addLine([], 'p', 'v', 1, 0)).toEqual([]);
  });
  it('quantidade zero remove a linha', () => {
    const lines = setLineQty([{ productId: 'p', variantId: 'v', qty: 2 }], 'p', 'v', 0, 5);
    expect(lines).toEqual([]);
  });
  it('troca de look retira só a seleção indicada', () => {
    const lines = removeLines(
      [{ productId: 'a', variantId: 'a1', qty: 1 }, { productId: 'b', variantId: 'b1', qty: 1 }],
      ['a:a1'],
    );
    expect(lines).toEqual([{ productId: 'b', variantId: 'b1', qty: 1 }]);
  });
});
