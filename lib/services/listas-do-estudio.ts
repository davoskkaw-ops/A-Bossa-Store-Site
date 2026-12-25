// Listas do estúdio: o que cada filtro procura, a ordem e o tamanho da página. Funções puras; a tela lê o endereço e mostra a fatia.
import type { CampaignStatus, ContentChannel, ContentJobStatus } from '@/lib/data/types';
import { contemPalavras } from '@/lib/domain/busca';
import { CAMPAIGN_STATUS_LABEL } from '@/lib/domain/content';
import { enderecoDeVolta, filtrarLista, textoDoFiltro, type ListaFiltrada, type Parametro } from '@/lib/domain/listas';
import { dentroDosDias } from './admin-catalog';
import { CHANNEL_NAME, type CampaignRow } from './campaigns';
import { JOB_STATUS_LABEL, type ContentFormat, type JobRow, type LibraryRow } from './content';

/** Linha com foto e ação, alta no celular. */
export const PECAS_POR_PAGINA = 10;
/** Fecha as fileiras da galeria em duas, três ou quatro colunas. */
const VERSOES_POR_PAGINA = 12;

interface Filtro {
  q?: string;
  canal?: ContentChannel | '';
  pagina?: number;
}

const daPeca = (j: { productName: string; channels: ContentChannel[] }, f: Omit<Filtro, 'pagina'>): boolean => (!f.canal || j.channels.includes(f.canal)) && contemPalavras(j.productName, f.q ?? '');

/** O que espera uma decisão de quem revisa. */
export const EM_APROVACAO = ['pronto_para_revisao', 'rejeitado', 'falhou'] as const satisfies readonly ContentJobStatus[];
export type SituacaoEmAprovacao = (typeof EM_APROVACAO)[number];

export function filtrarAprovacoes(jobs: readonly JobRow[], f: Filtro & { situacao?: SituacaoEmAprovacao | ''; formato?: ContentFormat | '' }): ListaFiltrada<JobRow> {
  const emAprovacao = jobs.filter((j) => EM_APROVACAO.some((s) => s === j.status));
  return filtrarLista(emAprovacao, (j) => (!f.situacao || j.status === f.situacao) && (!f.formato || j.format === f.formato) && daPeca(j, f), f.pagina, PECAS_POR_PAGINA);
}

/** Os textos do selo de cada versão: a aprovada tem o seu, e as outras levam a situação da peça. */
export const SITUACAO_DA_VERSAO = { versao_aprovada: 'Versão aprovada', ...JOB_STATUS_LABEL } as const;
export type SituacaoDaVersao = keyof typeof SITUACAO_DA_VERSAO;
const situacaoDaVersao = (r: LibraryRow): SituacaoDaVersao => (r.aprovada ? 'versao_aprovada' : r.jobStatus);

export function filtrarBiblioteca(linhas: readonly LibraryRow[], f: Filtro & { situacao?: SituacaoDaVersao | ''; dias?: number; agora: Date }): ListaFiltrada<LibraryRow> {
  return filtrarLista(linhas, (r) => (!f.situacao || situacaoDaVersao(r) === f.situacao) && dentroDosDias(r.createdAt, f.dias, f.agora) && daPeca(r, f), f.pagina, VERSOES_POR_PAGINA);
}

export const CANAIS_DE_ANUNCIO = Object.keys(CHANNEL_NAME) as CampaignRow['channel'][];
export const SITUACOES_DE_CAMPANHA = Object.keys(CAMPAIGN_STATUS_LABEL) as CampaignStatus[];

export function filtrarCampanhas(linhas: readonly CampaignRow[], f: { q?: string; canal?: CampaignRow['channel'] | ''; situacao?: CampaignStatus | ''; pagina?: number }): ListaFiltrada<CampaignRow> {
  return filtrarLista(linhas, (c) => (!f.canal || c.channel === f.canal) && (!f.situacao || c.status === f.situacao) && contemPalavras(`${c.name} ${c.productName ?? ''}`, f.q ?? ''), f.pagina, PECAS_POR_PAGINA);
}

type ListaDaAgenda = 'agendadas' | 'pausadas' | 'aprovadas';

/** As três listas do calendário: um filtro só, e cada uma com a sua página. */
export function filtrarAgenda(jobs: readonly JobRow[], f: Omit<Filtro, 'pagina'> & { pagina: Partial<Record<ListaDaAgenda, number>> }): Record<ListaDaAgenda, ListaFiltrada<JobRow>> {
  const comHorario = (status: ContentJobStatus) => jobs.filter((j) => j.status === status && j.scheduledAt).sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''));
  const lista = (linhas: JobRow[], pagina?: number) => filtrarLista(linhas, (j) => daPeca(j, f), pagina, PECAS_POR_PAGINA);
  return {
    agendadas: lista(comHorario('agendado'), f.pagina.agendadas),
    pausadas: lista(comHorario('pausado'), f.pagina.pausadas),
    aprovadas: lista(jobs.filter((j) => j.status === 'aprovado'), f.pagina.aprovadas),
  };
}

const LISTAS_DO_ESTUDIO = { aprovacoes: 'Aprovações', biblioteca: 'Biblioteca', calendario: 'Calendário', campanhas: 'Campanhas', relatorios: 'Relatórios' } as const;
export type ListaDoEstudio = keyof typeof LISTAS_DO_ESTUDIO;

/** Para onde a ficha volta: a lista de onde foi aberta, com o filtro e a página. Nome desconhecido vale a lista da própria ficha. */
export function listaDeOrigem(de: Parametro, volta: Parametro, daFicha: ListaDoEstudio): { nome: string; href: string } {
  const lida = textoDoFiltro(de);
  const lista = Object.hasOwn(LISTAS_DO_ESTUDIO, lida) ? (lida as ListaDoEstudio) : daFicha;
  return { nome: LISTAS_DO_ESTUDIO[lista], href: enderecoDeVolta(`/estudio/${lista}`, volta) };
}
