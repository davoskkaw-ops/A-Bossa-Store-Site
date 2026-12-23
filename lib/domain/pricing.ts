// Precificação do pedido: subtotal, descontos, frete e total. Tudo em centavos.
import { percentOf } from './money';
import type { Coupon, SiteSettings } from '@/lib/data/types';

export type DiscountSource = 'pix' | 'cupom' | 'nenhum';

export interface TotalsInput {
  subtotalCents: number;
  shippingCents: number;
  method: 'pix' | 'cartao';
  coupon?: Coupon | null;
  couponCode?: string;
  settings: Pick<SiteSettings, 'pixDiscountPercent' | 'discountsAccumulate'>;
  now: Date;
}

export interface Totals {
  subtotalCents: number;
  shippingCents: number;
  pixDiscountCents: number;
  couponDiscountCents: number;
  discountCents: number;
  discountSource: DiscountSource;
  totalCents: number;
  couponError?: string;
}

export function couponDiscountFor(coupon: Coupon, subtotalCents: number): number {
  if (coupon.percent) return percentOf(subtotalCents, coupon.percent);
  if (coupon.fixedCents) return Math.min(coupon.fixedCents, subtotalCents);
  return 0;
}

/** Valida um cupom para o subtotal atual. Retorna a mensagem de erro ou null. */
export function validateCoupon(coupon: Coupon | null | undefined, subtotalCents: number, now: Date): string | null {
  if (!coupon) return 'Cupom não encontrado.';
  if (!coupon.active) return 'Este cupom não está ativo.';
  if (new Date(coupon.expiresAt).getTime() < now.getTime()) return 'Este cupom expirou.';
  if (subtotalCents < coupon.minSubtotalCents) return 'O valor mínimo da compra para este cupom ainda não foi atingido.';
  return null;
}

/**
 * Regra padrão: os descontos não acumulam. Quando houver Pix e cupom, vale o maior.
 * Se `discountsAccumulate` for true, os dois valem juntos (limitados ao subtotal).
 */
export function computeTotals(input: TotalsInput): Totals {
  const { subtotalCents, shippingCents, method, settings, now } = input;
  let couponDiscountCents = 0;
  let couponError: string | undefined;

  if (input.couponCode) {
    const err = validateCoupon(input.coupon ?? null, subtotalCents, now);
    if (err) couponError = err;
    else if (input.coupon) couponDiscountCents = couponDiscountFor(input.coupon, subtotalCents);
  }

  const pixDiscountCents =
    method === 'pix' && settings.pixDiscountPercent > 0
      ? percentOf(subtotalCents, settings.pixDiscountPercent)
      : 0;

  let discountCents: number;
  let discountSource: DiscountSource;
  if (settings.discountsAccumulate) {
    discountCents = Math.min(subtotalCents, pixDiscountCents + couponDiscountCents);
    discountSource = pixDiscountCents > 0 ? 'pix' : couponDiscountCents > 0 ? 'cupom' : 'nenhum';
  } else if (pixDiscountCents >= couponDiscountCents && pixDiscountCents > 0) {
    discountCents = pixDiscountCents;
    discountSource = 'pix';
  } else if (couponDiscountCents > 0) {
    discountCents = couponDiscountCents;
    discountSource = 'cupom';
  } else {
    discountCents = 0;
    discountSource = 'nenhum';
  }

  const totalCents = Math.max(0, subtotalCents - discountCents + shippingCents);
  return {
    subtotalCents,
    shippingCents,
    pixDiscountCents: discountSource === 'pix' || settings.discountsAccumulate ? pixDiscountCents : 0,
    couponDiscountCents: discountSource === 'cupom' || settings.discountsAccumulate ? couponDiscountCents : 0,
    discountCents,
    discountSource,
    totalCents,
    couponError,
  };
}
