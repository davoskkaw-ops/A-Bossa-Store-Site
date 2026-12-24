// Campanhas (Google Ads e Meta Ads): rascunho, aprovação criativa e autorização de verba.
// Um editor cria e pede aprovação, mas só quem tem o papel "gestao" autoriza verba.
// Nenhuma chamada real de API de anúncios: ativação passa pelos adaptadores, que recusam nesta versão.
import { newId, read, write } from '@/lib/data/repository';
import type { AuditEntry, Campaign, CampaignStatus, Role, StoreState } from '@/lib/data/types';
import { authorizeBudget, autorizacaoCobreOPeriodo, canActivateCampaign, canEditCampaign, canRequestCampaignApproval, CAMPAIGN_STATUS_LABEL, diasDaCampanha, isPaginaDestinoValida } from '@/lib/domain/content';
import { activateGoogleAdsCampaign, isGoogleAdsConnected } from '@/lib/integrations/google-ads';
import { activateMetaAdsCampaign, isMetaAdsConnected } from '@/lib/integrations/meta-ads';
import { formatBRL } from '@/lib/domain/money';
import { adsGate, isChannelConnected } from '@/lib/integrations/status';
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

/** Data do calendário: 31 de fevereiro não passa. */
function dataValida(dia: string): boolean {
  const d = new Date(dia);
  return DATE_RE.test(dia) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(dia);
}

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

export function validateCampaignInput(input: CampaignInput, opcoes: { semOrcamento?: boolean } = {}): FieldError | null {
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
  if (input.startAt && !dataValida(input.startAt)) return { field: 'inicio', message: 'Data de início inválida.' };
  if (input.endAt && !dataValida(input.endAt)) return { field: 'termino', message: 'Data de término inválida.' };
  if (input.startAt && input.endAt && input.endAt < input.startAt) return { field: 'termino', message: 'A data de término é anterior ao início.' };
  if (input.dailyBudgetCents === 0 && opcoes.semOrcamento) return null;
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
      ...dadosDaCampanha(input),
      status: 'rascunho',
      createdAt: at,
      updatedAt: at,
    };
    s.campaigns.push(campaign);
    audit(s, actor, `Campanha ${campaign.id} criada como rascunho por ${actor}.`, at);
    return { ok: true, campaignId: campaign.id };
  });
}

/** Os dados preparados pela equipe, já sem espaços sobrando e com vazio como ausente. */
function dadosDaCampanha(input: CampaignInput) {
  return {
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
  };
}

const ROTULO_DADO: [string, (keyof ReturnType<typeof dadosDaCampanha>)[]][] = [
  ['nome', ['name']],
  ['canal', ['channel']],
  ['peça', ['productId']],
  ['objetivo', ['objective']],
  ['público', ['audience']],
  ['período', ['startAt', 'endAt']],
  ['orçamento', ['dailyBudgetCents']],
  ['criativos', ['criativos']],
  ['textos', ['textos']],
  ['página de destino', ['paginaDestino']],
];

/**
 * Editar um rascunho ou uma campanha pausada, sem criar outra. Trocar a conta ou o orçamento, ou aumentar o período
 * além do total autorizado, derruba a verba: o responsável confirma conta, valor e limite de novo.
 */
export async function editCampaign(
  campaignId: string,
  input: CampaignInput,
  actor: string,
  now: Date = new Date(),
): Promise<Result<{ mudou: string[]; pedeNovaAutorizacao: boolean }>> {
  return write((s) => {
    const c = s.campaigns.find((x) => x.id === campaignId);
    if (!c) return { ok: false, error: 'Campanha não encontrada.' };
    const gate = canEditCampaign(c.status);
    if (!gate.ok) return { ok: false, error: gate.reason ?? 'Esta campanha não pode ser editada agora.' };
    // Rascunho sem orçamento definido continua assim até alguém definir.
    const error = validateCampaignInput(input, { semOrcamento: c.dailyBudgetCents === 0 });
    if (error) return { ok: false, error: error.message, field: error.field };
    if (input.productId && input.productId !== c.productId && s.products.find((p) => p.id === input.productId)?.status !== 'publicado') {
      return { ok: false, error: 'Escolha um produto publicado ou deixe em branco.', field: 'produto' };
    }
    const dados = dadosDaCampanha(input);
    const mudou = ROTULO_DADO.filter(([, campos]) => campos.some((k) => c[k] !== dados[k])).map(([rotulo]) => rotulo);
    if (mudou.length === 0) return { ok: true, mudou, pedeNovaAutorizacao: false };
    const pedeNovaAutorizacao = c.budgetAuthorization !== undefined && (c.dailyBudgetCents !== dados.dailyBudgetCents || c.channel !== dados.channel || !autorizacaoCobreOPeriodo({ ...dados, budgetAuthorization: c.budgetAuthorization }));
    const at = now.toISOString();
    Object.assign(c, dados);
    if (pedeNovaAutorizacao) c.budgetAuthorization = undefined;
    c.updatedAt = at;
    audit(s, actor, `Campanha ${c.id}: editada por ${actor}. Mudou: ${mudou.join(', ')}.${pedeNovaAutorizacao ? ' Nova autorização de verba necessária.' : ''}`, at);
    return { ok: true, mudou, pedeNovaAutorizacao };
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
    c.budgetRefusal = undefined;
    c.updatedAt = at;
    audit(s, actor, `Campanha ${c.id}: pedido de aprovação enviado por ${actor}.`, at);
    return { ok: true };
  });
}

