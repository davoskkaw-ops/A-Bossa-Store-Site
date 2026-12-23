// Aplica avisos de pagamento de forma idempotente. Eventos repetidos não mudam nada.
import { read, write } from '@/lib/data/repository';
import type { Order, PaymentStatus, StoreState } from '@/lib/data/types';
import { canTransitionPayment, isLateApproval, isPixOverdue, shouldReleaseReservation } from '@/lib/domain/orders';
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
    // Pix vencido que é pago mesmo assim: o dinheiro entrou, então a aprovação segue para conciliação.
    const lateAfterExpiry = current === 'expirado' && event.status === 'aprovado';
    if (!lateAfterExpiry && !canTransitionPayment(current, event.status)) {
      pushEvent(order, 'pagamento', `Aviso ignorado: ${current} → ${event.status} não é permitido.`, at);
      return { ok: true, duplicate: false, orderId: order.id, note: 'Transição ignorada.' };
    }

    const items = itemsOf(order);
    if (event.status === 'aprovado') {
      const late = isLateApproval(order, now);
      if (!order.stockConsumed) {
        if (!late) {
          state.products = consumeStock(state.products, items, true);
          order.stockConsumed = true;
        } else {
          // Reserva vencida: a aprovação sempre vai para conciliação antes da expedição (guia, página 14).
          // Se o estoque ainda existir, baixa agora para não vender a mesma unidade duas vezes.
          order.reconciliationNeeded = true;
          const disponivel = shortagesFor(state.products, items).length === 0;
          if (disponivel) {
            state.products = consumeStock(state.products, items, false);
            order.stockConsumed = true;
          }
          pushEvent(
            order,
            'pagamento',
            disponivel
              ? 'Pagamento chegou após a liberação da reserva. Estoque baixado; enviado para conciliação antes da expedição.'
              : 'Pagamento chegou após a liberação do estoque. Enviado para conciliação antes da expedição.',
            at,
          );
        }
      }
      // Pix vencido e pago depois: o cancelamento automático volta para 'a_separar', à espera da conciliação.
      if (lateAfterExpiry && order.fulfillment === 'cancelado') order.fulfillment = 'a_separar';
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
      const naoEntregue = order.fulfillment !== 'enviado' && order.fulfillment !== 'entregue';
      if (naoEntregue && (order.packages ?? []).some((p) => !!p.shippedAt)) {
        // Parte do pedido já saiu: as unidades enviadas não voltam ao estoque e o pedido não é cancelado sozinho.
        // A conciliação manual decide o que repor (resolverConciliacao, com 'estornar').
        order.payment.status = 'estornado';
        order.reconciliationNeeded = true;
        pushEvent(order, 'pagamento', 'Estorno após envio parcial: conciliação manual', at);
      } else {
        if (order.stockConsumed && naoEntregue) {
          state.products = restock(state.products, items);
        }
        order.payment.status = 'estornado';
        if (naoEntregue) order.fulfillment = 'cancelado';
        pushEvent(order, 'pagamento', 'Pagamento estornado.', at);
      }
    }
    return { ok: true, duplicate: false, orderId: order.id, note: `Pagamento: ${order.payment.status}.` };
  });
}

/** Libera reservas vencidas ou de pedidos recusados, expirados, estornados ou cancelados. Dentro de uma escrita. */
export function releaseOverdueReservationsInState(state: StoreState, now: Date): number {
  let released = 0;
  for (const order of state.orders) {
    if (!shouldReleaseReservation(order, now)) continue;
    state.products = releaseReservation(state.products, itemsOf(order));
    order.reservationExpiresAt = undefined;
    pushEvent(order, 'sistema', 'Reserva de estoque liberada por prazo.', now.toISOString());
    released++;
  }
  return released;
}

/** Marca como expirado o Pix pendente que passou do prazo. Dentro de uma escrita. */
export function expireOverduePixInState(state: StoreState, now: Date): number {
  let expired = 0;
  for (const order of state.orders) {
    if (!isPixOverdue(order, now)) continue;
    if (order.reservationExpiresAt) {
      state.products = releaseReservation(state.products, itemsOf(order));
      order.reservationExpiresAt = undefined;
    }
    order.payment.status = 'expirado';
    if (order.fulfillment === 'a_separar') order.fulfillment = 'cancelado';
    pushEvent(order, 'sistema', 'Pix venceu sem pagamento. Pedido marcado como expirado.', now.toISOString());
    expired++;
  }
  return expired;
}

/** Libera reservas vencidas. Pedidos Pix pendentes continuam válidos e podem ser pagos depois (conciliação). */
export async function releaseExpiredReservations(now: Date): Promise<number> {
  return write((state) => releaseOverdueReservationsInState(state, now));
}

/** Consulta/job: marca Pix vencidos como expirados. Retorna quantos pedidos mudaram. */
export async function expireOverduePix(now: Date): Promise<number> {
  return write((state) => expireOverduePixInState(state, now));
}

/** Registra falha de comunicação com o provedor (aviso recusado, consulta que falhou) para o painel de gestão. */
export async function recordIntegrationAlert(text: string, now: Date): Promise<void> {
  await write((state) => {
    state.audit.push({ at: now.toISOString(), actor: 'pagamento', area: 'integracoes', text: text.slice(0, 200) });
  });
}

export async function getOrderPaymentView(orderId: string) {
  return read((state) => {
    const o = state.orders.find((x) => x.id === orderId);
    return o ? { id: o.id, status: o.payment.status, fulfillment: o.fulfillment } : null;
  });
}

