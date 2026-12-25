// Aplica avisos de pagamento de forma idempotente. Eventos repetidos não mudam nada.
import { read, write } from '@/lib/data/repository';
import type { Order, OrderAmounts, PaymentAttempt, PaymentStatus, StoreState } from '@/lib/data/types';
import { arquivarTentativa } from '@/lib/domain/tentativas';
import { formatBRL } from '@/lib/domain/money';
import { canTransitionPayment, isLateApproval, PAYMENT_LABEL } from '@/lib/domain/orders';
import { itensQueNaoSairam } from '@/lib/domain/packing';
import { recebimentoEmAberto, valorPago } from '@/lib/domain/recebimento';
import { anotarRestante, temOutroPagamento } from '@/lib/domain/reembolso';
import { pecaSaiu } from '@/lib/domain/retirada';
import { expireOverduePixInState, itemsOf, pushEvent, releaseOverdueReservationsInState } from '@/lib/domain/vencimentos';
import { prepararEmail, prepararEmailsDeDevolucao } from './emails-pedido';
import { esvaziarSacolaPaga } from './sacola';
import { consumeStock, releaseReservation, restock, shortagesFor } from '@/lib/domain/stock';

export { expireOverduePixInState, releaseOverdueReservationsInState };

export type PaymentEvent = {
  eventId: string;
  orderId?: string;
  providerRef?: string;
  status: Extract<PaymentStatus, 'aprovado' | 'recusado' | 'expirado' | 'estornado'>;
  amountCents?: number;
  /** Com 'expirado': o provedor cancelou a cobrança antes do prazo. */
  cancelada?: boolean;
  /** Com 'estornado': o identificador da devolução no provedor. */
  refundRef?: string;
};

/** Aviso do provedor sobre um pagamento, antes de saber o que ele pede. */
export type AvisoDoProvedor = Omit<PaymentEvent, 'status' | 'cancelada' | 'refundRef'> & { providerRef: string };

export type PaymentOutcome =
  | { ok: true; duplicate: boolean; orderId: string; note: string }
  | { ok: false; error: string };

/**
 * Dinheiro que entrou com valor diferente do total: fica guardado no pedido, à espera da decisão da gestão
 * (lib/services/recebimento.ts). Outro pagamento do mesmo pedido soma ao que já entrou.
 */
function anotarRecebido(order: Order, amountCents: number, ref: string | undefined, at: string): PaymentOutcome {
  const aberto = recebimentoEmAberto(order);
  if (aberto) {
    aberto.amountCents += amountCents;
    if (ref) aberto.refs.push(ref);
  } else {
    // Pedido vencido, recusado ou cancelado volta a esperar: entrou dinheiro, e o destino dele ainda não foi decidido.
    order.payment.status = 'pendente';
    if (order.fulfillment === 'cancelado') order.fulfillment = 'a_separar';
    order.chargeToClose = undefined;
    order.received = { amountCents, orderTotalCents: order.totalCents, at, refs: ref ? [ref] : [] };
  }
  order.reconciliationNeeded = true;
  pushEvent(
    order,
    'pagamento',
    aberto
      ? `Recebemos mais ${formatBRL(amountCents)}. Já entraram ${formatBRL(aberto.amountCents)} de um total de ${formatBRL(order.totalCents)}. A loja está conferindo.`
      : `Recebemos ${formatBRL(amountCents)}, diferente do total do pedido, de ${formatBRL(order.totalCents)}. A loja está conferindo.`,
    at,
  );
  return { ok: true, duplicate: false, orderId: order.id, note: 'Valor divergente: enviado para conciliação.' };
}

/** Devolve o valor recebido a mais ou a menos, cancela o pedido e solta a peça. Dentro de uma escrita. */
export function devolverRecebidoNoEstado(state: StoreState, order: Order, id: string, motivo: string, actor: string, now: Date, refundRef?: string): void {
  const at = now.toISOString();
  order.received!.decision = { result: 'devolvido', by: actor, at, reason: motivo };
  anotarRestante(order, { id, reason: motivo, actor, at, providerRef: refundRef });
  order.estornoRef = refundRef;
  if (order.reservationExpiresAt) {
    state.products = releaseReservation(state.products, itemsOf(order));
    order.reservationExpiresAt = undefined;
  }
  order.payment.status = 'estornado';
  order.fulfillment = 'cancelado';
  order.reconciliationNeeded = false;
  pushEvent(order, actor, `Valor recebido devolvido: ${formatBRL(order.received!.amountCents)}. Pedido cancelado.`, at);
  order.events.at(-1)!.semValor = 'Valor recebido devolvido. Pedido cancelado.';
  prepararEmailsDeDevolucao(state, order, now);
}

