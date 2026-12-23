// Fechamento do pedido: valida a sacola, cota frete, calcula totais, reserva estoque e cria o pagamento.
// O preço vem sempre do servidor. A sacola do navegador é só uma lista de variantes e quantidades.
import { write } from '@/lib/data/repository';
import type { Address, Order, OrderItem, Product, StoreState, Variant } from '@/lib/data/types';
import { type CartLine, MAX_QTY_PER_LINE } from '@/lib/domain/cart';
import { isFailedAttempt } from '@/lib/domain/orders';
import { computeTotals, itensParaCupom, usosDoCupomPorCliente, type Totals } from '@/lib/domain/pricing';
import { quoteShipping } from '@/lib/domain/shipping';
import { reserveStock, releaseReservation, type StockItem } from '@/lib/domain/stock';
import { createPixCharge, paymentsMode } from '@/lib/payments/provider';
import { expireOverduePixInState, releaseOverdueReservationsInState } from './payments';

export const RESERVATION_MINUTES = 15;
export const PIX_EXPIRY_MINUTES = 30;

export interface CheckoutInput {
  customer: { id: string; name: string; email: string; phone?: string; guestToken?: string };
  lines: CartLine[];
  address: Address;
  method: 'pix' | 'cartao';
  couponCode?: string;
  idempotencyKey: string;
  needsProtection?: boolean;
  /** Total que o cliente viu na revisão. Se o servidor calcular outro valor, nenhum pedido é criado. */
  expectedTotalCents?: number;
  now: Date;
  env?: NodeJS.ProcessEnv;
}

export const FAILED_ATTEMPT_MESSAGE =
  'Este pagamento não foi concluído. Tente de novo: a sacola e os dados de entrega foram mantidos.';

export interface Shortage {
  productId: string;
  variantId: string;
  name: string;
  requested: number;
  available: number;
}

export type CheckoutSuccess = {
  ok: true;
  orderId: string;
  orderNumber: number;
  duplicate: boolean;
  totals: Totals;
  paymentStatus: Order['payment']['status'];
  pix?: { copyPaste: string; qrCodeImage?: string; expiresAt: string; simulated: boolean };
};

export type CheckoutResult =
  | CheckoutSuccess
  | {
      ok: false;
      errors: string[];
      shortages?: Shortage[];
      /** Preenchido quando o total mudou: a tela leva o cliente de volta ao pagamento com o novo valor. */
      totalChanged?: { totalCents: number };
      /** true quando a tentativa anterior falhou: o cliente deve gerar uma nova chave e tentar de novo. */
      retryable?: boolean;
    };

function resolveLines(
  state: StoreState,
  lines: CartLine[],
): { items: OrderItem[]; stock: StockItem[]; subtotalCents: number; errors: string[] } {
  const errors: string[] = [];
  const items: OrderItem[] = [];
  const stock: StockItem[] = [];
  let subtotalCents = 0;
  if (lines.length === 0) errors.push('A sacola está vazia.');
  for (const line of lines) {
    const product: Product | undefined = state.products.find((p) => p.id === line.productId && p.status === 'publicado');
    const variant: Variant | undefined = product?.variants.find((v) => v.sku === line.variantId);
    if (!product || !variant) {
      errors.push('Um item da sacola não está mais disponível e foi retirado da compra.');
      continue;
    }
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > MAX_QTY_PER_LINE) {
      errors.push(`Quantidade inválida para ${product.name}.`);
      continue;
    }
    const optionsLabel = [variant.color, variant.size, variant.volume].filter(Boolean).join(' · ');
    items.push({
      productId: product.id,
      variantId: variant.sku,
      sku: variant.sku,
      name: product.name,
      optionsLabel,
      unitPriceCents: product.priceCents,
      qty: line.qty,
    });
    stock.push({ productId: product.id, variantId: variant.sku, qty: line.qty });
    subtotalCents += product.priceCents * line.qty;
  }
  return { items, stock, subtotalCents, errors };
}