/** Quem prepara a campanha desiste do pedido de verba enquanto a gestão não decidiu. Volta para rascunho e sai da fila. */
export async function withdrawCampaignRequest(campaignId: string, actor: string, now: Date = new Date()): Promise<Result> {
  return write((s) => {
    const c = s.campaigns.find((x) => x.id === campaignId);
    if (!c) return { ok: false, error: 'Campanha não encontrada.' };
    if (c.status !== 'aguardando_aprovacao') return { ok: false, error: 'Este pedido já foi decidido ou retirado.' };
    const at = now.toISOString();
    c.status = 'rascunho';
    c.budgetAuthorization = undefined;
    c.updatedAt = at;
    audit(s, actor, `Campanha ${c.id}: pedido de verba retirado por ${actor}.`, at);
    return { ok: true };
  });
}

export interface BudgetInput {
  by: string;
  dailyBudgetCents: number;
  limitCents: number;
  /** Total do pedido que estava na tela do responsável: protege de um pedido que mudou com a tela aberta. */
  totalPedidoCents?: number;
  /** O responsável conferiu em qual conta de anúncios a verba será gasta. */
  accountConfirmed: boolean;
}

export const LIMITE_MOTIVO_RECUSA = 300;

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
  if (!input.accountConfirmed) return { ok: false, error: 'Confirme a conta de anúncios antes de autorizar.', field: 'conta' };
  return write((s) => {
    const c = s.campaigns.find((x) => x.id === campaignId);
    if (!c) return { ok: false, error: 'Campanha não encontrada.' };
    const gate = authorizeBudget(c, { by: input.by, dailyBudgetCents: input.dailyBudgetCents, limitCents: input.limitCents, totalPedidoCents: input.totalPedidoCents });
    if (!gate.ok) return { ok: false, error: gate.reason ?? 'Autorização recusada.' };
    const at = now.toISOString();
    const dias = diasDaCampanha(c)!; // authorizeBudget já recusou campanha sem período
    const totalCents = input.limitCents * dias;
    c.budgetAuthorization = { by: input.by.trim(), dailyBudgetCents: input.dailyBudgetCents, limitCents: input.limitCents, totalCents, at };
    c.status = 'aprovada';
    c.updatedAt = at;
    audit(s, actor.name, `Campanha ${c.id}: verba autorizada por ${input.by.trim()}. ${CHANNEL_NAME[c.channel]}, ${formatBRL(input.dailyBudgetCents)} por dia, limite de ${formatBRL(input.limitCents)} por dia. Total máximo de ${formatBRL(totalCents)} em ${textoDosDias(dias)}.`, at);
    return { ok: true };
  });
}

