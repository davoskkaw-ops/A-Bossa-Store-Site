// Máquinas de estado separadas: pagamento e expedição. Expedição só começa com pagamento aprovado.
import type { FulfillmentStatus, Order, PaymentStatus } from '@/lib/data/types';
import { expedicaoRetida } from './contestacao';
import { recebimentoEmAberto } from './recebimento';
import { exigeRastreio } from './shipping';

export const PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  pendente: ['aprovado', 'recusado', 'expirado'],
  aprovado: ['estornado'],
  recusado: [],
  expirado: [],
  estornado: [],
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

/** Pode iniciar separação? Só com pagamento aprovado e sem conciliação pendente. */
export function canStartFulfillment(order: Pick<Order, 'payment' | 'reconciliationNeeded'>): {
  ok: boolean;
  reason?: string;
} {
  if (order.payment.status !== 'aprovado') {
    return { ok: false, reason: 'O pagamento ainda não foi aprovado.' };
  }
  if (order.reconciliationNeeded) {
    return { ok: false, reason: 'O pagamento está em conciliação. Conclua a conciliação antes da expedição.' };
  }
  return { ok: true };
}

export type AcaoDaExpedicao =
  | 'iniciar' | 'dividir' | 'registrar' | 'rastreio' | 'liberar' | 'enviar' | 'disponivel' | 'entregar' | 'reabrir' | 'cancelar';

/** Situações em que cada ação cabe. A tela e o servidor leem a mesma tabela. */
const SITUACOES_DA_ACAO: Record<AcaoDaExpedicao, FulfillmentStatus[]> = {
  iniciar: ['a_separar'],
  dividir: ['em_separacao'],
  registrar: ['em_separacao'],
  rastreio: ['em_separacao'],
  liberar: ['em_separacao'],
  enviar: ['embalado'],
  disponivel: ['embalado'],
  entregar: ['enviado'],
  reabrir: ['embalado'],
  cancelar: ['a_separar'],
};

function foraDeHora(o: Pick<Order, 'fulfillment' | 'pickup' | 'carrier'>, acao: AcaoDaExpedicao): string {
  const { fulfillment: situacao } = o;
  if (situacao === 'cancelado') return 'O pedido está cancelado: não há expedição a fazer.';
  if (situacao === 'entregue') return o.pickup ? 'O pedido já foi retirado.' : 'O pedido já foi entregue.';
  if (situacao === 'enviado') return o.pickup ? 'O pedido já está disponível para retirada.' : 'O pedido já foi enviado.';
  if (acao === 'entregar') return o.pickup ? 'Marque como disponível antes de registrar a retirada.' : 'Só é possível marcar como entregue um pedido enviado.';
  if (acao === 'enviar') return `Libere a expedição antes de ${exigeRastreio(o) ? 'marcar como enviado' : 'registrar a saída para entrega'}.`;
  if (acao === 'disponivel') return 'Libere a expedição antes de marcar como disponível.';
  if (acao === 'reabrir') return 'Só é possível reabrir a separação de um pedido embalado.';
  if (acao === 'cancelar') return 'Este pedido não pode mais ser cancelado.';
  if (situacao === 'a_separar') return 'Inicie a separação antes de registrar a expedição.';
  return situacao === 'embalado'
    ? 'A expedição já foi liberada. Reabra a separação para alterar o registro.'
    : 'A separação deste pedido já começou.';
}

/** Aviso para quem separa: diz por que parou e quem resolve, sem valor nem motivo da contestação. */
export const RETIDA = 'Expedição retida: a cobrança deste pedido está em contestação. Só a gestão pode liberar.';

type PedidoNaExpedicao = Pick<Order, 'payment' | 'fulfillment' | 'reconciliationNeeded' | 'pickup' | 'carrier' | 'packages' | 'disputes' | 'received'>;

/**
 * Por que a ação não cabe agora, ou null quando cabe. Com volumes, enviar e reabrir valem para uma caixa enquanto as
 * outras ainda estão em separação; a situação de cada caixa é conferida à parte.
 */
export function recusaDaAcao(o: PedidoNaExpedicao, acao: AcaoDaExpedicao): string | null {
  if (acao === 'cancelar') {
    if (o.payment.status === 'aprovado') return 'Pedido pago não se cancela. Registre o estorno pelo fluxo de pagamento.';
    if (o.payment.status === 'estornado') return 'O pagamento deste pedido já foi estornado.';
    if (recebimentoEmAberto(o)) return 'Este pedido recebeu um pagamento que está em conferência. O cancelamento depende dessa decisão.';
  }
  if (o.pickup && acao === 'dividir') return 'Pedido de retirada não se divide em volumes.';
  if (o.pickup && acao === 'rastreio') return 'Pedido de retirada não tem código de rastreio.';
  if (o.pickup && acao === 'enviar') return 'Pedido de retirada não é enviado. Marque como disponível para retirada.';
  if (!o.pickup && acao === 'disponivel') return 'Este pedido é de entrega, e não de retirada.';
  const porCaixa = !!o.packages?.length && (acao === 'enviar' || acao === 'reabrir') && o.fulfillment === 'em_separacao';
  if (!porCaixa && !SITUACOES_DA_ACAO[acao].includes(o.fulfillment)) return foraDeHora(o, acao);
  if (acao === 'cancelar') return null;
  if (expedicaoRetida(o)) return RETIDA;
  if (acao === 'entregar') return null;
  return canStartFulfillment(o).reason ?? null;
}

/** Pedido ainda aberto para o cliente: aguardando pagamento ou pago e não entregue. */
export function isOpenForCustomer(order: Pick<Order, 'payment' | 'fulfillment'>): boolean {
  return order.payment.status === 'pendente' || (order.fulfillment !== 'entregue' && order.fulfillment !== 'cancelado');
}

/** Reserva de estoque ainda aberta cujo prazo já passou. Cartão em processamento segura a peça até a resposta. */
export function isReservationOverdue(order: Pick<Order, 'reservationExpiresAt' | 'payment'>, now: Date): boolean {
  if (order.payment.method === 'cartao' && order.payment.status === 'pendente') return false;
  return !!order.reservationExpiresAt && new Date(order.reservationExpiresAt).getTime() < now.getTime();
}

/**
 * A reserva deve ser liberada: venceu, ou o pedido já foi recusado, expirado, estornado ou cancelado.
 * Com dinheiro recebido à espera de decisão, a peça continua guardada.
 */
export function shouldReleaseReservation(order: Pick<Order, 'reservationExpiresAt' | 'payment' | 'fulfillment' | 'received'>, now: Date): boolean {
  if (!order.reservationExpiresAt || recebimentoEmAberto(order)) return false;
  if (isReservationOverdue(order, now)) return true;
  return order.payment.status !== 'pendente' || order.fulfillment === 'cancelado';
}

/** Pix pendente cujo prazo de pagamento passou sem que nada fosse recebido. */
export function isPixOverdue(order: Pick<Order, 'payment' | 'received'>, now: Date): boolean {
  if (recebimentoEmAberto(order)) return false;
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
  return order.payment.status === 'expirado' || !order.reservationExpiresAt || isReservationOverdue(order, now);
}
