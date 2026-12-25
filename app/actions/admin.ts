'use server';

// Server actions do painel de gestão (ADMIN 01). Cada ação confere o papel no servidor (requireRole)
// antes de qualquer leitura ou escrita. Expedição (papel 'expedicao') só alcança pedidos e expedição.
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/session';
import { read, write } from '@/lib/data/repository';
import type { Role, StoreState } from '@/lib/data/types';
import { conferirRecorte } from '@/lib/integrations/transparencia';
import { cancelarPedidoComCobranca } from '@/lib/services/cancelamento';
import * as Contestacao from '@/lib/services/contestacao';
import { aceitarRecebido, devolverRecebido } from '@/lib/services/recebimento';
import { concluirConferenciaDoEstornado, informarIdentificadorDoEstorno, registrarReembolso, type ReembolsoInput } from '@/lib/services/reembolso';
import { salvarConfiguracoes, type ConfigLojaInput } from '@/lib/services/configuracoes';
import * as Catalogo from '@/lib/services/admin-catalog';
import * as Expedicao from '@/lib/services/fulfillment';
import * as Financeiro from '@/lib/services/financeiro';
import * as Campanhas from '@/lib/services/campaigns';
import { parseBRLToCents } from '@/lib/domain/money';
import * as Atendimento from '@/lib/services/atendimento';
import type { Resultado } from '@/lib/services/fulfillment';

const SO_GESTAO: Role[] = ['gestao'];
const GESTAO_E_EXPEDICAO: Role[] = ['gestao', 'expedicao'];

async function executar(
  papeis: Role[],
  destino: string,
  fn: (state: StoreState, ator: string, agora: Date) => Resultado,
): Promise<Resultado> {
  const usuario = await requireRole(papeis, destino);
  try {
    const agora = new Date();
    const r = await write((s) => fn(s, usuario.name, agora));
    if (r.ok) revalidatePath('/admin', 'layout');
    return r;
  } catch {
    return { ok: false, erro: 'Não foi possível gravar agora. O que você preencheu continua na tela; tente de novo.' };
  }
}

// ---------------------------------------------------------------- Pedidos e expedição

export async function iniciarSeparacaoAction(orderId: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/pedidos', (s, a, n) => Expedicao.iniciarSeparacao(s, orderId, a, n));
}

/** Conciliação: só a gestão decide. Motivo e histórico ficam no pedido e na auditoria. */
export async function resolverConciliacaoAction(
  orderId: string,
  decisao: Expedicao.DecisaoConciliacao,
  motivo: string,
): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => Expedicao.resolverConciliacao(s, orderId, decisao, motivo, a, n));
}

/** Pedido já estornado com outro valor para conferir: a gestão diz o que fez e encerra a conferência. */
export async function concluirConferenciaAction(orderId: string, motivo: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => concluirConferenciaDoEstornado(s, orderId, motivo, a, n));
}

/** Pagamento com valor diferente do total: só a gestão decide, uma vez, se aceita ou devolve o que entrou. */
export async function aceitarRecebidoAction(orderId: string, input: { motivo: string; diferencaDevolvida: boolean }): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => aceitarRecebido(s, orderId, input, a, n));
}

export async function devolverRecebidoAction(orderId: string, input: { motivo: string; devolvido: boolean }): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => devolverRecebido(s, orderId, input, a, n));
}

export async function cancelarPedidoAction(orderId: string, motivo: string): Promise<Resultado> {
  const usuario = await requireRole(SO_GESTAO, '/admin/pedidos');
  try {
    const agora = new Date();
    const r = await cancelarPedidoComCobranca(orderId, (s) => Expedicao.cancelarPedido(s, orderId, motivo, usuario.name, agora), agora);
    if (r.ok) revalidatePath('/admin', 'layout');
    return r;
  } catch {
    return { ok: false, erro: 'Não foi possível gravar agora. O que você preencheu continua na tela; tente de novo.' };
  }
}

/** Devolução de parte ou de todo o valor. Ao completar o total, o pagamento fica estornado. */
export async function registrarReembolsoAction(orderId: string, input: ReembolsoInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => registrarReembolso(s, orderId, input, a, n));
}

/** Estorno registrado sem o identificador do provedor: a gestão informa depois. */
export async function informarIdentificadorAction(orderId: string, identificador: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => informarIdentificadorDoEstorno(s, orderId, identificador, a, n));
}

/** Contestação da cobrança: só a gestão registra, libera a expedição e encerra. Nada vai para o provedor. */
export async function abrirContestacaoAction(orderId: string, input: Contestacao.ContestacaoInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => Contestacao.abrirContestacao(s, orderId, input, a, n));
}

export async function liberarContestacaoAction(orderId: string, motivo: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => Contestacao.liberarApesarDaContestacao(s, orderId, motivo, a, n));
}

export async function encerrarContestacaoAction(orderId: string, input: { id: string; resultado: string; observacao: string }): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => Contestacao.encerrarContestacao(s, orderId, input, a, n));
}