/** A tentativa paga volta a ser o pagamento do pedido, com os valores cobrados nela. */
function retomarTentativa(order: Order, tentativa: PaymentAttempt, at: string): void {
  arquivarTentativa(order, at);
  order.previousPayments = order.previousPayments!.filter((t) => t !== tentativa);
  const { method, status, providerRef, idempotencyKey, expiresAt, installments, delivery, endedAt: _fim, ...valores } = tentativa;
  Object.assign(order, valores satisfies OrderAmounts);
  // Entrega trocada por retirada, ou o contrário: vale a que foi cobrada na tentativa paga.
  if (delivery && !!delivery.pickup !== !!order.pickup) Object.assign(order, delivery);
  order.payment = { method, status, providerRef, idempotencyKey, expiresAt, installments };
}

/**
 * Aviso sobre uma tentativa que já foi trocada por outra. Recusa e vencimento ficam só no histórico dela.
 * Dinheiro que entrou por ela nunca se perde: o pedido fica com o pagamento recebido e segue para conciliação.
 */
function aplicarNaTentativaAnterior(
  state: StoreState,
  order: Order,
  tentativa: PaymentAttempt,
  event: PaymentEvent,
  now: Date,
): PaymentOutcome {
  const at = now.toISOString();
  const feito = (note: string): PaymentOutcome => ({ ok: true, duplicate: false, orderId: order.id, note });
  if (event.status !== 'aprovado') {
    if (tentativa.status !== 'aprovado' || event.status === 'estornado') tentativa.status = event.status;
    return feito('Aviso de tentativa anterior registrado.');
  }
  if (tentativa.status === 'aprovado') return feito('Status já aplicado.');
  const jaPago = order.payment.status === 'aprovado' || order.payment.status === 'estornado';
  if (!jaPago && event.amountCents !== undefined && event.amountCents !== tentativa.totalCents) {
    retomarTentativa(order, tentativa, at);
    return anotarRecebido(order, event.amountCents, event.providerRef, at);
  }
  tentativa.status = 'aprovado';
  order.reconciliationNeeded = true;
  if (jaPago) {
    pushEvent(order, 'pagamento', `Este pedido recebeu um segundo pagamento, de ${formatBRL(event.amountCents ?? tentativa.totalCents)}, de uma tentativa anterior. Devolva um dos dois antes de concluir a conciliação.`, at);
    return feito('Segundo pagamento: enviado para conciliação.');
  }

  const items = itemsOf(order);
  const reservado = !!order.reservationExpiresAt;
  if (!order.stockConsumed && (reservado || shortagesFor(state.products, items).length === 0)) {
    state.products = consumeStock(state.products, items, reservado);
    order.stockConsumed = true;
  }
  order.reservationExpiresAt = undefined;
  if (order.fulfillment === 'cancelado') order.fulfillment = 'a_separar';
  retomarTentativa(order, tentativa, at);
  pushEvent(order, 'pagamento', 'Pagamento aprovado em uma tentativa anterior. Enviado para conciliação antes da expedição.', at);
  prepararEmail(state, order, 'pagamento_confirmado', now);
  esvaziarSacolaPaga(state, order);
  return feito('Tentativa anterior paga: enviado para conciliação.');
}

/**
 * Pagamento estornado por inteiro: devolve o estoque do que não saiu, encerra o pedido e a conferência do pagamento.
 * Dentro de uma escrita. Um segundo pagamento ainda preso ao pedido mantém a conferência aberta.
 */
