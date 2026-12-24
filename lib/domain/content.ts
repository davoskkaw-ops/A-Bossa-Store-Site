// Estúdio de conteúdo: tarefas, versões e campanhas. Nada é publicado nem gasta verba sem aprovação.
import type { Campaign, CampaignStatus, ContentChannel, ContentJob, ContentJobStatus } from '@/lib/data/types';

/** Limite de caracteres da legenda (o mesmo do Instagram; guia, página 19). */
export const LIMITE_LEGENDA = 2200;

export const JOB_TRANSITIONS: Record<ContentJobStatus, ContentJobStatus[]> = {
  na_fila: ['gerando'],
  gerando: ['pronto_para_revisao', 'falhou'],
  pronto_para_revisao: ['aprovado', 'rejeitado', 'gerando'],
  rejeitado: ['gerando'],
  falhou: ['gerando'],
  aprovado: ['agendado'],
  agendado: ['publicado', 'aprovado', 'pausado'],
  /** Pausar não publica. Retomar volta a agendado; cancelar leva a aprovado. */
  pausado: ['agendado', 'aprovado'],
  publicado: [],
};

/** Progresso exibido na fila de produção (0 a 100). Geração simulada não tem percentual real. */
export function progressoDaTarefa(status: ContentJobStatus): number {
  switch (status) {
    case 'na_fila':
      return 0;
    case 'gerando':
    case 'falhou':
      return 50;
    default:
      return 100;
  }
}

/** Origem da tarefa. Coleção só entra quando o catálogo tiver modelo de coleção. */
export const ORIGENS = ['produto', 'colecao', 'campanha'] as const;
export type Origem = (typeof ORIGENS)[number];
export const ORIGEM_LABEL: Record<Origem, string> = { produto: 'Produto', colecao: 'Coleção', campanha: 'Campanha' };

export function isOrigem(value: string): value is Origem {
  return (ORIGENS as readonly string[]).includes(value);
}

/** Pronto para revisão é o único estado em que a peça pode ser editada. */
export function canEditVersion(status: ContentJobStatus): { ok: boolean; reason?: string } {
  if (status !== 'pronto_para_revisao') return { ok: false, reason: 'Só peças prontas para revisão podem ser editadas.' };
  return { ok: true };
}

/** Página de destino: https com host, ou caminho interno que começa com uma barra (sem //). */
export function isPaginaDestinoValida(url: string): boolean {
  const v = url.trim();
  if (v.length === 0 || v.length > 300 || /\s/.test(v)) return false;
  if (v.startsWith('/')) return !v.startsWith('//');
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && u.hostname.length > 0;
  } catch {
    return false;
  }
}

/** Cenas separadas por quebra de linha ou ponto e vírgula. Itens vazios são descartados. */
export function parseCenas(text: string): string[] {
  return text
    .split(/[\n;]/)
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
}

export interface EdicaoVersao {
  legenda: string;
  texto: string;
  capa: string;
  duracaoSeg: number | null;
  ordemCenas: string[];
  formato: 'post' | 'video_vertical' | 'anuncio';
}

export interface ErroEdicao {
  field: 'legenda' | 'texto' | 'capa' | 'duracao' | 'cenas';
  message: string;
}

/** Valida a edição antes de gravar. Vídeo exige duração de 3 a 180 segundos e pelo menos uma cena. */
export function validarEdicaoVersao(e: EdicaoVersao): ErroEdicao | null {
  const legenda = e.legenda.trim();
  if (legenda.length < 3) return { field: 'legenda', message: 'A legenda precisa ter pelo menos 3 caracteres.' };
  if (legenda.length > LIMITE_LEGENDA) return { field: 'legenda', message: 'A legenda tem no máximo 2.200 caracteres.' };
  if (e.texto.trim().length > 500) return { field: 'texto', message: 'O texto da peça tem no máximo 500 caracteres.' };
  if (e.capa.trim().length > 80) return { field: 'capa', message: 'A capa tem no máximo 80 caracteres.' };
  if (e.formato === 'video_vertical') {
    if (e.duracaoSeg === null || !Number.isInteger(e.duracaoSeg) || e.duracaoSeg < 3 || e.duracaoSeg > 180) {
      return { field: 'duracao', message: 'Informe a duração do vídeo em segundos, de 3 a 180.' };
    }
    if (e.ordemCenas.length === 0) return { field: 'cenas', message: 'Liste pelo menos uma cena, uma por linha.' };
    if (e.ordemCenas.length > 12) return { field: 'cenas', message: 'O vídeo tem no máximo 12 cenas.' };
    if (e.ordemCenas.some((c) => c.length > 80)) return { field: 'cenas', message: 'Cada cena tem no máximo 80 caracteres.' };
  } else if (e.duracaoSeg !== null) {
    return { field: 'duracao', message: 'Duração só se aplica a vídeo vertical.' };
  }
  return null;
}

