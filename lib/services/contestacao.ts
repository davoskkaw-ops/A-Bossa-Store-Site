// Contestação de cobrança, registrada pela gestão ou avisada pelo provedor. O painel só acompanha: a resposta ao banco é feita no provedor.
import { write } from '@/lib/data/repository';
import type { Dispute, StoreState } from '@/lib/data/types';
import { contestacaoAberta, expedicaoRetida, RESULTADO_CONTESTACAO } from '@/lib/domain/contestacao';
import { formatBRL } from '@/lib/domain/money';
import { PAYMENT_LABEL } from '@/lib/domain/orders';
import { recebimentoEmAberto } from '@/lib/domain/recebimento';
import { restanteADevolver } from '@/lib/domain/reembolso';
import { pushEvent } from '@/lib/domain/vencimentos';
import { diaLocal } from './admin-catalog';
import { prepararEmailsDeDevolucao } from './emails-pedido';
import { falha, log, motivoValido, ok, type Resultado } from './fulfillment';
import { avisarGestao, estornarNoEstado, pedidoDoAviso, tentativaDoAviso, type AvisoDoProvedor, type PaymentOutcome } from './payments';

export interface ContestacaoInput {
  valorCents: number;
  motivo: string;
  /** Dia em que o provedor avisou, no formato AAAA-MM-DD. */
  avisadaEm: string;
  /** Identifica o envio do formulário: repetido, não abre outra. */
  chave: string;
}

const pedidoDe = (state: StoreState, id: string) => state.orders.find((o) => o.id === id);

function diaValido(dia: string): boolean {
  const data = new Date(`${dia}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(dia) && !Number.isNaN(data.getTime()) && data.toISOString().startsWith(dia);
}

export function abrirContestacao(state: StoreState, orderId: string, input: ContestacaoInput, actor: string, now: Date): Resultado {
  const o = pedidoDe(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const chave = String(input.chave ?? '').slice(0, 80);
  if (!chave) return falha('Não foi possível registrar. Atualize a página e tente de novo.');
  if (o.disputes?.some((d) => d.id === chave)) return ok('Contestação registrada.');
  if (o.payment.status !== 'aprovado') return falha('Só é possível registrar contestação de pagamento aprovado.');
  if (contestacaoAberta(o)) return falha('Este pedido já tem uma contestação aberta. Encerre a atual antes de registrar outra.');

  const erros: Record<string, string> = {};
  const restante = restanteADevolver(o);
  if (!Number.isSafeInteger(input.valorCents) || input.valorCents <= 0) erros.valor = 'Informe o valor em reais, por exemplo 50,00.';
  else if (input.valorCents > restante) erros.valor = `O valor passa do que resta do pagamento: ${formatBRL(restante)}.`;
  const motivo = String(input.motivo ?? '').trim();
  const erroMotivo = motivoValido(motivo);
  if (erroMotivo) erros.motivo = erroMotivo;
  const dia = String(input.avisadaEm ?? '');
  if (!diaValido(dia)) erros.avisadaEm = 'Informe o dia em que o provedor avisou.';
  else if (dia > diaLocal(now)) erros.avisadaEm = 'O dia do aviso não pode estar no futuro.';
  else if (dia < diaLocal(new Date(o.createdAt))) erros.avisadaEm = 'O dia do aviso não pode ser anterior ao pedido.';
  if (Object.keys(erros).length > 0) return { ok: false, erro: 'Revise os campos destacados.', erros };

  const aberta: Dispute = { id: chave, amountCents: input.valorCents, reason: motivo, notifiedOn: dia, openedBy: actor, openedAt: now.toISOString() };
  o.disputes = [...(o.disputes ?? []), aberta];
  const retida = expedicaoRetida(o);
  log(
    state,
    o,
    actor,
    `contestação de ${formatBRL(aberta.amountCents)} registrada, avisada pelo provedor em ${dia.split('-').reverse().join('/')}: ${motivo}.${retida ? ' Expedição retida.' : ''}`,
    now,
    true,
  );
  return ok(retida ? 'Contestação registrada. A expedição fica retida até o resultado.' : 'Contestação registrada.');
}

/**
 * Contestação que o provedor avisou sozinho. Vale como a registrada pela gestão: retém o que ainda não saiu e espera o
 * resultado. O mesmo pagamento abre uma contestação só; o que não cabe abrir vira aviso para a gestão conferir.
 */
export async function contestacaoDoProvedor(aviso: AvisoDoProvedor, now: Date): Promise<PaymentOutcome> {
  return write((state): PaymentOutcome => {
    if (state.processedWebhookEvents.includes(aviso.eventId)) {
      return { ok: true, duplicate: true, orderId: aviso.orderId ?? '', note: 'Evento já processado.' };
    }
    const o = pedidoDoAviso(state, aviso);
    if (!o) return { ok: false, error: 'Pedido não encontrado para este aviso.' };
    state.processedWebhookEvents.push(aviso.eventId);
    const amountCents = aviso.amountCents && aviso.amountCents > 0 ? aviso.amountCents : restanteADevolver(o);
    const chegou = `o provedor avisou uma contestação de ${formatBRL(amountCents)}`;
    const soAvisar = (motivo: string): PaymentOutcome => {
      log(state, o, 'pagamento', `${chegou}. ${motivo}`, now, true);
      avisarGestao(state, `Pedido #${o.number}: ${chegou}. ${motivo}`, now);
      return { ok: true, duplicate: false, orderId: o.id, note: 'Contestação registrada para a gestão conferir.' };
    };

    if (contestacaoAberta(o)) return soAvisar('O pedido já tem uma contestação aberta no painel.');
    if (o.disputes?.some((d) => d.providerRef === aviso.providerRef)) return soAvisar('Ela já foi encerrada no painel: confira o resultado no provedor.');
    if (tentativaDoAviso(o, aviso.providerRef)) return soAvisar('Ela é de uma tentativa anterior de pagamento deste pedido. Confira no provedor.');
    if (o.payment.status !== 'aprovado') {
      const situacao = recebimentoEmAberto(o) ? 'Recebido com valor diferente' : PAYMENT_LABEL[o.payment.status];
      return soAvisar(`O pagamento está em "${situacao}" no painel. Confira no provedor.`);
    }
    o.disputes = [
      ...(o.disputes ?? []),
      { id: aviso.eventId, amountCents, reason: 'Aviso automático do provedor de pagamento', notifiedOn: diaLocal(now), openedBy: 'pagamento', openedAt: now.toISOString(), providerRef: aviso.providerRef },
    ];
    soAvisar(expedicaoRetida(o) ? 'Expedição retida.' : 'A peça já saiu da loja.');
    return { ok: true, duplicate: false, orderId: o.id, note: 'Contestação aberta.' };
  });
}

