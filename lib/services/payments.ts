// Aplica avisos de pagamento de forma idempotente. Eventos repetidos não mudam nada.
import { read, write } from '@/lib/data/repository';
import type { Order, PaymentStatus, StoreState } from '@/lib/data/types';
import { canTransitionPayment } from '@/lib/domain/orders';
import { consumeStock, releaseReservation, restock, shortagesFor } from '@/lib/domain/stock';

export type PaymentEvent = {
  eventId: string;
  orderId?: string;
  providerRef?: string;
  status: Extract<PaymentStatus, 'aprovado' | 'recusado' | 'expirado' | 'estornado'>;
  amountCents?: number;
};

export type PaymentOutcome =
  | { ok: true; duplicate: boolean; orderId: string; note: string }
  | { ok: false; error: string };

function itemsOf(order: Order) {
  return order.items.map((i) => ({ productId: i.productId, variantId: i.sku, qty: i.qty }));
}

function pushEvent(order: Order, actor: string, text: string, at: string) {
  order.events.push({ at, actor, text });
  order.updatedAt = at;
}

/** Aplica um evento de pagamento dentro de uma única escrita. Retorna o resultado para o log. */
export async function applyPaymentEvent(event: PaymentEvent, now: Date): Promise<PaymentOutcome> {
  return write((state: StoreState): PaymentOutcome => {
    if (state.processedWebhookEvents.includes(event.eventId)) {
      return { ok: true, duplicate: true, orderId: event.orderId ?? '', note: 'Evento já processado.' };
    }
    const order = state.orders.find(
      (o) => (event.orderId && o.id === event.orderId) || (event.providerRef && o.payment.providerRef === event.providerRef),
    );
    if (!order) return { ok: false, error: 'Pedido não encontrado para este aviso.' };
    state.processedWebhookEvents.push(event.eventId);
    const at = now.toISOString();

    if (event.amountCents !== undefined && event.amountCents !== order.totalCents) {
      order.reconciliationNeeded = true;
      pushEvent(order, 'pagamento', `Valor recebido (${event.amountCents}) difere do total (${order.totalCents}). Conciliação necessária.`, at);
      return { ok: true, duplicate: false, orderId: order.id, note: 'Valor divergente: enviado para conciliação.' };
    }

    const current = order.payment.status;
    if (current === event.status) {
      return { ok: true, duplicate: false, orderId: order.id, note: 'Status já aplicado.' };
    }
    if (!canTransitionPayment(current, event.status)) {
      pushEvent(order, 'pagamento', `Aviso ignorado: ${current} → ${event.status} não é permitido.`, at);
      return { ok: true, duplicate: false, orderId: order.id, note: 'Transição ignorada.' };
    }

    const items = itemsOf(order);
    if (event.status === 'aprovado') {
      const reservationActive = !!order.reservationExpiresAt && new Date(order.reservationExpiresAt).getTime() >= now.getTime();
      if (!order.stockConsumed) {
        if (reservationActive) {
          state.products = consumeStock(state.products, items, true);
          order.stockConsumed = true;
        } else if (shortagesFor(state.products, items).length === 0) {
          // Reserva já expirou, mas o estoque ainda existe: baixa direto.
          state.products = consumeStock(state.products, items, false);
          order.stockConsumed = true;
        } else {
          // Estoque foi liberado e acabou: não baixa e envia para conciliação antes da expedição.
          order.reconciliationNeeded = true;
          pushEvent(order, 'pagamento', 'Pagamento chegou após a liberação do estoque. Enviado para conciliação antes da expedição.', at);
        }
      }
      order.reservationExpiresAt = undefined;
      order.payment.status = 'aprovado';
      pushEvent(order, 'pagamento', 'Pagamento aprovado.', at);
    } else if (event.status === 'recusado' || event.status === 'expirado') {
      if (order.reservationExpiresAt) {
        state.products = releaseReservation(state.products, items);
        order.reservationExpiresAt = undefined;
      }
      order.payment.status = event.status;
      if (order.fulfillment === 'a_separar') order.fulfillment = 'cancelado';
      pushEvent(order, 'pagamento', event.status === 'recusado' ? 'Pagamento recusado.' : 'Pagamento expirado.', at);
    } else if (event.status === 'estornado') {
      if (order.stockConsumed && order.fulfillment !== 'enviado' && order.fulfillment !== 'entregue') {
        state.products = restock(state.products, items);
      }
      order.payment.status = 'estornado';
      if (order.fulfillment !== 'enviado' && order.fulfillment !== 'entregue') order.fulfillment = 'cancelado';
      pushEvent(order, 'pagamento', 'Pagamento estornado.', at);
    }
    return { ok: true, duplicate: false, orderId: order.id, note: `Pagamento: ${order.payment.status}.` };
  });
}

/** Libera reservas vencidas. Pedidos Pix pendentes continuam válidos e podem ser pagos depois (conciliação). */
export async function releaseExpiredReservations(now: Date): Promise<number> {
  return write((state) => {
    let released = 0;
    for (const order of state.orders) {
      if (!order.reservationExpiresAt) continue;
      if (new Date(order.reservationExpiresAt).getTime() >= now.getTime()) continue;
      state.products = releaseReservation(state.products, itemsOf(order));
      order.reservationExpiresAt = undefined;
      pushEvent(order, 'sistema', 'Reserva de estoque liberada por prazo.', now.toISOString());
      released++;
    }
    return released;
  });
}

export async function getOrderPaymentView(orderId: string) {
  return read((state) => {
    const o = state.orders.find((x) => x.id === orderId);
    return o ? { id: o.id, status: o.payment.status, fulfillment: o.fulfillment } : null;
  });
}

