// Prazos da compra: reserva de estoque e validade do Pix. Funções sobre o estado, chamadas dentro de uma escrita.
import type { Order, StoreState } from '@/lib/data/types';
import { isPixOverdue, shouldReleaseReservation } from './orders';
import { releaseReservation } from './stock';

export function itemsOf(order: Order) {
  return order.items.map((i) => ({ productId: i.productId, variantId: i.sku, qty: i.qty }));
}

export function pushEvent(order: Order, actor: string, text: string, at: string) {
  order.events.push({ at, actor, text });
  order.updatedAt = at;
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

/** Intervalo mínimo entre duas varreduras feitas pelas leituras. */
export const INTERVALO_DA_VARREDURA_MS = 30_000;

/**
 * Aplica os prazos vencidos no máximo uma vez por intervalo. Devolve o horário da última varredura.
 * Relógio atrasado em relação à última varredura também varre: o horário guardado não pode travar as próximas.
 */
export function varrerVencidos(state: StoreState, ultima: number | undefined, now: Date): number {
  const agora = now.getTime();
  if (ultima !== undefined && agora >= ultima && agora - ultima < INTERVALO_DA_VARREDURA_MS) return ultima;
  releaseOverdueReservationsInState(state, now);
  expireOverduePixInState(state, now);
  return agora;
}