export async function reabrirSeparacaoAction(orderId: string, motivo: string, volumeId?: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.reabrirSeparacao(s, orderId, motivo, a, n, volumeId));
}

/** Com transportadora vai o código de rastreio; na entrega da própria loja, o nome de quem saiu com a caixa. */
export async function marcarEnviadoAction(
  orderId: string,
  input: { postado: boolean; trackingCode?: string; entregador?: string; volumeId?: string },
): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.marcarEnviado(s, orderId, input, a, n));
}

export async function marcarDisponivelAction(orderId: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.marcarDisponivelParaRetirada(s, orderId, a, n));
}

export async function marcarEntregueAction(orderId: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/pedidos', (s, a, n) => Expedicao.marcarEntregue(s, orderId, a, n));
}

/** Divide o pedido em volumes: grupos[i] são os SKUs do volume i+1. */
export async function definirVolumesAction(orderId: string, grupos: Expedicao.UnidadesDaPeca[][]): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.definirVolumes(s, orderId, grupos, a, n));
}

export async function salvarConferenciaAction(orderId: string, contadas: Expedicao.UnidadesDaPeca[], volumeId?: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.salvarConferencia(s, orderId, contadas, a, n, volumeId));
}

export async function exigirProtecaoAction(orderId: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.exigirProtecao(s, orderId, a, n));
}

export async function dispensarProtecaoAction(orderId: string, motivo: string): Promise<Resultado> {
  const { roles } = await requireRole(GESTAO_E_EXPEDICAO, '/admin/expedicao');
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.dispensarProtecao(s, orderId, motivo, roles.includes('gestao'), a, n));
}

export async function registrarFotoAction(orderId: string, foto: Expedicao.FotoInput): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.registrarFoto(s, orderId, foto, a, n));
}

export async function salvarRastreioAction(orderId: string, codigo: string, volumeId?: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.salvarRastreio(s, orderId, codigo, a, n, volumeId));
}

export async function liberarExpedicaoAction(orderId: string, volumeId?: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.liberarExpedicao(s, orderId, a, n, volumeId));
}

export async function registrarConsultaAction(orderId: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.registrarConsultaExpedicao(s, orderId, a, n));
}

// ---------------------------------------------------------------- Catálogo

export async function salvarProdutoAction(input: Catalogo.ProdutoInput): Promise<Catalogo.ResultadoProduto> {
  return executar(SO_GESTAO, '/admin/produtos', (s, a, n) => Catalogo.salvarProduto(s, input, a, n, conferirRecorte));
}

export async function duplicarProdutoAction(id: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/produtos', (s, a, n) => Catalogo.duplicarProduto(s, id, a, n));
}

export async function arquivarProdutoAction(id: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/produtos', (s, a, n) => Catalogo.arquivarProduto(s, id, a, n));
}

export async function excluirRascunhoAction(id: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/produtos', (s, a, n) => Catalogo.excluirRascunho(s, id, a, n));
}

export async function restaurarVersaoProdutoAction(id: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/produtos', (s, a, n) => Catalogo.restaurarVersaoProduto(s, id, a, n));
}

// ---------------------------------------------------------------- Estoque

export async function ajustarEstoqueAction(input: Catalogo.AjusteEstoqueInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/estoque', (s, a, n) => Catalogo.ajustarEstoque(s, input, a, n));
}

/** Passo 1 do lote: lê o texto e mostra a prévia. Não grava nada. */
export async function previaLoteAction(texto: string, motivo: string): Promise<Catalogo.PreviaLote> {
  await requireRole(SO_GESTAO, '/admin/estoque');
  const lido = Catalogo.lerLoteTexto(texto);
  if (lido.erros.length > 0) return { linhas: [], erros: lido.erros, pronto: false };
  return read((s) => Catalogo.previaLote(s, lido.linhas, motivo));
}

/** Passo 2 do lote: confirmação. Revalida tudo e aplica o lote inteiro ou nada. */
export async function aplicarLoteAction(
  linhas: Catalogo.LinhaLote[],
  motivo: string,
  confirmado: boolean,
): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/estoque', (s, a, n) => Catalogo.aplicarLote(s, linhas, motivo, confirmado, a, n));
}

// ---------------------------------------------------------------- Vitrine, looks, promoções, configurações

export async function salvarVitrineAction(itens: Catalogo.MomentoInput[]): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/vitrine', (s, a, n) => Catalogo.salvarVitrine(s, itens, a, n));
}

/** versaoVista: marca da abertura que a tela mostrava. Sem ela, vale como tela antiga, e nada é publicado por cima. */
export async function publicarVitrineAction(itens: Catalogo.MomentoInput[], versaoVista: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/vitrine', (s, a, n) => Catalogo.publicarVitrine(s, itens, a, n, versaoVista ?? ''));
}

export async function descartarRascunhoVitrineAction(): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/vitrine', (s, a, n) => Catalogo.descartarRascunhoVitrine(s, a, n));
}