export function estornarNoEstado(state: StoreState, order: Order, at: string): void {
  const naoEntregue = !pecaSaiu(order);
  const parteEnviada = naoEntregue && (order.packages ?? []).some((p) => !!p.shippedAt);
  order.payment.status = 'estornado';
  order.reconciliationNeeded = temOutroPagamento(order);
  if (order.stockConsumed && naoEntregue) {
    state.products = restock(state.products, itemsOf({ ...order, items: itensQueNaoSairam(order) }));
    // Sem isto, outro encerramento do mesmo pedido devolveria as peças ao estoque outra vez.
    order.stockConsumed = false;
  }
  if (naoEntregue) order.fulfillment = 'cancelado';
  pushEvent(
    order,
    'pagamento',
    parteEnviada ? 'Pagamento estornado depois do envio de parte do pedido. O restante não será enviado.' : 'Pagamento estornado.',
    at,
  );
}

export function tentativaDoAviso(o: Order, providerRef: string | undefined): PaymentAttempt | undefined {
  return o.previousPayments?.find((t) => !!providerRef && t.providerRef === providerRef);
}

export function pedidoDoAviso(state: StoreState, aviso: Pick<PaymentEvent, 'orderId' | 'providerRef'>): Order | undefined {
  return state.orders.find(
    (o) =>
      (aviso.orderId && o.id === aviso.orderId) ||
      (aviso.providerRef && (o.payment.providerRef === aviso.providerRef || !!tentativaDoAviso(o, aviso.providerRef))),
  );
}

/** Aplica um evento de pagamento dentro de uma única escrita. Retorna o resultado para o log. */
export async function applyPaymentEvent(event: PaymentEvent, now: Date): Promise<PaymentOutcome> {
  return write((state: StoreState): PaymentOutcome => {
    if (state.processedWebhookEvents.includes(event.eventId)) {
      return { ok: true, duplicate: true, orderId: event.orderId ?? '', note: 'Evento já processado.' };
    }
    const order = pedidoDoAviso(state, event);
    if (!order) return { ok: false, error: 'Pedido não encontrado para este aviso.' };
    state.processedWebhookEvents.push(event.eventId);
    const at = now.toISOString();
    const semMudanca = (note: string): PaymentOutcome => ({ ok: true, duplicate: false, orderId: order.id, note });

    // Dinheiro já guardado com valor diferente: o mesmo pagamento não conta outra vez, e só a gestão decide o destino.
    if (event.status === 'aprovado' && event.providerRef && order.received?.refs.includes(event.providerRef)) {
      return semMudanca('Este pagamento já estava registrado.');
    }
    const tentativa = tentativaDoAviso(order, event.providerRef);
    if (recebimentoEmAberto(order)) {
      if (event.status === 'aprovado') {
        return anotarRecebido(order, event.amountCents ?? tentativa?.totalCents ?? order.totalCents, event.providerRef, at);
      }
      if (event.status === 'estornado') {
        devolverRecebidoNoEstado(state, order, event.eventId, 'Estorno avisado pelo provedor de pagamento', 'pagamento', now, event.refundRef);
        return semMudanca('Valor recebido devolvido.');
      }
      return semMudanca('Aviso ignorado: o pedido tem um valor recebido em conferência.');
    }
    if (tentativa) return aplicarNaTentativaAnterior(state, order, tentativa, event, now);

    const current = order.payment.status;
    if (event.amountCents !== undefined && event.amountCents !== valorPago(order)) {
      if (event.status === 'aprovado' && current !== 'aprovado' && current !== 'estornado') {
        return anotarRecebido(order, event.amountCents, event.providerRef, at);
      }
      if (event.status === 'aprovado' || event.status === 'estornado') {
        order.reconciliationNeeded = true;
        pushEvent(order, 'pagamento', `Aviso de ${event.status === 'aprovado' ? 'pagamento' : 'estorno'} de ${formatBRL(event.amountCents)}, diferente do valor deste pedido, de ${formatBRL(valorPago(order))}. A loja está conferindo.`, at);
        return semMudanca('Valor divergente: enviado para conciliação.');
      }
    }

    if (current === 'expirado' && event.status === 'expirado' && order.chargeToClose) {
      order.chargeToClose = undefined;
      pushEvent(order, 'pagamento', 'Cobrança encerrada.', at);
    }
    if (current === event.status) {
      // Estorno registrado antes à mão: o aviso traz o identificador que faltava.
      if (current === 'estornado' && event.refundRef && !order.estornoRef) {
        order.estornoRef = event.refundRef;
        order.events.push({ at, actor: 'pagamento', soGestao: true, text: `Identificador do estorno no provedor: ${event.refundRef}.` });
        order.updatedAt = at;
      }
      return { ok: true, duplicate: false, orderId: order.id, note: 'O pagamento já estava nesta situação.' };
    }
    // Pix vencido que é pago mesmo assim: o dinheiro entrou, então a aprovação segue para conciliação.
    const lateAfterExpiry = current === 'expirado' && event.status === 'aprovado';
    if (!lateAfterExpiry && !canTransitionPayment(current, event.status)) {
      order.events.push({
        at,
        actor: 'pagamento',
        soGestao: true,
        text: `Aviso de pagamento ignorado: o pedido está em "${PAYMENT_LABEL[current]}" e não pode passar para "${PAYMENT_LABEL[event.status]}".`,
      });
      order.updatedAt = at;
      return { ok: true, duplicate: false, orderId: order.id, note: 'Aviso ignorado: esta mudança não é possível na situação atual.' };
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
      order.chargeToClose = undefined;
      order.payment.status = 'aprovado';
      pushEvent(order, 'pagamento', 'Pagamento aprovado.', at);
      prepararEmail(state, order, 'pagamento_confirmado', now);
      esvaziarSacolaPaga(state, order);
    } else if (event.status === 'recusado' || event.status === 'expirado') {
      if (order.reservationExpiresAt) {
        state.products = releaseReservation(state.products, items);
        order.reservationExpiresAt = undefined;
      }
      order.payment.status = event.status;
      if (order.fulfillment === 'a_separar') order.fulfillment = 'cancelado';
      pushEvent(order, 'pagamento', event.status === 'recusado' ? 'Pagamento recusado.' : event.cancelada ? 'Cobrança cancelada pelo provedor de pagamento.' : 'Pagamento expirado.', at);
    } else if (event.status === 'estornado') {
      anotarRestante(order, { id: event.eventId, reason: 'Estorno avisado pelo provedor de pagamento', actor: 'pagamento', at, providerRef: event.refundRef });
      order.estornoRef = event.refundRef;
      estornarNoEstado(state, order, at);
      prepararEmailsDeDevolucao(state, order, now);
    }
    return { ok: true, duplicate: false, orderId: order.id, note: `Pagamento: ${order.payment.status}.` };
  });
}

