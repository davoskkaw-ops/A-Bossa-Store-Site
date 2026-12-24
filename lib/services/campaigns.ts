// Campanhas (Google Ads e Meta Ads): rascunho, aprovação criativa e autorização de verba.
// Um editor cria e pede aprovação, mas só quem tem o papel "gestao" autoriza verba.
// Nenhuma chamada real de API de anúncios: ativação passa pelos adaptadores, que recusam nesta versão.
import { newId, read, write } from '@/lib/data/repository';
import type { AuditEntry, Campaign, CampaignStatus, Role } from '@/lib/data/types';
import { authorizeBudget, canActivateCampaign, canRequestCampaignApproval, CAMPAIGN_STATUS_LABEL, isPaginaDestinoValida } from '@/lib/domain/content';
import { activateGoogleAdsCampaign, isGoogleAdsConnected } from '@/lib/integrations/google-ads';
import { activateMetaAdsCampaign, isMetaAdsConnected } from '@/lib/integrations/meta-ads';
import { formatBRL } from '@/lib/domain/money';
import { adsGate } from '@/lib/integrations/status';
import type { Result } from './content';

export const CHANNEL_NAME: Record<Campaign['channel'], string> = {
  google_ads: 'Google Ads',
  meta_ads: 'Meta Ads',
};

export const MAX_DAILY_BUDGET_CENTS = 100_000_00; // teto de sanidade: R$ 100 mil por dia

export function canAuthorizeBudget(roles: Role[]): boolean {
  return roles.includes('gestao');
}

