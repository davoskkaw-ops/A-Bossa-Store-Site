// Estúdio de conteúdo: tarefas, versões e campanhas. Nada é publicado nem gasta verba sem aprovação.
import type { Campaign, CampaignStatus, ContentChannel, ContentJob, ContentJobStatus } from '@/lib/data/types';

export const JOB_TRANSITIONS: Record<ContentJobStatus, ContentJobStatus[]> = {
  na_fila: ['gerando'],
  gerando: ['pronto_para_revisao', 'falhou'],
  pronto_para_revisao: ['aprovado', 'rejeitado', 'gerando'],
  rejeitado: ['gerando'],
  falhou: ['gerando'],
  aprovado: ['agendado'],
  agendado: ['publicado', 'aprovado'],
  publicado: [],
};

export function canTransitionJob(from: ContentJobStatus, to: ContentJobStatus): boolean {
  return JOB_TRANSITIONS[from].includes(to);
}

/** Refazer: somente uma vez por tarefa. Depois disso, a tarefa precisa ser rejeitada e recriada. */
export function canRegenerate(job: Pick<ContentJob, 'status' | 'regenerationsUsed'>): { ok: boolean; reason?: string } {
  if (job.status !== 'pronto_para_revisao' && job.status !== 'rejeitado' && job.status !== 'falhou') {
    return { ok: false, reason: 'Só é possível refazer uma versão que já foi gerada.' };
  }
  if (job.regenerationsUsed >= 1) return { ok: false, reason: 'Esta tarefa já foi refeita uma vez.' };
  return { ok: true };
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

/** Campanhas: aprovação criativa e autorização de verba são coisas diferentes. */
export function canRequestCampaignApproval(c: Pick<Campaign, 'status' | 'dailyBudgetCents'>): { ok: boolean; reason?: string } {
  if (c.status !== 'rascunho' && c.status !== 'pausada') return { ok: false, reason: 'A campanha não está em rascunho.' };
  if (c.dailyBudgetCents <= 0) return { ok: false, reason: 'Defina o orçamento diário antes de pedir aprovação.' };
  return { ok: true };
}

export interface BudgetAuthorization {
  by: string;
  dailyBudgetCents: number;
  limitCents: number;
}

/**
 * Autorizar verba: responsável identificado, valor igual ao orçamento pedido e limite não menor
 * que o orçamento diário. Alterar a verba depois exige nova autorização.
 */
export function authorizeBudget(
  c: Pick<Campaign, 'status' | 'dailyBudgetCents'>,
  auth: BudgetAuthorization,
): { ok: boolean; reason?: string } {
  if (c.status !== 'aguardando_aprovacao') return { ok: false, reason: 'A campanha precisa estar aguardando aprovação.' };
  if (!auth.by.trim()) return { ok: false, reason: 'Informe quem autorizou a verba.' };
  if (auth.dailyBudgetCents !== c.dailyBudgetCents) return { ok: false, reason: 'O valor autorizado difere do orçamento pedido.' };
  if (auth.limitCents < auth.dailyBudgetCents) return { ok: false, reason: 'O limite precisa ser maior ou igual ao orçamento diário.' };
  return { ok: true };
}

/** Ativar campanha só com verba autorizada e integração ligada. Sem integração, fica bloqueada. */
export function canActivateCampaign(
  c: Pick<Campaign, 'status' | 'budgetAuthorization' | 'dailyBudgetCents'>,
  gate: { adsEnabled: boolean; connected: boolean },
): { ok: boolean; reason?: string } {
  if (c.status !== 'aprovada') return { ok: false, reason: 'A campanha precisa estar aprovada.' };
  if (!c.budgetAuthorization || c.budgetAuthorization.dailyBudgetCents !== c.dailyBudgetCents) {
    return { ok: false, reason: 'Falta a autorização de verba.' };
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