export async function restaurarVersaoVitrineAction(): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/vitrine', (s, a, n) => Catalogo.restaurarVersaoVitrine(s, a, n));
}

export async function salvarLookAction(input: Catalogo.LookInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/vitrine', (s, a, n) => Catalogo.salvarLook(s, input, a, n));
}

export async function publicarLookAction(input: Catalogo.LookInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/vitrine', (s, a, n) => Catalogo.publicarLook(s, { ...input, versaoVista: input.versaoVista ?? '' }, a, n));
}

export async function tirarLookDaLojaAction(id: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/vitrine', (s, a, n) => Catalogo.tirarLookDaLoja(s, id, a, n));
}

export async function descartarRascunhoLookAction(id: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/vitrine', (s, a, n) => Catalogo.descartarRascunhoLook(s, id, a, n));
}

export async function restaurarVersaoLookAction(id: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/vitrine', (s, a, n) => Catalogo.restaurarVersaoLook(s, id, a, n));
}

export async function salvarCupomAction(input: Catalogo.CupomInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/promocoes', (s, a, n) => Catalogo.salvarCupom(s, input, a, n));
}

export async function salvarConfigAction(input: ConfigLojaInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/configuracoes', (s, a, n) => salvarConfiguracoes(s, input, a, n));
}

// ---------------------------------------------------------------- Atendimento, financeiro

export async function responderMensagemAction(id: string, texto: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/atendimento', (s, a, n) => Atendimento.responderMensagem(s, id, texto, a, n));
}

export async function atualizarProtocoloAction(id: string, status: string, texto: string, voltaram?: number, saida?: Atendimento.SaidaDaTroca): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => Atendimento.atualizarProtocolo(s, id, { status, texto, voltaram, saida }, a, n));
}

/** Troca concluída antes de a saída ser registrada: baixa a peça enviada, uma vez. */
export async function registrarSaidaDaTrocaAction(id: string, saida: Atendimento.SaidaDaTroca): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => Atendimento.registrarSaidaDaTroca(s, id, saida, a, n));
}

/** Troca sem peça para enviar: passa a ser devolução do valor. */
export async function virarDevolucaoAction(id: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => Atendimento.virarDevolucao(s, id, a, n));
}

export async function registrarLancamentoAction(input: Financeiro.LancamentoInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/financeiro', (s, a, n) => Financeiro.registrarLancamento(s, input, a, n));
}

// ---------------------------------------------------------------- Verba de campanhas

async function decidirVerba(fn: (ator: { name: string; roles: Role[] }) => ReturnType<typeof Campanhas.authorizeCampaignBudget>, mensagem: string): Promise<Resultado> {
  const usuario = await requireRole(SO_GESTAO, '/admin/financeiro/verbas');
  try {
    const r = await fn({ name: usuario.name, roles: usuario.roles });
    if (!r.ok) return { ok: false, erro: r.error, erros: r.field ? { [r.field]: r.error } : undefined };
    revalidatePath('/admin', 'layout');
    revalidatePath('/estudio', 'layout');
    return { ok: true, mensagem };
  } catch {
    return { ok: false, erro: 'Não foi possível gravar agora. Nada foi decidido; tente de novo.' };
  }
}

/** Autorizar a verba pedida pelo estúdio: conta, valor e limite confirmados pela gestão. Não ativa a campanha. */
export async function autorizarVerbaAction(dados: {
  campanha: string;
  contaConfirmada: boolean;
  valor: string;
  limite: string;
  /** Total do pedido que a tela mostrou. O servidor recusa se o período ou o valor mudou depois. */
  totalPedidoCents?: number;
}): Promise<Resultado> {
  return decidirVerba(async (ator) => {
    if (!dados.contaConfirmada) return { ok: false, error: 'Confirme a conta de anúncios antes de autorizar.', field: 'conta' };
    const valor = parseBRLToCents(String(dados.valor));
    const limite = parseBRLToCents(String(dados.limite));
    if (valor === null) return { ok: false, error: 'Informe o valor por dia em reais.', field: 'valor' };
    if (limite === null) return { ok: false, error: 'Informe o limite por dia em reais.', field: 'limite' };
    const totalPedidoCents = Number.isSafeInteger(dados.totalPedidoCents) ? dados.totalPedidoCents : undefined;
    return Campanhas.authorizeCampaignBudget(String(dados.campanha), { by: ator.name, dailyBudgetCents: valor, limitCents: limite, accountConfirmed: true, totalPedidoCents }, ator);
  }, 'Verba autorizada. O estúdio já vê a decisão, e nada foi gasto.');
}

export async function recusarVerbaAction(campanha: string, motivo: string): Promise<Resultado> {
  return decidirVerba((ator) => Campanhas.refuseCampaignBudget(String(campanha), String(motivo), ator), 'Verba recusada. A campanha voltou para rascunho, com o motivo para o estúdio.');
}