/** Recusar a verba pedida. Só com o papel "gestao". A campanha volta para rascunho com o motivo, para a equipe corrigir. */
export async function refuseCampaignBudget(campaignId: string, reason: string, actor: { name: string; roles: Role[] }, now: Date = new Date()): Promise<Result> {
  if (!canAuthorizeBudget(actor.roles)) return { ok: false, error: 'Somente o responsável pela verba pode recusar o pedido.' };
  const erro = validateText(reason, 'motivo', 'O motivo', 3, LIMITE_MOTIVO_RECUSA);
  if (erro) return { ok: false, error: erro.message, field: erro.field };
  return write((s) => {
    const c = s.campaigns.find((x) => x.id === campaignId);
    if (!c) return { ok: false, error: 'Campanha não encontrada.' };
    if (c.status !== 'aguardando_aprovacao') return { ok: false, error: 'Esta campanha não está mais à espera de verba.' };
    const at = now.toISOString();
    c.status = 'rascunho';
    c.budgetAuthorization = undefined;
    c.budgetRefusal = { by: actor.name, reason: reason.trim(), at };
    c.updatedAt = at;
    audit(s, actor.name, `Campanha ${c.id}: verba recusada por ${actor.name}. Motivo: ${reason.trim()}`, at);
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
    period: periodoDaCampanha(c),
  };
}

function dataCurta(dia: string): string {
  return dia.split('-').reverse().join('/');
}

export function textoDosDias(dias: number): string {
  return dias === 1 ? '1 dia' : `${dias} dias`;
}

/** Quanto o pedido soma no período. Sem orçamento ou sem as duas datas, ainda não há total. */
export function totalDoPedido(c: Pick<Campaign, 'startAt' | 'endAt' | 'dailyBudgetCents'>): number | undefined {
  const dias = diasDaCampanha(c);
  return dias !== undefined && c.dailyBudgetCents > 0 ? c.dailyBudgetCents * dias : undefined;
}

/** Período por extenso. Só o início ou só o término também aparecem. */
export function periodoDaCampanha(c: Pick<Campaign, 'startAt' | 'endAt'>): string {
  if (c.startAt && c.endAt) return `${dataCurta(c.startAt)} a ${dataCurta(c.endAt)}`;
  if (c.startAt) return `A partir de ${dataCurta(c.startAt)}`;
  if (c.endAt) return `Até ${dataCurta(c.endAt)}`;
  return 'Período não definido';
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
  /** Total do pedido no período. Ausente enquanto falta uma data ou o orçamento. */
  totalCents?: number;
  authorized: boolean;
  /** Situação da verba em palavras, para a lista. */
  verba: string;
  updatedAt: string;
}

function situacaoDaVerba(c: Campaign): string {
  if (c.budgetAuthorization) return `Verba autorizada por ${c.budgetAuthorization.by}`;
  if (c.status === 'aguardando_aprovacao') return 'Verba à espera do responsável';
  if (c.budgetRefusal) return `Verba recusada: ${c.budgetRefusal.reason}`;
  return 'Verba ainda não pedida';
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
        totalCents: totalDoPedido(c),
        authorized: !!c.budgetAuthorization,
        verba: situacaoDaVerba(c),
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

/** Campanhas cuja verba espera a decisão do responsável. */
export function verbasAguardando(state: Pick<StoreState, 'campaigns'>): number {
  return state.campaigns.filter((c) => c.status === 'aguardando_aprovacao').length;
}

export interface VerbaPedida {
  id: string;
  nome: string;
  productId?: string;
  peca: string | null;
  /** Conta de anúncios e o estado real da conexão. */
  conta: string;
  contaConectada: boolean;
  /** Por dia. */
  valorCents: number;
  periodo: string;
  /** Dias do período e total do pedido (valor por dia vezes dias). Ausentes só em pedido antigo sem as duas datas. */
  dias?: number;
  totalCents?: number;
  objetivo: string;
  publico: string;
  paginaDestino?: string;
  textos?: string;
  /** Peça de conteúdo aprovada para esta conta. Ausente = nenhuma aprovada ainda. */
  criativo?: { jobId: string; versao: number; aprovadoPor?: string; titulo?: string; legenda: string };
}

export interface VerbaDecidida {
  id: string;
  nome: string;
  conta: string;
  decisao: 'autorizada' | 'recusada';
  por: string;
  em: string;
  valorCents: number;
  /** Por dia. */
  limiteCents?: number;
  /** Total máximo autorizado para o período. */
  totalCents?: number;
  motivo?: string;
}

function criativoAprovado(state: Pick<StoreState, 'contentJobs'>, c: Campaign): VerbaPedida['criativo'] {
  const job = state.contentJobs
    .filter((j) => j.approvedVersionId && j.channels.includes(c.channel) && (j.campaignId === c.id || (c.productId !== undefined && j.productId === c.productId)))
    .sort((a, b) => Number(b.campaignId === c.id) - Number(a.campaignId === c.id) || b.updatedAt.localeCompare(a.updatedAt))[0];
  const indice = job ? job.versions.findIndex((v) => v.id === job.approvedVersionId) : -1;
  const versao = job?.versions[indice];
  if (!job || !versao) return undefined;
  return { jobId: job.id, versao: indice + 1, aprovadoPor: job.approvedBy, titulo: versao.titulo, legenda: versao.caption };
}

/** Fila de verbas da gestão: o que espera decisão, com o que o responsável precisa conferir, e o que já foi decidido. */
export async function verbasParaDecidir(env: NodeJS.ProcessEnv): Promise<{ aguardando: VerbaPedida[]; decididas: VerbaDecidida[] }> {
  return read((s) => ({
    aguardando: s.campaigns
      .filter((c) => c.status === 'aguardando_aprovacao')
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
      .map((c) => ({
        id: c.id,
        nome: c.name,
        productId: c.productId,
        peca: s.products.find((p) => p.id === c.productId)?.name ?? null,
        conta: CHANNEL_NAME[c.channel],
        contaConectada: isChannelConnected(c.channel, env),
        valorCents: c.dailyBudgetCents,
        periodo: periodoDaCampanha(c),
        dias: diasDaCampanha(c),
        totalCents: totalDoPedido(c),
        objetivo: c.objective,
        publico: c.audience,
        paginaDestino: c.paginaDestino,
        textos: c.textos,
        criativo: criativoAprovado(s, c),
      })),
    decididas: s.campaigns
      .flatMap((c): VerbaDecidida[] => {
        const base = { id: c.id, nome: c.name, conta: CHANNEL_NAME[c.channel], valorCents: c.dailyBudgetCents };
        if (c.budgetAuthorization) {
          const { by, at, limitCents, totalCents } = c.budgetAuthorization;
          return [{ ...base, decisao: 'autorizada', por: by, em: at, limiteCents: limitCents, totalCents }];
        }
        if (c.budgetRefusal) return [{ ...base, decisao: 'recusada', por: c.budgetRefusal.by, em: c.budgetRefusal.at, motivo: c.budgetRefusal.reason }];
        return [];
      })
      .sort((a, b) => b.em.localeCompare(a.em))
      .slice(0, 10),
  }));
}
