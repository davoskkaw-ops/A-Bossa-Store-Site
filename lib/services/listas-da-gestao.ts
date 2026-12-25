// Listas do painel: o que cada filtro procura, a ordem e o tamanho da página. Funções puras; a tela lê o endereço e mostra a fatia.
import type { AuditEntry, Exchange, FinanceEntry, SupportMessage } from '@/lib/data/types';
import { contemPalavras } from '@/lib/domain/busca';
import { DIVERGENCIA_LABEL, type Divergencia, type TipoDivergencia } from '@/lib/domain/finance';
import { filtrarLista, type ListaFiltrada } from '@/lib/domain/listas';
import { ORDEM_SEVERIDADE, type AchadoQualidade, type AreaQualidade, type SeveridadeQualidade } from '@/lib/domain/quality';
import { dentroDosDias, type LinhaFinanceiro, type PontoSerie } from './admin-catalog';
import type { VerbaDecidida, VerbaPedida } from './campaigns';

/** Linha que vira cartão alto no celular. */
const EM_CARTOES = 10;
/** Linha de tabela simples. */
const EM_TABELA = 20;

interface Filtro {
  q?: string;
  pagina?: number;
}
interface FiltroComPeriodo extends Filtro {
  /** Últimos N dias de calendário, contando hoje. */
  dias?: number;
  agora: Date;
}