/** Solta a expedição com a contestação ainda aberta. */
export function liberarApesarDaContestacao(state: StoreState, orderId: string, motivo: string, actor: string, now: Date): Resultado {
  const o = pedidoDe(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  if (!expedicaoRetida(o)) return falha('A expedição deste pedido não está retida.');
  const reason = String(motivo ?? '').trim();
  const erroMotivo = motivoValido(reason);
  if (erroMotivo) return falha(erroMotivo);
  contestacaoAberta(o)!.release = { by: actor, at: now.toISOString(), reason };
  log(state, o, actor, `expedição liberada com a contestação aberta. Motivo: ${reason}.`, now, true);
  return ok('Expedição liberada. A contestação continua aberta.');
}

export function encerrarContestacao(
  state: StoreState,
  orderId: string,
  input: { id: string; resultado: string; observacao: string },
  actor: string,
  now: Date,
): Resultado {
  const o = pedidoDe(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const d = contestacaoAberta(o);
  if (!d || d.id !== input.id) return falha('Esta contestação já foi encerrada.');
  const result = (['ganhou', 'perdeu'] as const).find((r) => r === input.resultado);
  const note = String(input.observacao ?? '').trim();
  const erros: Record<string, string> = {};
  if (!result) erros.resultado = 'Escolha o resultado da contestação.';
  if (note.length < 3 || note.length > 500) erros.observacao = 'Escreva uma observação de 3 a 500 caracteres.';
  if (!result || erros.observacao) return { ok: false, erro: 'Revise os campos destacados.', erros };

  const at = now.toISOString();
  d.closed = { by: actor, at, result, note };
  const registro = `contestação de ${formatBRL(d.amountCents)} encerrada. ${RESULTADO_CONTESTACAO[result]}. Observação: ${note}.`;
  log(state, o, actor, registro, now, true);
  if (result === 'ganhou') return ok('Contestação encerrada. O pagamento do pedido continua como estava.');

  const restante = restanteADevolver(o);
  const amountCents = Math.min(d.amountCents, restante);
  if (amountCents > 0) {
    o.refunds = [...(o.refunds ?? []), { id: `contestacao-${d.id}`, amountCents, reason: `Contestação perdida: ${d.reason}`, actor, at }];
    if (amountCents === restante) estornarNoEstado(state, o, at);
    else {
      pushEvent(o, actor, `devolução de ${formatBRL(amountCents)} registrada.`, at);
      o.events.at(-1)!.semValor = 'Devolução registrada.';
    }
    prepararEmailsDeDevolucao(state, o, now);
  }
  return ok(`Contestação encerrada. O valor de ${formatBRL(amountCents)} conta como devolvido.`);
}
