// Registro de devolução de dinheiro pela gestão. O dinheiro em si volta pelo painel do provedor de pagamento:
// aqui ficam o valor, o motivo, quem registrou e o horário.
import type { StoreState } from '@/lib/data/types';
import { devolvivelAgora } from '@/lib/domain/contestacao';
import { formatBRL } from '@/lib/domain/money';
import { valorPago } from '@/lib/domain/recebimento';
import { lerIdentificadorDoEstorno, restanteADevolver, totalDevolvido } from '@/lib/domain/reembolso';
import { pecaSaiu } from '@/lib/domain/retirada';
import { prepararEmailsDeDevolucao } from './emails-pedido';
import { falha, log as registrarNoPedido, motivoValido, ok, type Resultado } from './fulfillment';
import { estornarNoEstado } from './payments';

export interface ReembolsoInput {
  valorCents: number;
  motivo: string;
  /** Identifica o envio do formulário: repetido (clique duplo, conexão ruim), não devolve de novo. */
  chave: string;
  /** Identificador da devolução no provedor, quando a gestão já o tem. */
  identificador?: string;
}

export function registrarReembolso(state: StoreState, orderId: string, input: ReembolsoInput, actor: string, now: Date): Resultado {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o) return falha('Pedido não encontrado.');
  const chave = String(input.chave ?? '').slice(0, 80);
  if (!chave) return falha('Não foi possível registrar. Atualize a página e tente de novo.');
  if (o.refunds?.some((r) => r.id === chave)) return ok('Devolução registrada.');
  if (o.payment.status !== 'aprovado') return falha('Só é possível devolver valor de pagamento aprovado.');

  const erros: Record<string, string> = {};
  const restante = restanteADevolver(o);
  const devolvivel = devolvivelAgora(o);
  if (devolvivel < restante && input.valorCents > devolvivel) {
    const erro = `Há ${formatBRL(restante - devolvivel)} em contestação. ${devolvivel > 0 ? `Até o resultado, dá para devolver até ${formatBRL(devolvivel)}.` : 'Encerre a contestação antes de devolver.'}`;
    return { ok: false, erro, erros: { valor: erro } };
  }
  if (!Number.isSafeInteger(input.valorCents) || input.valorCents <= 0) erros.valor = 'Informe o valor em reais, por exemplo 50,00.';
  else if (input.valorCents > restante) erros.valor = `O valor passa do que ainda pode ser devolvido: ${formatBRL(restante)}.`;
  const erroMotivo = motivoValido(String(input.motivo ?? ''));
  if (erroMotivo) erros.motivo = erroMotivo;
  const { ref, erro: erroRef } = lerIdentificadorDoEstorno(input.identificador);
  if (erroRef) erros.identificador = erroRef;
  if (Object.keys(erros).length > 0) return { ok: false, erro: 'Revise os campos destacados.', erros };

  const motivo = input.motivo.trim();
  o.refunds = [...(o.refunds ?? []), { id: chave, amountCents: input.valorCents, reason: motivo, actor, at: now.toISOString(), ...(ref ? { providerRef: ref } : {}) }];
  const completo = input.valorCents === restante;
  const soma = completo ? 'Valor total devolvido.' : `Devolvido até agora: ${formatBRL(totalDevolvido(o))} de ${formatBRL(valorPago(o))}.`;
  const saiu = pecaSaiu(o);
  if (completo) {
    estornarNoEstado(state, o, now.toISOString());
    o.estornoRef = ref;
  }
  registrarNoPedido(
    state,
    o,
    actor,
    `devolução de ${formatBRL(input.valorCents)} registrada: ${motivo}. ${soma}${ref ? ` Identificador no provedor: ${ref}.` : ''}${completo && saiu ? ' Pedido já entregue ou enviado: a devolução física é tratada fora do painel.' : ''}`,
    now,
  );
  o.events.at(-1)!.semValor = 'Devolução registrada.';
  prepararEmailsDeDevolucao(state, o, now);
  return ok(completo ? 'Devolução registrada. O valor total do pedido foi devolvido.' : 'Devolução registrada.');
}

/** Estorno registrado sem o identificador do provedor: a gestão informa depois, uma vez, e o pedido sai da Conciliação. */
export function informarIdentificadorDoEstorno(state: StoreState, orderId: string, texto: string, actor: string, now: Date): Resultado {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o) return falha('Pedido não encontrado.');
  if (o.payment.status !== 'estornado') return falha('Só o pedido estornado por inteiro tem identificador de estorno.');
  if (o.estornoRef) return falha('O identificador deste estorno já foi informado.');
  const { ref, erro } = lerIdentificadorDoEstorno(texto);
  if (!ref) return { ok: false, erro: 'Revise o campo destacado.', erros: { identificador: erro ?? 'Informe o identificador que o painel do provedor mostra.' } };
  o.estornoRef = ref;
  registrarNoPedido(state, o, actor, `identificador do estorno no provedor informado: ${ref}.`, now, true);
  return ok('Identificador registrado. O pedido saiu da lista para conferir.');
}

/** Pedido já estornado que ainda tinha dinheiro para conferir (segundo pagamento ou aviso com outro valor): a gestão diz o que fez. */
export function concluirConferenciaDoEstornado(state: StoreState, orderId: string, motivo: string, actor: string, now: Date): Resultado {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o) return falha('Pedido não encontrado.');
  if (o.payment.status !== 'estornado' || !o.reconciliationNeeded) return falha('Este pedido não tem valor para conferir depois do estorno.');
  const erro = motivoValido(String(motivo ?? ''));
  if (erro) return { ok: false, erro, erros: { motivo: erro } };
  o.reconciliationNeeded = false;
  registrarNoPedido(state, o, actor, `conferência concluída depois do estorno. O que foi feito: ${motivo.trim()}.`, now, true);
  return ok('Conferência concluída.');
}