/** Libera reservas vencidas. Pedidos Pix pendentes continuam válidos e podem ser pagos depois (conciliação). */
export async function releaseExpiredReservations(now: Date): Promise<number> {
  return write((state) => releaseOverdueReservationsInState(state, now));
}

/** Consulta/job: marca Pix vencidos como expirados. Retorna quantos pedidos mudaram. */
export async function expireOverduePix(now: Date): Promise<number> {
  return write((state) => expireOverduePixInState(state, now));
}

/** Aviso para a gestão sobre a comunicação com o provedor. Aparece em Avisos e no sino. Dentro de uma escrita. */
export function avisarGestao(state: StoreState, text: string, now: Date): void {
  state.audit.push({ at: now.toISOString(), actor: 'pagamento', area: 'integracoes', text: text.slice(0, 200) });
}

/** Registra falha de comunicação com o provedor (aviso recusado, consulta que falhou) para o painel de gestão. */
export async function recordIntegrationAlert(text: string, now: Date): Promise<void> {
  await write((state) => avisarGestao(state, text, now));
}

/** Situação do provedor que o painel não trata: a gestão fica sabendo, uma vez por aviso, e o pedido não muda. */
export async function registrarSituacaoDesconhecida(aviso: AvisoDoProvedor, situacao: string, now: Date): Promise<void> {
  await write((state) => {
    if (state.processedWebhookEvents.includes(aviso.eventId)) return;
    state.processedWebhookEvents.push(aviso.eventId);
    const o = pedidoDoAviso(state, aviso);
    avisarGestao(state, `${o ? `Pedido #${o.number}` : 'Pagamento sem pedido na loja'}: o provedor avisou a situação "${situacao}", que o painel não trata. Confira o pagamento no provedor.`, now);
  });
}

export async function getOrderPaymentView(orderId: string) {
  return read((state) => {
    const o = state.orders.find((x) => x.id === orderId);
    return o ? { id: o.id, status: o.payment.status, fulfillment: o.fulfillment } : null;
  });
}

