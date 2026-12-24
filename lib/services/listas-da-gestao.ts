// Listas do painel: o que cada filtro procura, a ordem e o tamanho da página. Funções puras; a tela lê o endereço e mostra a fatia.
import type { FinanceEntry } from '@/lib/data/types';
import { contemPalavras } from '@/lib/domain/busca';
import { DIVERGENCIA_LABEL, type Divergencia, type TipoDivergencia } from '@/lib/domain/finance';
import { filtrarLista, type ListaFiltrada } from '@/lib/domain/listas';
import { dentroDosDias, type LinhaFinanceiro } from './admin-catalog';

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
  const q = (f.q ?? '').replace(/^#/, '');
  return filtrarLista(divergencias, (d) => (!f.motivo || d.tipo === f.motivo) && contemPalavras(`${d.number} ${d.texto}`, q), f.pagina, EM_TABELA);
}
