// Máquinas de estado separadas: pagamento e expedição. Expedição só começa com pagamento aprovado.
import type { FulfillmentStatus, Order, PaymentStatus } from '@/lib/data/types';

export const PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  pendente: ['aprovado', 'recusado', 'expirado'],
  aprovado: ['estornado'],
  recusado: [],
  expirado: [],
  estornado: [],
};

export const FULFILLMENT_TRANSITIONS: Record<FulfillmentStatus, FulfillmentStatus[]> = {
  a_separar: ['em_separacao', 'cancelado'],
  em_separacao: ['embalado', 'cancelado'],
  embalado: ['enviado', 'em_separacao'],
  enviado: ['entregue'],
  entregue: [],
  cancelado: [],
};

export const FULFILLMENT_LABEL: Record<FulfillmentStatus, string> = {
  a_separar: 'A separar',
  em_separacao: 'Em separação',
  embalado: 'Embalado',
  enviado: 'Enviado',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

/** Na retirada, os mesmos passos têm outro nome: a peça fica disponível e depois é retirada. */
export function rotuloDaExpedicao(status: FulfillmentStatus, retirada: boolean): string {
  if (retirada && status === 'enviado') return 'Disponível para retirada';
  if (retirada && status === 'entregue') return 'Retirado';
  return FULFILLMENT_LABEL[status];
}

/** Nome da situação em filtros e contagens, que somam entrega e retirada quando a loja já teve as duas. */
export function rotuloDoFiltro(status: FulfillmentStatus, temRetirada: boolean): string {
  const [entrega, retirada] = [FULFILLMENT_LABEL[status], rotuloDaExpedicao(status, true)];
  return temRetirada && entrega !== retirada ? `${entrega} ou ${retirada.toLowerCase()}` : entrega;
}

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  pendente: 'Aguardando pagamento',
  aprovado: 'Pagamento aprovado',
  recusado: 'Recusado',
  expirado: 'Expirado',
  estornado: 'Estornado',
};

export function canTransitionPayment(from: PaymentStatus, to: PaymentStatus): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to);
}

export function canTransitionFulfillment(from: FulfillmentStatus, to: FulfillmentStatus): boolean {
  return FULFILLMENT_TRANSITIONS[from].includes(to);
}

/** Pode iniciar separação? Só com pagamento aprovado e sem conciliação pendente. */
export function canStartFulfillment(order: Pick<Order, 'payment' | 'reconciliationNeeded'>): {
  ok: boolean;
  reason?: string;
} {
  if (order.payment.status !== 'aprovado') {
    return { ok: false, reason: 'O pagamento ainda não foi aprovado.' };
  }
  if (order.reconciliationNeeded) {
    return { ok: false, reason: 'Pagamento chegou após a liberação do estoque. Conclua a conciliação antes da expedição.' };
  }
  return { ok: true };
}

/** Cancelar é permitido antes do envio. Pedido já pago exige estorno pelo fluxo de pagamento. */
export function canCancel(order: Pick<Order, 'fulfillment'>): boolean {
  return canTransitionFulfillment(order.fulfillment, 'cancelado');
}

/** Pedido ainda aberto para o cliente: aguardando pagamento ou pago e não entregue. */
export function isOpenForCustomer(order: Pick<Order, 'payment' | 'fulfillment'>): boolean {
  return order.payment.status === 'pendente' || (order.fulfillment !== 'entregue' && order.fulfillment !== 'cancelado');
}

/** Reserva de estoque ainda aberta cujo prazo já passou. */
export function isReservationOverdue(order: Pick<Order, 'reservationExpiresAt'>, now: Date): boolean {
  return !!order.reservationExpiresAt && new Date(order.reservationExpiresAt).getTime() < now.getTime();
}

/** A reserva deve ser liberada: venceu, ou o pedido já foi recusado, expirado, estornado ou cancelado. */
export function shouldReleaseReservation(order: Pick<Order, 'reservationExpiresAt' | 'payment' | 'fulfillment'>, now: Date): boolean {
  if (!order.reservationExpiresAt) return false;
  if (isReservationOverdue(order, now)) return true;
  return order.payment.status !== 'pendente' || order.fulfillment === 'cancelado';
}

/** Pix pendente cujo prazo de pagamento passou. */
export function isPixOverdue(order: Pick<Order, 'payment'>, now: Date): boolean {
  const { method, status, expiresAt } = order.payment;
  return method === 'pix' && status === 'pendente' && !!expiresAt && new Date(expiresAt).getTime() < now.getTime();
}

/** Tentativa que não deu certo: o mesmo pedido não pode mais ser pago, então a nova tentativa precisa de outra chave. */
export function isFailedAttempt(order: Pick<Order, 'payment'>): boolean {
  return order.payment.status === 'recusado' || order.payment.status === 'expirado' || order.payment.status === 'estornado';
}

/**
 * Aprovação que chega com reserva já vencida (ou depois do Pix vencido) não é confirmada direto:
 * vai para conciliação antes da expedição, com ou sem estoque disponível.
 */
export function isLateApproval(order: Pick<Order, 'reservationExpiresAt' | 'payment'>, now: Date): boolean {
  return order.payment.status === 'expirado' || !(order.reservationExpiresAt && new Date(order.reservationExpiresAt).getTime() >= now.getTime());
}
