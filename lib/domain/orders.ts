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