export async function createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const env = input.env ?? process.env;
  const simulated = paymentsMode(env) === 'simulado';

  // Fase 1, numa escrita só: libera reservas vencidas, marca Pix vencidos, checa idempotência,
  // valida, cota frete, calcula totais e reserva estoque. Nada entre a checagem e a reserva pode intercalar.
  type Phase1 =
    | { kind: 'erro'; errors: string[]; shortages?: Shortage[]; totalChanged?: { totalCents: number }; retryable?: boolean }
    | { kind: 'duplicado'; result: CheckoutSuccess }
    | { kind: 'novo'; orderId: string; orderNumber: number; pixExpiry: Date; totals: Totals };

  const phase1: Phase1 = await write((state): Phase1 => {
    releaseOverdueReservationsInState(state, input.now);
    expireOverduePixInState(state, input.now);

    // Idempotência: a mesma chave devolve o pedido já criado. Tentativa recusada ou expirada não é reaproveitada.
    const existing = state.orders.find((o) => o.payment.idempotencyKey === input.idempotencyKey);
    if (existing) {
      if (existing.customerId !== input.customer.id) return { kind: 'erro', errors: ['Tentativa inválida.'] };
      if (isFailedAttempt(existing)) return { kind: 'erro', errors: [FAILED_ATTEMPT_MESSAGE], retryable: true };
      const pixDiscountCents = existing.pixDiscountCents ?? 0;
      const couponDiscountCents = existing.couponDiscountCents ?? 0;
      return {
        kind: 'duplicado',
        result: {
          ok: true,
          orderId: existing.id,
          orderNumber: existing.number,
          duplicate: true,
          totals: {
            subtotalCents: existing.subtotalCents,
            shippingCents: existing.shippingCents,
            pixDiscountCents,
            couponDiscountCents,
            discountCents: existing.discountCents,
            discountSource: pixDiscountCents > 0 ? 'pix' : couponDiscountCents > 0 ? 'cupom' : 'nenhum',
            totalCents: existing.totalCents,
          },
          paymentStatus: existing.payment.status,
          pix: existing.payment.pixCopyPaste
            ? {
                copyPaste: existing.payment.pixCopyPaste,
                qrCodeImage: existing.payment.qrCodeImage,
                expiresAt: existing.payment.expiresAt ?? '',
                simulated,
              }
            : undefined,
        },
      };
    }

    if (input.method === 'cartao' && !simulated) {
      return { kind: 'erro', errors: ['Pagamento com cartão ainda não está conectado nesta versão. Use Pix.'] };
    }

    const resolved = resolveLines(state, input.lines);
    if (resolved.errors.length) return { kind: 'erro', errors: resolved.errors };

    const quote = quoteShipping(input.address.cep, resolved.subtotalCents, state.settings);
    if (quote.status !== 'ok') return { kind: 'erro', errors: [quote.message] };

    const coupon = input.couponCode
      ? state.coupons.find((c) => c.code.toLowerCase() === input.couponCode!.trim().toLowerCase()) ?? null
      : null;
    const totals = computeTotals({
      subtotalCents: resolved.subtotalCents,
      shippingCents: quote.priceCents,
      method: input.method,
      coupon,
      couponCode: input.couponCode,
      settings: state.settings,
      now: input.now,
      itens: itensParaCupom(state.products, input.lines),
      usosDoCliente: input.couponCode ? usosDoCupomPorCliente(state.orders, input.couponCode, input.customer.id) : 0,
    });
    if (totals.couponError) return { kind: 'erro', errors: [totals.couponError] };

    if (input.expectedTotalCents !== undefined && input.expectedTotalCents !== totals.totalCents) {
      return {
        kind: 'erro',
        errors: ['O total mudou desde a revisão do pedido. Confira o novo valor antes de confirmar.'],
        totalChanged: { totalCents: totals.totalCents },
      };
    }

    const reserved = reserveStock(state.products, resolved.stock);
    if (!reserved.ok) {
      const shortages: Shortage[] = reserved.shortages.map((s) => {
        const p = state.products.find((x) => x.id === s.productId)!;
        const v = p.variants.find((x) => x.sku === s.variantId);
        return {
          productId: s.productId,
          variantId: s.variantId,
          name: p.name,
          requested: s.qty,
          available: Math.max(0, (v?.stock ?? 0) - (v?.reserved ?? 0)),
        };
      });
      return {
        kind: 'erro',
        errors: ['Algum item não tem estoque suficiente agora. Ajuste a sacola e tente de novo.'],
        shortages,
      };
    }
    state.products = reserved.products;

    const now = input.now;
    const reservationExpiresAt = new Date(now.getTime() + RESERVATION_MINUTES * 60_000).toISOString();
    const pixExpiry = new Date(now.getTime() + PIX_EXPIRY_MINUTES * 60_000);
    const number = state.nextOrderNumber;
    state.nextOrderNumber += 1;
    const id = `ord-${number}`;
    const order: Order = {
      id,
      number,
      customerId: input.customer.id,
      customerName: input.customer.name,
      customerEmail: input.customer.email,
      guestToken: input.customer.guestToken,
      customerPhone: input.customer.phone,
      items: resolved.items,
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      pixDiscountCents: totals.pixDiscountCents,
      couponDiscountCents: totals.couponDiscountCents,
      shippingCents: totals.shippingCents,
      totalCents: totals.totalCents,
      couponCode: totals.discountSource === 'cupom' ? coupon?.code : undefined,
      address: input.address,
      shippingLabel: quote.label,
      payment: {
        method: input.method,
        status: 'pendente',
        providerRef: '',
        idempotencyKey: input.idempotencyKey,
        expiresAt: input.method === 'pix' ? pixExpiry.toISOString() : undefined,
      },
      fulfillment: 'a_separar',
      stockConsumed: false,
      reconciliationNeeded: false,
      needsProtection: !!input.needsProtection,
      reservationExpiresAt,
      packing: { checkedSkus: [], photos: [], released: false },
      events: [{ at: now.toISOString(), actor: 'cliente', text: 'Pedido criado. Aguardando pagamento.' }],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    state.orders.push(order);
    return { kind: 'novo', orderId: id, orderNumber: number, pixExpiry, totals };
  });

  if (phase1.kind === 'erro') {
    return { ok: false, errors: phase1.errors, shortages: phase1.shortages, totalChanged: phase1.totalChanged, retryable: phase1.retryable };
  }
  if (phase1.kind === 'duplicado') return phase1.result;

  const { orderId, orderNumber, totals } = phase1;

  // Fase 2: cobrança. Falha aqui libera a reserva; o pedido fica recusado e a tentativa pode ser refeita com nova chave.
  if (input.method === 'pix') {
    try {
      const charge = await createPixCharge(
        {
          orderId,
          orderNumber,
          amountCents: totals.totalCents,
          payerEmail: input.customer.email,
          expiresAt: phase1.pixExpiry,
          idempotencyKey: input.idempotencyKey,
        },
        env,
      );
      await write((s) => {
        const o = s.orders.find((x) => x.id === orderId)!;
        o.payment.providerRef = charge.providerRef;
        o.payment.pixCopyPaste = charge.copyPaste;
        o.payment.qrCodeImage = charge.qrCodeImage;
        o.payment.expiresAt = charge.expiresAt;
        o.events.push({ at: new Date().toISOString(), actor: 'pagamento', text: charge.simulated ? 'Pix gerado em modo de simulação.' : 'Pix gerado.' });
      });
      return {
        ok: true,
        orderId,
        orderNumber,
        duplicate: false,
        totals,
        paymentStatus: 'pendente',
        pix: { copyPaste: charge.copyPaste, qrCodeImage: charge.qrCodeImage, expiresAt: charge.expiresAt, simulated: charge.simulated },
      };
    } catch {
      await write((s) => {
        const o = s.orders.find((x) => x.id === orderId)!;
        s.products = releaseReservation(s.products, o.items.map((i) => ({ productId: i.productId, variantId: i.sku, qty: i.qty })));
        o.reservationExpiresAt = undefined;
        o.payment.status = 'recusado';
        o.fulfillment = 'cancelado';
        o.events.push({ at: new Date().toISOString(), actor: 'pagamento', text: 'Não foi possível gerar o Pix. Estoque liberado.' });
      });
      return {
        ok: false,
        errors: ['Não foi possível gerar o Pix agora. Sua sacola foi mantida. Tente novamente.'],
        retryable: true,
      };
    }
  }

  return { ok: true, orderId, orderNumber, duplicate: false, totals, paymentStatus: 'pendente' };
}
