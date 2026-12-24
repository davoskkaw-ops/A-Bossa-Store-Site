// Cálculo da sacola no servidor: preço, estoque, frete e cupom. Função pura sobre o estado.
import type { StoreState } from '@/lib/data/types';
import type { CartLine } from '@/lib/domain/cart';
import { opcoesDeParcelas } from '@/lib/domain/parcelas';
import { computeTotals, itensParaCupom, usosDoCupomPorCliente } from '@/lib/domain/pricing';
import { recebimentoEmAberto } from '@/lib/domain/recebimento';
import { cotarRetirada } from '@/lib/domain/retirada';
import { quoteShipping } from '@/lib/domain/shipping';
import { availableOf } from '@/lib/domain/stock';
import { linhasDoPedido, pagamentoAbertoDoCliente, pedidoDaMesmaCompra } from '@/lib/domain/tentativas';
import type { CartQuote, CartQuoteItem, ShippingView } from './checkout-rules';

function shippingFor(rawCep: string, subtotalCents: number, state: StoreState, retirada: boolean): ShippingView {
  const cep = rawCep.replace(/\D/g, '');
  if (!retirada && !cep) return { status: 'sem_cep', message: 'Informe o CEP para calcular o frete.' };
  const q = retirada ? cotarRetirada(state.settings) : quoteShipping(cep, subtotalCents, state.settings);
  if (q.status === 'ok') return { status: 'ok', label: q.label, priceCents: q.priceCents, days: q.days };
  return { status: q.status, message: q.message };
}

export function buildCartQuote(
  state: StoreState,
  sacola: CartLine[],
  rawCep: string,
  couponCode: string,
  method: 'pix' | 'cartao',
  now: Date,
  /** Cliente logado: o limite de uso do cupom por pessoa é conferido pelo mesmo cálculo do checkout. */
  customerId?: string | null,
  /** Nova tentativa de um pedido: valem os itens dele. */
  pedidoId?: string,
  /** Retirada combinada: sem CEP e sem frete, quando a loja oferece. */
  retirada = false,
): CartQuote {
  const pedido = customerId
    ? pedidoId
      ? state.orders.find((o) => o.id === pedidoId && o.customerId === customerId) ?? null
      : pedidoDaMesmaCompra(state.orders, customerId, sacola, now)
    : null;
  const lines = pedidoId && pedido ? linhasDoPedido(pedido) : sacola;
  const aviso = customerId ? pagamentoAbertoDoCliente(state.orders, customerId, lines, now) : null;
  const items: CartQuoteItem[] = lines.map((line) => {
    const product = state.products.find((p) => p.id === line.productId && p.status === 'publicado');
    const variant = product?.variants.find((v) => v.sku === line.variantId);
    if (!product || !variant) {
      return {
        productId: line.productId,
        variantId: line.variantId,
        name: 'Item indisponível',
        optionsLabel: '',
        unitPriceCents: 0,
        qty: line.qty,
        lineTotalCents: 0,
        available: 0,
        status: 'indisponivel',
      };
    }
    // O que esta mesma compra já reservou continua disponível para ela.
    const reservado = pedido?.reservationExpiresAt
      ? pedido.items.filter((i) => i.sku === variant.sku).reduce((soma, i) => soma + i.qty, 0)
      : 0;
    const available = availableOf(variant) + reservado;
    const status = available <= 0 ? 'indisponivel' : available < line.qty ? 'estoque_insuficiente' : 'ok';
    return {
      productId: product.id,
      variantId: variant.sku,
      name: product.name,
      optionsLabel: [variant.color, variant.size, variant.volume].filter(Boolean).join(' · '),
      unitPriceCents: product.priceCents,
      qty: line.qty,
      lineTotalCents: product.priceCents * line.qty,
      available,
      status,
    };
  });

  const subtotalCents = items.reduce((acc, i) => acc + i.lineTotalCents, 0);
  const shipping = shippingFor(rawCep, subtotalCents, state, retirada);
  const shippingCents = shipping.status === 'ok' ? shipping.priceCents : 0;
  const coupon = couponCode
    ? state.coupons.find((c) => c.code.toLowerCase() === couponCode.toLowerCase()) ?? null
    : null;
  const totals = computeTotals({
    subtotalCents,
    shippingCents,
    method,
    coupon,
    couponCode: couponCode || undefined,
    settings: state.settings,
    now,
    itens: itensParaCupom(state.products, lines),
    usosDoCliente: couponCode && customerId ? usosDoCupomPorCliente(state.orders.filter((o) => o !== pedido), couponCode, customerId) : 0,
  });

  const canCheckout =
    items.length > 0 &&
    items.every((i) => i.status === 'ok') &&
    shipping.status === 'ok' &&
    !totals.couponError &&
    subtotalCents > 0;

  return {
    ok: true,
    items,
    subtotalCents,
    shipping,
    totals:
      shipping.status === 'ok'
        ? {
            discountCents: totals.discountCents,
            pixDiscountCents: totals.pixDiscountCents,
            couponDiscountCents: totals.couponDiscountCents,
            discountSource: totals.discountSource,
            totalCents: totals.totalCents,
          }
        : null,
    couponError: totals.couponError,
    parcelas:
      shipping.status === 'ok' && method === 'cartao' ? opcoesDeParcelas(totals.totalCents, state.settings.installments) : undefined,
    canCheckout,
    pixAberto: aviso
      ? {
          id: aviso.order.id,
          number: aviso.order.number,
          totalCents: aviso.order.totalCents,
          situacao: recebimentoEmAberto(aviso.order) ? 'conferencia' : aviso.order.payment.method,
          expiresAt: aviso.order.payment.expiresAt,
          mesmaSacola: aviso.mesmaSacola,
        }
      : undefined,
  };
}
