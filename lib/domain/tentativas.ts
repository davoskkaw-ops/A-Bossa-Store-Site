// Uma compra é um pedido só, com uma ou mais tentativas de pagamento. Funções puras.
import type { Address, Order, OrderAmounts, PaymentAttempt } from '@/lib/data/types';
import { type CartLine, sameLines } from './cart';
import { isPixOverdue } from './orders';
import { recebimentoEmAberto } from './recebimento';

/** Um pedido que falhou há mais tempo que isto não é retomado sozinho: a mesma sacola vira outra compra. */
const PRAZO_DA_MESMA_COMPRA_MS = 24 * 60 * 60_000;

export function linhasDoPedido(o: Pick<Order, 'items'>): CartLine[] {
  return o.items.map((i) => ({ productId: i.productId, variantId: i.variantId, qty: i.qty }));
}

/** Pedido que ainda pode ser pago como está: Pix no prazo ou cartão em processamento. */
export function pedidoEmAberto(o: Pick<Order, 'payment' | 'fulfillment' | 'received'>, now: Date): boolean {
  return o.payment.status === 'pendente' && o.fulfillment === 'a_separar' && !recebimentoEmAberto(o) && !isPixOverdue(o, now);
}

export function pixEmAberto(o: Pick<Order, 'payment' | 'fulfillment' | 'received'>, now: Date): boolean {
  return o.payment.method === 'pix' && pedidoEmAberto(o, now);
}

/** Pagamento recusado ou vencido, sem cancelamento nem dinheiro em conferência: cabe outra tentativa no mesmo pedido. */
export function podeTentarDeNovo(o: Pick<Order, 'payment' | 'cancelledAt' | 'received'>): boolean {
  return !o.cancelledAt && !recebimentoEmAberto(o) && (o.payment.status === 'recusado' || o.payment.status === 'expirado');
}

/** Pedido desta pessoa com a mesma sacola: o que tem pagamento em conferência, depois o em aberto e o que falhou há pouco. */
export function pedidoDaMesmaCompra(orders: readonly Order[], customerId: string, lines: readonly CartLine[], now: Date): Order | null {
  const iguais = orders.filter((o) => o.customerId === customerId && sameLines(linhasDoPedido(o), lines));
  const recentes = iguais.filter((o) => now.getTime() - new Date(o.createdAt).getTime() < PRAZO_DA_MESMA_COMPRA_MS);
  return maisRecente(iguais.filter(recebimentoEmAberto)) ?? maisRecente(iguais.filter((o) => pedidoEmAberto(o, now))) ?? maisRecente(recentes.filter(podeTentarDeNovo));
}

/** Compra igual a esta sacola que a pessoa já pagou há pouco: outra só com uma confirmação própria. */
export function compraIgualJaPaga(orders: readonly Order[], customerId: string, lines: readonly CartLine[], now: Date): Order | null {
  return maisRecente(
    orders.filter(
      (o) =>
        o.customerId === customerId &&
        o.payment.status === 'aprovado' &&
        now.getTime() - new Date(o.createdAt).getTime() < PRAZO_DA_MESMA_COMPRA_MS &&
        sameLines(linhasDoPedido(o), lines),
    ),
  );
}

function maisRecente(orders: readonly Order[]): Order | null {
  return orders.reduce<Order | null>((a, b) => (!a || b.createdAt >= a.createdAt ? b : a), null);
}

/** Pagamento sem resposta a avisar na sacola e no checkout. Tem preferência o da mesma sacola. */
export function pagamentoAbertoDoCliente(
  orders: readonly Order[],
  customerId: string,
  lines: readonly CartLine[],
  now: Date,
): { order: Order; mesmaSacola: boolean } | null {
  const abertos = orders.filter((o) => o.customerId === customerId && (pedidoEmAberto(o, now) || recebimentoEmAberto(o)));
  const igual = maisRecente(abertos.filter((o) => sameLines(linhasDoPedido(o), lines)));
  if (igual) return { order: igual, mesmaSacola: true };
  const outro = maisRecente(abertos);
  return outro ? { order: outro, mesmaSacola: false } : null;
}

const CAMPOS_DO_ENDERECO = ['cep', 'street', 'number', 'complement', 'district', 'city', 'uf'] as const;

export function mesmoEndereco(a: Address, b: Address): boolean {
  return CAMPOS_DO_ENDERECO.every((c) => (a[c] ?? '') === (b[c] ?? ''));
}

export function valoresDoPedido(o: Order): OrderAmounts {
  return {
    items: o.items,
    subtotalCents: o.subtotalCents,
    discountCents: o.discountCents,
    pixDiscountCents: o.pixDiscountCents,
    couponDiscountCents: o.couponDiscountCents,
    shippingCents: o.shippingCents,
    totalCents: o.totalCents,
    couponCode: o.couponCode,
  };
}

/** Guarda a tentativa atual no histórico do pedido, antes de outra tomar o lugar dela. */
export function arquivarTentativa(o: Order, at: string): PaymentAttempt {
  const { method, status, providerRef, idempotencyKey, expiresAt, installments } = o.payment;
  const delivery = { address: o.address, shippingLabel: o.shippingLabel, pickup: o.pickup };
  const tentativa: PaymentAttempt = { method, status, providerRef, idempotencyKey, expiresAt, installments, delivery, endedAt: at, ...valoresDoPedido(o) };
  o.previousPayments = [...(o.previousPayments ?? []), tentativa];
  return tentativa;
}