/** Menor lado, em pixels, aceito para foto do estúdio. Abaixo disso, o aviso pede outra imagem. */
export const MIN_LADO_FOTO_PX = 800;

export function canTransitionJob(from: ContentJobStatus, to: ContentJobStatus): boolean {
  return JOB_TRANSITIONS[from].includes(to);
}

/** Refazer: quantas vezes for preciso, enquanto a peça não foi aprovada. Cada vez gera a próxima versão. */
export function canRegenerate(job: Pick<ContentJob, 'status'>): { ok: boolean; reason?: string } {
  if (job.status !== 'pronto_para_revisao' && job.status !== 'rejeitado' && job.status !== 'falhou') {
    return { ok: false, reason: 'Só é possível refazer uma versão que já foi gerada.' };
  }
  return { ok: true };
}

/** A peça mais recente de um cartão da criação automática: a do formato que o cartão anuncia, em um dos canais dele. */
export function pecaDoCartao(jobs: ContentJob[], cartao: { canais: ContentChannel[]; formato: ContentJob['format'] }): ContentJob | undefined {
  return jobs.find((j) => j.versions.length > 0 && j.format === cartao.formato && j.channels.some((c) => cartao.canais.includes(c)));
}

export interface PublishGate {
  publishEnabled: boolean;
  connected: boolean;
}

/** Publicação exige aprovação, canal conectado e a chave PUBLISH_ENABLED ligada pelo responsável. */
export function canPublish(job: Pick<ContentJob, 'status' | 'channels'>, gate: PublishGate): { ok: boolean; reason?: string } {
  if (job.status !== 'agendado') return { ok: false, reason: 'A peça precisa estar aprovada e agendada.' };
  if (!gate.publishEnabled) return { ok: false, reason: 'Publicação desligada. Aguardando autorização do responsável.' };
  if (!gate.connected) return { ok: false, reason: 'Canal não conectado. A peça fica pendente.' };
  return { ok: true };
}

export const CHANNEL_LABEL: Record<ContentChannel, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  google_ads: 'Google Ads',
  meta_ads: 'Meta Ads',
};

/** Só rascunho e campanha pausada mudam. O que o responsável está conferindo, ou já aprovou, não muda por baixo. */
export function canEditCampaign(status: CampaignStatus): { ok: boolean; reason?: string } {
  if (status === 'rascunho' || status === 'pausada') return { ok: true };
  if (status === 'ativa') return { ok: false, reason: 'Pause a campanha antes de editar.' };
  return { ok: false, reason: 'Só rascunhos e campanhas pausadas podem ser editados.' };
}

/** Campanhas: aprovação criativa e autorização de verba são coisas diferentes. */
export function canRequestCampaignApproval(c: Pick<Campaign, 'status' | 'dailyBudgetCents' | 'startAt' | 'endAt'>): { ok: boolean; reason?: string } {
  if (c.status !== 'rascunho' && c.status !== 'pausada') return { ok: false, reason: 'A campanha não está em rascunho.' };
  if (c.dailyBudgetCents <= 0) return { ok: false, reason: 'Defina o orçamento diário antes de pedir aprovação.' };
  if (diasDaCampanha(c) === undefined) return { ok: false, reason: 'Defina o início e o término antes de pedir aprovação. Sem eles, não há total máximo.' };
  return { ok: true };
}