export interface CampaignInput {
  name: string;
  channel: string;
  productId?: string;
  objective: string;
  audience: string;
  startAt?: string;
  endAt?: string;
  dailyBudgetCents: number;
  /** Preparação do anúncio. Opcional, mas validado quando preenchido. */
  criativos?: string;
  textos?: string;
  paginaDestino?: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface FieldError {
  field: string;
  message: string;
}

function validateText(value: string, field: string, label: string, min: number, max: number): FieldError | null {
  const v = value.trim();
  if (v.length < min) return { field, message: `${label} precisa ter pelo menos ${min} caracteres.` };
  if (v.length > max) return { field, message: `${label} tem no máximo ${max} caracteres.` };
  return null;
}

export function validateCampaignInput(input: CampaignInput): FieldError | null {
  const name = validateText(input.name, 'nome', 'Nome da campanha', 3, 120);
  if (name) return name;
  if (input.channel !== 'google_ads' && input.channel !== 'meta_ads') return { field: 'canal', message: 'Escolha o canal: Google Ads ou Meta Ads.' };
  const objective = validateText(input.objective, 'objetivo', 'Objetivo', 3, 200);
  if (objective) return objective;
  const audience = validateText(input.audience, 'publico', 'Público', 3, 300);
  if (audience) return audience;
  if (input.criativos !== undefined && input.criativos.trim().length > 500) {
    return { field: 'criativos', message: 'Criativos: no máximo 500 caracteres.' };
  }
  if (input.textos !== undefined && input.textos.trim().length > 500) {
    return { field: 'textos', message: 'Textos do anúncio: no máximo 500 caracteres.' };
  }
  if (input.paginaDestino && !isPaginaDestinoValida(input.paginaDestino)) {
    return { field: 'paginaDestino', message: 'Página de destino inválida. Use um endereço https:// ou um caminho interno, como /produto/nome.' };
  }
  if (input.startAt && !DATE_RE.test(input.startAt)) return { field: 'inicio', message: 'Data de início inválida.' };
  if (input.endAt && !DATE_RE.test(input.endAt)) return { field: 'termino', message: 'Data de término inválida.' };
  if (input.startAt && input.endAt && input.endAt < input.startAt) return { field: 'termino', message: 'A data de término é anterior ao início.' };
  if (!Number.isSafeInteger(input.dailyBudgetCents) || input.dailyBudgetCents <= 0) {
    return { field: 'orcamento', message: 'Informe um orçamento diário maior que zero.' };
  }
  if (input.dailyBudgetCents > MAX_DAILY_BUDGET_CENTS) return { field: 'orcamento', message: 'O orçamento diário passa do limite de sanidade da prévia.' };
  return null;
}

function audit(s: { audit: AuditEntry[] }, actor: string, text: string, at: string): void {
  s.audit.push({ at, actor, area: 'campanhas', text });
}

export async function createCampaign(input: CampaignInput, actor: string, now: Date = new Date()): Promise<Result<{ campaignId: string }>> {
  const error = validateCampaignInput(input);
  if (error) return { ok: false, error: error.message, field: error.field };
  return write((s) => {
    if (input.productId) {
      const product = s.products.find((p) => p.id === input.productId);
      if (!product || product.status !== 'publicado') return { ok: false, error: 'Escolha um produto publicado ou deixe em branco.' };
    }
    const at = now.toISOString();
    const campaign: Campaign = {
      id: newId('camp'),
      name: input.name.trim(),
      channel: input.channel as Campaign['channel'],
      productId: input.productId || undefined,
      objective: input.objective.trim(),
      audience: input.audience.trim(),
      startAt: input.startAt || undefined,
      endAt: input.endAt || undefined,
      dailyBudgetCents: input.dailyBudgetCents,
      criativos: input.criativos?.trim() || undefined,
      textos: input.textos?.trim() || undefined,
      paginaDestino: input.paginaDestino?.trim() || undefined,
      status: 'rascunho',
      createdAt: at,
      updatedAt: at,
    };
    s.campaigns.push(campaign);
    audit(s, actor, `Campanha ${campaign.id} criada como rascunho por ${actor}.`, at);
    return { ok: true, campaignId: campaign.id };
  });
}

export async function requestCampaignApproval(campaignId: string, actor: string, now: Date = new Date()): Promise<Result> {
  return write((s) => {
    const c = s.campaigns.find((x) => x.id === campaignId);
    if (!c) return { ok: false, error: 'Campanha não encontrada.' };
    const gate = canRequestCampaignApproval(c);
    if (!gate.ok) return { ok: false, error: gate.reason ?? 'Não é possível pedir aprovação agora.' };
    const at = now.toISOString();
    c.status = 'aguardando_aprovacao';
    c.updatedAt = at;
    audit(s, actor, `Campanha ${c.id}: pedido de aprovação enviado por ${actor}.`, at);
    return { ok: true };
  });
}

export interface BudgetInput {
  by: string;
  dailyBudgetCents: number;
  limitCents: number;
}

/** Autorizar verba. Só com o papel "gestao": editor não autoriza gasto. */
export async function authorizeCampaignBudget(
  campaignId: string,
  input: BudgetInput,
  actor: { name: string; roles: Role[] },
  now: Date = new Date(),
): Promise<Result> {
  if (!canAuthorizeBudget(actor.roles)) {
    return { ok: false, error: 'Somente o responsável pela verba pode autorizar. Editores criam e exportam, mas não autorizam gasto.' };
  }
  return write((s) => {
    const c = s.campaigns.find((x) => x.id === campaignId);
    if (!c) return { ok: false, error: 'Campanha não encontrada.' };
    const gate = authorizeBudget(c, { by: input.by, dailyBudgetCents: input.dailyBudgetCents, limitCents: input.limitCents });
    if (!gate.ok) return { ok: false, error: gate.reason ?? 'Autorização recusada.' };
    const at = now.toISOString();
    c.budgetAuthorization = { by: input.by.trim(), dailyBudgetCents: input.dailyBudgetCents, limitCents: input.limitCents, at };
    c.status = 'aprovada';
    c.updatedAt = at;
    audit(s, actor.name, `Campanha ${c.id}: verba autorizada por ${input.by.trim()} (limite registrado).`, at);
    return { ok: true };
  });
}

/** Alterar a verba exige nova autorização. Campanha ativa precisa ser pausada antes. */
export async function changeCampaignBudget(campaignId: string, dailyBudgetCents: number, actor: string, now: Date = new Date()): Promise<Result> {
  if (!Number.isSafeInteger(dailyBudgetCents) || dailyBudgetCents <= 0) return { ok: false, error: 'Informe um orçamento diário maior que zero.' };
  if (dailyBudgetCents > MAX_DAILY_BUDGET_CENTS) return { ok: false, error: 'O orçamento diário passa do limite de sanidade da prévia.' };
  return write((s) => {
    const c = s.campaigns.find((x) => x.id === campaignId);
    if (!c) return { ok: false, error: 'Campanha não encontrada.' };
    if (c.status === 'ativa') return { ok: false, error: 'Pause a campanha antes de alterar a verba.' };
    const at = now.toISOString();
    const before = c.dailyBudgetCents;
    c.dailyBudgetCents = dailyBudgetCents;
    c.budgetAuthorization = undefined;
    if (c.status === 'aprovada') c.status = 'aguardando_aprovacao';
    c.updatedAt = at;
    audit(s, actor, `Campanha ${c.id}: verba diária alterada de ${formatBRL(before)} para ${formatBRL(dailyBudgetCents)}. Nova autorização necessária.`, at);
    return { ok: true };
  });
}

function adapterActivate(channel: Campaign['channel'], campaignId: string): Promise<never> {
  return channel === 'google_ads' ? activateGoogleAdsCampaign(campaignId) : activateMetaAdsCampaign(campaignId);
}

/**
 * Ativar: canActivateCampaign bloqueia sem verba autorizada e sem integração ligada.
 * A tentativa bloqueada fica registrada; a campanha não muda de status.
 */
export async function activateCampaign(campaignId: string, actor: string, now: Date = new Date(), env: NodeJS.ProcessEnv = process.env): Promise<Result> {
  const check = await write((s) => {
    const c = s.campaigns.find((x) => x.id === campaignId);
    if (!c) return { ok: false as const, error: 'Campanha não encontrada.', channel: undefined as Campaign['channel'] | undefined };
    const gate = canActivateCampaign(c, adsGate(c.channel, env));
    if (!gate.ok) {
      audit(s, actor, `Campanha ${c.id}: ativação bloqueada. ${gate.reason ?? ''}`, now.toISOString());
      return { ok: false as const, error: gate.reason ?? 'Ativação bloqueada.', channel: c.channel };
    }
    return { ok: true as const, error: '', channel: c.channel };
  });
  if (!check.ok) return { ok: false, error: check.error };
  try {
    await adapterActivate(check.channel, campaignId);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Integração desligada';
    await write((s) => audit(s, actor, `Campanha ${campaignId}: ativação recusada pela integração. ${message}`, now.toISOString()));
    return { ok: false, error: message };
  }
  await write((s) => {
    const c = s.campaigns.find((x) => x.id === campaignId);
    if (c) {
      c.status = 'ativa';
      c.updatedAt = now.toISOString();
      audit(s, actor, `Campanha ${c.id} ativada por ${actor}.`, now.toISOString());
    }
  });
  return { ok: true };
}

export async function pauseCampaign(campaignId: string, actor: string, now: Date = new Date()): Promise<Result> {
  return write((s) => {
    const c = s.campaigns.find((x) => x.id === campaignId);
    if (!c) return { ok: false, error: 'Campanha não encontrada.' };
    if (c.status !== 'ativa') return { ok: false, error: 'Só campanhas ativas podem ser pausadas.' };
    const at = now.toISOString();
    c.status = 'pausada';
    c.updatedAt = at;
    audit(s, actor, `Campanha ${c.id} pausada por ${actor}.`, at);
    return { ok: true };
  });
}

export interface CampaignReport {
  measured: false;
  metrics: null;
  message: string;
  source: string;
  period: string;
}

/** Relatório honesto: sem integração de medição, não há números. Mostra fonte e período. */
export function campaignReport(c: Pick<Campaign, 'channel' | 'startAt' | 'endAt'>, env: NodeJS.ProcessEnv): CampaignReport {
  const connected = c.channel === 'google_ads' ? isGoogleAdsConnected(env) : isMetaAdsConnected(env);
  return {
    measured: false,
    metrics: null,
    message: 'Sem medição disponível',
    source: `${CHANNEL_NAME[c.channel]} (${connected ? 'conta conectada' : 'integração não conectada'})`,
    period: c.startAt && c.endAt ? `${c.startAt} a ${c.endAt}` : 'Período não definido',
  };
}

/** Histórico da campanha: edições, aprovações, autorizações e pausas. */
export function campaignHistory(audits: AuditEntry[], campaignId: string): AuditEntry[] {
  return audits.filter((a) => a.area === 'campanhas' && a.text.includes(campaignId));
}

export interface CampaignRow {
  id: string;
  name: string;
  channel: Campaign['channel'];
  startAt?: string;
  endAt?: string;
  channelName: string;
  productName: string | null;
  status: CampaignStatus;
  statusLabel: string;
  dailyBudgetCents: number;
  authorized: boolean;
  updatedAt: string;
}

export async function listCampaigns(): Promise<CampaignRow[]> {
  return read((s) =>
    s.campaigns
      .map((c) => ({
        id: c.id,
        name: c.name,
        channel: c.channel,
        startAt: c.startAt,
        endAt: c.endAt,
        channelName: CHANNEL_NAME[c.channel],
        productName: c.productId ? (s.products.find((p) => p.id === c.productId)?.name ?? null) : null,
        status: c.status,
        statusLabel: CAMPAIGN_STATUS_LABEL[c.status],
        dailyBudgetCents: c.dailyBudgetCents,
        authorized: !!c.budgetAuthorization,
        updatedAt: c.updatedAt,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  );
}

export async function findCampaign(campaignId: string): Promise<{ campaign: Campaign; productName: string | null; audit: AuditEntry[] } | null> {
  return read((s) => {
    const campaign = s.campaigns.find((c) => c.id === campaignId);
    if (!campaign) return null;
    return {
      campaign,
      productName: campaign.productId ? (s.products.find((p) => p.id === campaign.productId)?.name ?? null) : null,
      audit: campaignHistory(s.audit, campaign.id),
    };
  });
}
