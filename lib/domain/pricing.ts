// Precificação do pedido: subtotal, descontos, frete e total. Tudo em centavos.
import { percentOf } from './money';
import type { Coupon, Order, SiteSettings } from '@/lib/data/types';

export type DiscountSource = 'pix' | 'cupom' | 'nenhum';

/** Item da sacola com a categoria e o total da linha, para cupons restritos por categoria. */
export interface CouponItem {
  category: string;
  totalCents: number;
}

export interface TotalsInput {
  subtotalCents: number;
  shippingCents: number;
  method: 'pix' | 'cartao';
  coupon?: Coupon | null;
  couponCode?: string;
  settings: Pick<SiteSettings, 'pixDiscountPercent' | 'discountsAccumulate'>;
  now: Date;
  /** Itens da sacola. Necessário quando o cupom tem categorias. */
  itens?: CouponItem[];
  /** Quantas vezes este cliente já usou o cupom (pedidos pagos ou em aberto). */
  usosDoCliente?: number;
}

/** Itens da sacola com categoria e total de linha, a partir das linhas já validadas e dos produtos. */
export function itensParaCupom(
  products: { id: string; category: string; priceCents: number }[],
  lines: { productId: string; qty: number }[],
): CouponItem[] {
  return lines.flatMap((l) => {
    const p = products.find((x) => x.id === l.productId);
    return p ? [{ category: p.category, totalCents: p.priceCents * l.qty }] : [];
  });
}

/** Base de cálculo do cupom: todo o subtotal, ou só os itens das categorias elegíveis. */
export function baseElegivelCupom(coupon: Coupon, subtotalCents: number, itens?: CouponItem[]): number {
  if (!coupon.categories?.length) return subtotalCents;
  if (!itens) return 0;
  return itens.filter((i) => coupon.categories!.includes(i.category)).reduce((acc, i) => acc + i.totalCents, 0);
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

export function couponDiscountFor(coupon: Coupon, subtotalCents: number, itens?: CouponItem[]): number {
  const base = baseElegivelCupom(coupon, subtotalCents, itens);
  if (coupon.percent) return percentOf(base, coupon.percent);
  if (coupon.fixedCents) return Math.min(coupon.fixedCents, base);
  return 0;
}

export interface CouponCheckOptions {
  itens?: CouponItem[];
  usosDoCliente?: number;
}

/** Valida um cupom para o subtotal atual. Retorna a mensagem de erro ou null. */
export function validateCoupon(
  coupon: Coupon | null | undefined,
  subtotalCents: number,
  now: Date,
  opts: CouponCheckOptions = {},
): string | null {
  if (!coupon) return 'Cupom não encontrado.';
  if (!coupon.active) return 'Este cupom não está ativo.';
  if (coupon.startsAt && new Date(coupon.startsAt).getTime() > now.getTime()) return 'Este cupom ainda não está válido.';
  if (new Date(coupon.expiresAt).getTime() < now.getTime()) return 'Este cupom expirou.';
  if (coupon.perCustomerLimit !== undefined && (opts.usosDoCliente ?? 0) >= coupon.perCustomerLimit) {
    return 'Você já usou este cupom o número máximo de vezes.';
  }
  if (subtotalCents < coupon.minSubtotalCents) return 'O valor mínimo da compra para este cupom ainda não foi atingido.';
  if (coupon.categories?.length && baseElegivelCupom(coupon, subtotalCents, opts.itens) <= 0) {
    return 'Este cupom não vale para os itens da sacola.';
  }
  return null;
}

/** Usos do cupom por um cliente: pedidos pagos ou ainda em aberto (cancelados e recusados não contam). */
export function usosDoCupomPorCliente(orders: Order[], code: string, customerId: string): number {
  const alvo = code.trim().toUpperCase();
  return orders.filter(
    (o) =>
      o.customerId === customerId &&
      o.couponCode?.toUpperCase() === alvo &&
      (o.payment.status === 'aprovado' || o.payment.status === 'pendente'),
  ).length;
}

/** Cupons que o cliente pode usar agora: ativos, no período, sem exceder o limite por pessoa. */
export function cuponsElegiveisParaCliente(
  coupons: Coupon[],
  orders: Order[],
  customerId: string | null,
  now: Date,
): (Coupon & { usosDoCliente: number })[] {
  return coupons
    .map((c) => ({ c, usos: customerId ? usosDoCupomPorCliente(orders, c.code, customerId) : 0 }))
    .filter(({ c, usos }) => validateCoupon(c, c.minSubtotalCents, now, { usosDoCliente: usos }) === null)
    .map(({ c, usos }) => ({ ...c, usosDoCliente: usos }));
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
    const opts = { itens: input.itens, usosDoCliente: input.usosDoCliente };
    const err = validateCoupon(input.coupon ?? null, subtotalCents, now, opts);
    if (err) couponError = err;
    else if (input.coupon) couponDiscountCents = couponDiscountFor(input.coupon, subtotalCents, input.itens);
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