/** Dias do período, contando o primeiro e o último. Sem as duas datas, a campanha não tem total. */
export function diasDaCampanha(c: Pick<Campaign, 'startAt' | 'endAt'>): number | undefined {
  if (!c.startAt || !c.endAt) return undefined;
  const dias = Math.round((Date.parse(c.endAt) - Date.parse(c.startAt)) / 86_400_000) + 1;
  return dias > 0 ? dias : undefined;
}

/** A verba autorizada cobre o período de agora? O máximo que a campanha pode gastar é o limite por dia vezes os dias. */
export function autorizacaoCobreOPeriodo(c: Pick<Campaign, 'startAt' | 'endAt' | 'budgetAuthorization'>): boolean {
  const dias = diasDaCampanha(c);
  const auth = c.budgetAuthorization;
  return dias !== undefined && auth?.totalCents !== undefined && auth.limitCents * dias <= auth.totalCents;
}

export interface BudgetAuthorization {
  by: string;
  dailyBudgetCents: number;
  limitCents: number;
  /** Total do pedido que o responsável viu na tela. Quando vem, precisa ser o total de agora. */
  totalPedidoCents?: number;
}

/**
 * Autorizar verba: responsável identificado, valor igual ao orçamento pedido e limite não menor
 * que o orçamento diário. Alterar a verba depois exige nova autorização.
 */
export function authorizeBudget(
  c: Pick<Campaign, 'status' | 'dailyBudgetCents' | 'startAt' | 'endAt'>,
  auth: BudgetAuthorization,
): { ok: boolean; reason?: string } {
  if (c.status !== 'aguardando_aprovacao') return { ok: false, reason: 'A campanha precisa estar aguardando aprovação.' };
  if (!auth.by.trim()) return { ok: false, reason: 'Informe quem autorizou a verba.' };
  if (auth.dailyBudgetCents !== c.dailyBudgetCents) return { ok: false, reason: 'O valor autorizado difere do orçamento pedido.' };
  if (auth.limitCents < auth.dailyBudgetCents) return { ok: false, reason: 'O limite precisa ser maior ou igual ao orçamento diário.' };
  const dias = diasDaCampanha(c);
  if (dias === undefined) return { ok: false, reason: 'A campanha está sem início ou sem término, e por isso sem total máximo. O estúdio precisa definir o período.' };
  if (auth.totalPedidoCents !== undefined && auth.totalPedidoCents !== c.dailyBudgetCents * dias) {
    return { ok: false, reason: 'O período ou o valor do pedido mudou. Confira o novo total antes de autorizar.' };
  }
  return { ok: true };
}

/** Ativar campanha só com verba autorizada e integração ligada. Sem integração, fica bloqueada. */
export function canActivateCampaign(
  c: Pick<Campaign, 'status' | 'budgetAuthorization' | 'dailyBudgetCents' | 'startAt' | 'endAt'>,
  gate: { adsEnabled: boolean; connected: boolean },
): { ok: boolean; reason?: string } {
  if (c.status !== 'aprovada') return { ok: false, reason: 'A campanha precisa estar aprovada.' };
  if (!c.budgetAuthorization || c.budgetAuthorization.dailyBudgetCents !== c.dailyBudgetCents) {
    return { ok: false, reason: 'Falta a autorização de verba.' };
  }
  if (!autorizacaoCobreOPeriodo(c)) {
    return { ok: false, reason: 'O total máximo do período passa do que o responsável autorizou. Peça nova autorização da verba.' };
  }
  if (!gate.adsEnabled || !gate.connected) {
    return { ok: false, reason: 'Integração de anúncios não conectada. A campanha fica bloqueada até a conexão.' };
  }
  return { ok: true };
}

export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  rascunho: 'Rascunho',
  aguardando_aprovacao: 'Aguardando aprovação',
  aprovada: 'Aprovada',
  ativa: 'Ativa',
  pausada: 'Pausada',
  bloqueada: 'Bloqueada',
};