/** Quem procura um pedido digita o número com ou sem #. */
const semCerquilha = (q = ''): string => q.replace(/^#/, '');

// ---------------------------------------------------------------- Financeiro

export const DADOS_DO_PRECO = { completo: 'Completo', sem_custo: 'Sem custo', sem_margem: 'Sem margem-alvo' } as const;
export type DadosDoPreco = keyof typeof DADOS_DO_PRECO;

export function filtrarPrecos<T extends LinhaFinanceiro>(linhas: readonly T[], f: Filtro & { dados?: DadosDoPreco | '' }): ListaFiltrada<T> {
  const situacao = (l: LinhaFinanceiro): DadosDoPreco => (l.completo ? 'completo' : l.custoCents === null ? 'sem_custo' : 'sem_margem');
  return filtrarLista(linhas, (l) => (!f.dados || situacao(l) === f.dados) && contemPalavras(l.nome, f.q ?? ''), f.pagina, EM_CARTOES);
}

export function filtrarLancamentos(lancamentos: readonly FinanceEntry[], f: FiltroComPeriodo & { tipo?: FinanceEntry['kind'] | '' }): ListaFiltrada<FinanceEntry> {
  const emOrdem = [...lancamentos].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return filtrarLista(emOrdem, (e) => (!f.tipo || e.kind === f.tipo) && dentroDosDias(e.date, f.dias, f.agora) && contemPalavras(e.label, f.q ?? ''), f.pagina, EM_TABELA);
}

/** Nome curto do motivo, para o filtro. Motivo sem nome curto usa o da própria lista. */
const MOTIVO_CURTO: Partial<Record<TipoDivergencia, string>> = {
  conciliacao_pendente: 'Pagamento a conferir',
  valor_recebido_diferente: 'Recebido com valor diferente',
  estorno_sem_referencia: 'Estorno sem identificador',
  valor_divergente: 'Total que não bate',
  cancelado_com_pagamento: 'Cancelado sem estorno',
  contestacao_aberta: 'Em contestação',
};
export const MOTIVOS_DE_DIVERGENCIA = Object.keys(DIVERGENCIA_LABEL) as TipoDivergencia[];
export const nomeDoMotivo = (tipo: TipoDivergencia): string => MOTIVO_CURTO[tipo] ?? DIVERGENCIA_LABEL[tipo];

export function filtrarDivergencias(divergencias: readonly Divergencia[], f: Filtro & { motivo?: TipoDivergencia | '' }): ListaFiltrada<Divergencia> {
  return filtrarLista(divergencias, (d) => (!f.motivo || d.tipo === f.motivo) && contemPalavras(`${d.number} ${d.texto}`, semCerquilha(f.q)), f.pagina, EM_TABELA);
}

// ---------------------------------------------------------------- Atendimento

/** Sem resposta primeiro, da mais antiga para a mais nova; depois as respondidas, da mais nova para a mais antiga. */
export function filtrarMensagens(
  mensagens: readonly SupportMessage[],
  numeroDoPedido: Record<string, number>,
  f: FiltroComPeriodo & { soAbertas: boolean; tema?: SupportMessage['tema'] | '' },
): ListaFiltrada<SupportMessage> {
  const abertas = mensagens.filter((m) => m.status === 'aberta').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const respondidas = f.soAbertas ? [] : mensagens.filter((m) => m.status !== 'aberta').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return filtrarLista(
    [...abertas, ...respondidas],
    (m) =>
      (!f.tema || m.tema === f.tema) &&
      dentroDosDias(m.createdAt, f.dias, f.agora) &&
      contemPalavras([m.customerName, m.protocolo, m.orderId && numeroDoPedido[m.orderId], m.body].filter(Boolean).join(' '), semCerquilha(f.q)),
    f.pagina,
    EM_CARTOES,
  );
}

export function filtrarProtocolos<T extends { t: Exchange; cliente?: string; numero?: number; item?: { name: string; optionsLabel: string } }>(
  linhas: readonly T[],
  f: FiltroComPeriodo & { tipo?: NonNullable<Exchange['kind']> | '' },
): ListaFiltrada<T> {
  return filtrarLista(
    linhas,
    ({ t, cliente, numero, item }) =>
      (!f.tipo || (t.kind ?? 'troca') === f.tipo) &&
      dentroDosDias(t.createdAt, f.dias, f.agora) &&
      contemPalavras([cliente, numero, t.protocolo, t.sku, item?.name, item?.optionsLabel, t.motivo].filter(Boolean).join(' '), semCerquilha(f.q)),
    f.pagina,
    EM_CARTOES,
  );
}

// ---------------------------------------------------------------- Promoções e Qualidade

export function filtrarCupons<T extends { code: string; percent?: number; active: boolean }>(
  cupons: readonly T[],
  f: Filtro & { tipo?: 'percentual' | 'valor' | ''; situacao?: 'ativo' | 'inativo' | '' },
): ListaFiltrada<T> {
  return filtrarLista(
    cupons,
    (c) => (!f.tipo || (c.percent !== undefined) === (f.tipo === 'percentual')) && (!f.situacao || c.active === (f.situacao === 'ativo')) && contemPalavras(c.code, f.q ?? ''),
    f.pagina,
    EM_TABELA,
  );
}

export function filtrarAchados(achados: readonly AchadoQualidade[], f: Filtro & { area?: AreaQualidade | ''; prioridade?: SeveridadeQualidade | '' }): ListaFiltrada<AchadoQualidade> {
  const emOrdem = [...achados].sort((a, b) => ORDEM_SEVERIDADE[a.severidade] - ORDEM_SEVERIDADE[b.severidade]);
  return filtrarLista(emOrdem, (a) => (!f.area || a.area === f.area) && (!f.prioridade || a.severidade === f.prioridade) && contemPalavras(`${a.item} ${a.detalhe}`, f.q ?? ''), f.pagina, EM_TABELA);
}

// ---------------------------------------------------------------- Relatórios

/** Os dias do gráfico em linhas, do mais novo para o mais antigo. Dia com movimento: teve pedido, venda ou devolução. */
export function filtrarDias(serie: readonly PontoSerie[], f: { comMovimento?: boolean; pagina?: number }): ListaFiltrada<PontoSerie> {
  return filtrarLista([...serie].reverse(), (p) => !f.comMovimento || p.pedidos > 0 || p.vendasCents !== 0, f.pagina, EM_TABELA);
}

// ---------------------------------------------------------------- Verbas de campanha

export function filtrarVerbasPedidas(verbas: readonly VerbaPedida[], f: Filtro & { conta?: string }): ListaFiltrada<VerbaPedida> {
  return filtrarLista(verbas, (v) => (!f.conta || v.conta === f.conta) && contemPalavras(`${v.nome} ${v.peca ?? ''}`, f.q ?? ''), f.pagina, EM_CARTOES);
}

export function filtrarVerbasDecididas(verbas: readonly VerbaDecidida[], f: FiltroComPeriodo & { conta?: string; decisao?: VerbaDecidida['decisao'] | '' }): ListaFiltrada<VerbaDecidida> {
  return filtrarLista(
    verbas,
    (v) =>
      (!f.conta || v.conta === f.conta) &&
      (!f.decisao || v.decisao === f.decisao) &&
      dentroDosDias(v.em, f.dias, f.agora) &&
      contemPalavras(`${v.nome} ${v.por} ${v.motivo ?? ''}`, f.q ?? ''),
    f.pagina,
    EM_TABELA,
  );
}

// ---------------------------------------------------------------- Histórico de alterações

export function filtrarHistorico(linhas: readonly AuditEntry[], f: FiltroComPeriodo & { area?: string }): ListaFiltrada<AuditEntry> {
  return filtrarLista(linhas, (e) => (!f.area || e.area === f.area) && dentroDosDias(e.at, f.dias, f.agora) && contemPalavras(`${e.actor} ${e.text}`, f.q ?? ''), f.pagina, EM_CARTOES);
}
