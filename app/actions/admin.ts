'use server';

// Server actions do painel de gestão (ADMIN 01). Cada ação confere o papel no servidor (requireRole)
// antes de qualquer leitura ou escrita. Expedição (papel 'expedicao') só alcança pedidos e expedição.
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/session';
import { read, write } from '@/lib/data/repository';
import type { Role, StoreState } from '@/lib/data/types';
import { applyPaymentEvent } from '@/lib/services/payments';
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

export async function cancelarPedidoAction(orderId: string, motivo: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/pedidos', (s, a, n) => Expedicao.cancelarPedido(s, orderId, motivo, a, n));
}

/** Estorno: o estado do pagamento muda pelo applyPaymentEvent (idempotente); depois o pedido recebe o registro. */
export async function registrarEstornoAction(orderId: string, motivo: string): Promise<Resultado> {
  const usuario = await requireRole(SO_GESTAO, '/admin/pedidos');
  try {
    const pre = await read((s) => Expedicao.preverEstorno(s, orderId, motivo));
    if (!pre.ok) return pre;
    const agora = new Date();
    const pagamento = await applyPaymentEvent({ eventId: `estorno-${orderId}-${agora.getTime()}`, orderId, status: 'estornado' }, agora);
    if (!pagamento.ok) return { ok: false, erro: pagamento.error };
    const r = await write((s) => Expedicao.registrarEstornoNoPedido(s, orderId, motivo, usuario.name, agora));
    revalidatePath('/admin', 'layout');
    return r;
  } catch {
    return { ok: false, erro: 'Não foi possível registrar o estorno agora. Nada foi alterado; tente de novo.' };
  }
}

export async function reabrirSeparacaoAction(orderId: string, motivo: string, volumeId?: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.reabrirSeparacao(s, orderId, motivo, a, n, volumeId));
}

export async function marcarEnviadoAction(orderId: string, trackingCode: string, postado: boolean, volumeId?: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) =>
    Expedicao.marcarEnviado(s, orderId, { trackingCode, postado, volumeId }, a, n),
  );
}

export async function marcarEntregueAction(orderId: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/pedidos', (s, a, n) => Expedicao.marcarEntregue(s, orderId, a, n));
}

/** Divide o pedido em volumes: grupos[i] são os SKUs do volume i+1. */
export async function definirVolumesAction(orderId: string, grupos: string[][]): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.definirVolumes(s, orderId, grupos, a, n));
}

export async function salvarConferenciaAction(orderId: string, skus: string[], volumeId?: string): Promise<Resultado> {
  return executar(GESTAO_E_EXPEDICAO, '/admin/expedicao', (s, a, n) => Expedicao.salvarConferencia(s, orderId, skus, a, n, volumeId));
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

export async function salvarProdutoAction(input: Catalogo.ProdutoInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/produtos', (s, a, n) => Catalogo.salvarProduto(s, input, a, n));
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

export async function salvarLookAction(input: Catalogo.LookInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/vitrine', (s, a, n) => Catalogo.salvarLook(s, input, a, n));
}

export async function restaurarVersaoLookAction(id: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/vitrine', (s, a, n) => Catalogo.restaurarVersaoLook(s, id, a, n));
}

export async function salvarCupomAction(input: Catalogo.CupomInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/promocoes', (s, a, n) => Catalogo.salvarCupom(s, input, a, n));
}

export async function salvarConfigAction(input: Catalogo.ConfigInput): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/configuracoes', (s, a, n) => Catalogo.salvarConfig(s, input, a, n));
}

// ---------------------------------------------------------------- Atendimento, financeiro

export async function responderMensagemAction(id: string, texto: string): Promise<Resultado> {
  return executar(SO_GESTAO, '/admin/atendimento', (s, a, n) => Atendimento.responderMensagem(s, id, texto, a, n));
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
export async function autorizarVerbaAction(dados: { campanha: string; contaConfirmada: boolean; valor: string; limite: string }): Promise<Resultado> {
  return decidirVerba(async (ator) => {
    if (!dados.contaConfirmada) return { ok: false, error: 'Confirme a conta de anúncios antes de autorizar.', field: 'conta' };
    const valor = parseBRLToCents(String(dados.valor));
    const limite = parseBRLToCents(String(dados.limite));
    if (valor === null) return { ok: false, error: 'Informe o valor por dia em reais.', field: 'valor' };
    if (limite === null) return { ok: false, error: 'Informe o limite por dia em reais.', field: 'limite' };
    return Campanhas.authorizeCampaignBudget(String(dados.campanha), { by: ator.name, dailyBudgetCents: valor, limitCents: limite, accountConfirmed: true }, ator);
  }, 'Verba autorizada. O estúdio já vê a decisão, e nada foi gasto.');
}

export async function recusarVerbaAction(campanha: string, motivo: string): Promise<Resultado> {
  return decidirVerba((ator) => Campanhas.refuseCampaignBudget(String(campanha), String(motivo), ator), 'Verba recusada. A campanha voltou para rascunho, com o motivo para o estúdio.');
}
