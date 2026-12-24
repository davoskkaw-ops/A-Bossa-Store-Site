// Decisão da gestão sobre um pagamento recebido com valor diferente do total: aceitar ou devolver, uma vez só.
import type { StoreState } from '@/lib/data/types';
import { formatBRL } from '@/lib/domain/money';
import { recebimentoEmAberto } from '@/lib/domain/recebimento';
import { consumeStock, shortagesFor } from '@/lib/domain/stock';
import { itemsOf, pushEvent } from '@/lib/domain/vencimentos';
import { prepararEmail } from './emails-pedido';
import { falha, log, motivoValido, ok, type Resultado } from './fulfillment';
import { devolverRecebidoNoEstado } from './payments';
import { registrarReembolso } from './reembolso';
import { esvaziarSacolaPaga } from './sacola';

const SEM_DECISAO = 'Este pedido não tem pagamento com valor diferente à espera de decisão.';

/** O valor recebido vira o pagamento do pedido. A menos, a diferença é desconto da loja; a mais, volta ao cliente no mesmo ato. */
export function aceitarRecebido(
  state: StoreState,
  orderId: string,
  input: { motivo: string; /** A gestão já devolveu, no provedor, o que veio a mais. */ diferencaDevolvida?: boolean },
  actor: string,
  now: Date,
): Resultado {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o) return falha('Pedido não encontrado.');
  const recebido = recebimentoEmAberto(o);
  if (!recebido) return falha(SEM_DECISAO);
  const motivo = String(input.motivo ?? '').trim();
  const erroMotivo = motivoValido(motivo);
  if (erroMotivo) return falha(erroMotivo);
  const aMais = recebido.amountCents - o.totalCents;
  if (aMais > 0 && input.diferencaDevolvida !== true) {
    return falha(`Entraram ${formatBRL(aMais)} a mais. Devolva a diferença no painel do provedor e confirme antes de aceitar.`);
  }
  const itens = itemsOf(o);
  const reservado = !!o.reservationExpiresAt;
  if (!o.stockConsumed) {
    if (!reservado && shortagesFor(state.products, itens).length > 0) {
      return falha('Não há estoque para este pedido. Devolva o valor recebido e cancele.');
    }
    state.products = consumeStock(state.products, itens, reservado);
    o.stockConsumed = true;
  }

  const at = now.toISOString();
  o.reservationExpiresAt = undefined;
  if (aMais < 0) {
    o.storeDiscountCents = -aMais;
    o.discountCents -= aMais;
    o.totalCents = recebido.amountCents;
  }
  o.payment.status = 'aprovado';
  if (o.fulfillment === 'cancelado') o.fulfillment = 'a_separar';
  o.reconciliationNeeded = false;
  recebido.decision = { result: 'aceito', by: actor, at, reason: motivo };
  pushEvent(
    o,
    'pagamento',
    `Pagamento aprovado com o valor recebido, de ${formatBRL(recebido.amountCents)}.${aMais < 0 ? ` A loja deu a diferença de ${formatBRL(-aMais)} como desconto.` : ''}`,
    at,
  );
  prepararEmail(state, o, 'pagamento_confirmado', now);
  esvaziarSacolaPaga(state, o);
  if (aMais > 0) registrarReembolso(state, o.id, { valorCents: aMais, motivo, chave: `diferenca-${o.id}` }, actor, now);
  log(state, o, actor, `valor recebido de ${formatBRL(recebido.amountCents)} aceito, com total de ${formatBRL(recebido.orderTotalCents)}. Motivo: ${motivo}.`, now, true);
  return ok('Valor aceito. O pedido seguiu para a separação.');
}

/** O que entrou volta ao cliente, por inteiro, e o pedido é encerrado. */
export function devolverRecebido(
  state: StoreState,
  orderId: string,
  input: { motivo: string; /** A gestão já devolveu o valor no provedor. */ devolvido: boolean },
  actor: string,
  now: Date,
): Resultado {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o) return falha('Pedido não encontrado.');
  const recebido = recebimentoEmAberto(o);
  if (!recebido) return falha(SEM_DECISAO);
  const motivo = String(input.motivo ?? '').trim();
  const erroMotivo = motivoValido(motivo);
  if (erroMotivo) return falha(erroMotivo);
  if (input.devolvido !== true) return falha(`Devolva ${formatBRL(recebido.amountCents)} no painel do provedor e confirme antes de cancelar o pedido.`);
  devolverRecebidoNoEstado(state, o, `recebido-${o.id}`, motivo, actor, now);
  log(state, o, actor, `valor recebido de ${formatBRL(recebido.amountCents)} devolvido e pedido cancelado, com total de ${formatBRL(recebido.orderTotalCents)}. Motivo: ${motivo}.`, now, true);
  return ok('Devolução registrada e pedido cancelado.');
}
