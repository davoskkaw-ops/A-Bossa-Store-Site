// Estúdio de conteúdo: tarefas, versões, agendamento e publicação bloqueada.
// Nada sai do rascunho sem aprovação. A geração é simulada e determinística na prévia.
// Não lê pedidos, endereços nem fotos de expedição: só produtos, tarefas e a situação dos canais.
import { newId, read, write } from '@/lib/data/repository';
import type { AuditEntry, ContentChannel, ContentJob, ContentJobStatus, ContentVersion, Product, StoreState } from '@/lib/data/types';
import { canPublish, canRegenerate, canTransitionJob, CHANNEL_LABEL } from '@/lib/domain/content';
import { formatBRL } from '@/lib/domain/money';
import { isChannelConnected, publishGate } from '@/lib/integrations/status';

/** Resultado de comando. `field` aponta o campo do formulário quando o erro é de um campo. */
export type Result<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string; field?: string };

export const CONTENT_CHANNELS: ContentChannel[] = ['instagram', 'tiktok', 'google_ads', 'meta_ads'];
export const CONTENT_FORMATS = ['post', 'video_vertical', 'anuncio'] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

export const FORMAT_LABEL: Record<ContentFormat, string> = {
  post: 'Post',
  video_vertical: 'Vídeo vertical',
  anuncio: 'Anúncio',
};

export const JOB_STATUS_LABEL: Record<ContentJobStatus, string> = {
  na_fila: 'Na fila',
  gerando: 'Gerando',
  pronto_para_revisao: 'Pronto para revisão',
  aprovado: 'Aprovado',
  rejeitado: 'Rejeitado',
  agendado: 'Agendado',
  publicado: 'Publicado',
  falhou: 'Falhou',
};

/** Fuso de todos os agendamentos. O Brasil não usa horário de verão desde 2019, então o deslocamento é fixo. */
export const SAO_PAULO = 'America/Sao_Paulo';
const SP_OFFSET = '-03:00';

const CATEGORY_LABEL: Record<string, string> = {
  camisa: 'Camisa',
  camiseta: 'Camiseta',
  blazer: 'Blazer',
  calca: 'Calça',
  vestido: 'Vestido',
  bolsa: 'Bolsa',
  relogio: 'Relógio',
  perfume: 'Perfume',
  acessorio: 'Acessório',
  cinto: 'Cinto',
};

export function isContentChannel(value: string): value is ContentChannel {
  return (CONTENT_CHANNELS as string[]).includes(value);
}

export function isContentFormat(value: string): value is ContentFormat {
  return (CONTENT_FORMATS as readonly string[]).includes(value);
}

export function categoryLabel(category: string): string {
  return CATEGORY_LABEL[category] ?? category.charAt(0).toUpperCase() + category.slice(1);
}

/** Legenda a partir só de nome, categoria e preço. Sem atributos, marcas ou ofertas inventadas. */
export function captionFor(product: Pick<Product, 'name' | 'category' | 'priceCents'>, versionNumber: number): string {
  const cat = categoryLabel(product.category).toLowerCase();
  const price = formatBRL(product.priceCents);
  return versionNumber <= 1
    ? `${product.name}, ${cat} da Bossa por ${price}. Veja os detalhes na loja.`
    : `Conheça ${product.name}: ${cat} da Bossa por ${price}. Veja os detalhes na loja.`;
}

/** Avisos de mídia para a tela de criação. */
export function mediaWarnings(product: Pick<Product, 'images'>): string[] {
  if (product.images.length === 0) return ['Produto sem foto cadastrada. A peça sairá sem imagem real.'];
  if (product.images.some((i) => i.placeholder)) {
    return ['Foto provisória: substitua pela foto real no painel de gestão antes de publicar.'];
  }
  return [];
}

function spParts(d: Date): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SAO_PAULO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

/** Converte data e horário de Brasília (AAAA-MM-DD e HH:MM) em ISO UTC. Retorna null quando inválido. */
export function scheduleToIso(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const d = new Date(`${date}T${time}:00${SP_OFFSET}`);
  if (Number.isNaN(d.getTime())) return null;
  // Confere que a data não rolou (por exemplo, 31 de fevereiro).
  const back = spParts(d);
  if (back.date !== date || back.time !== time) return null;
  return d.toISOString();
}

/** Data e horário de Brasília de um ISO, para preencher os campos de reagendamento. */
export function toSaoPauloInput(iso: string): { date: string; time: string } {
  return spParts(new Date(iso));
}

/** Data e hora de um registro, em horário de Brasília. */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatSchedule(iso: string): string {
  const s = new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
  return `${s} (horário de Brasília, UTC−03)`;
}

/** O que falta para o canal publicar ou anunciar. Usado para explicar a pendência, sem falso sucesso. */
export function pendenciasDoCanal(channel: ContentChannel, env: NodeJS.ProcessEnv): string[] {
  const out: string[] = [];
  const connected = isChannelConnected(channel, env);
  if (channel === 'google_ads' || channel === 'meta_ads') {
    if (!connected) out.push('Conta de anúncios conectada');
    if (env.ADS_ENABLED !== 'true') out.push('Integração de anúncios ligada (ADS_ENABLED)');
    out.push('Verba autorizada pelo responsável');
  } else {
    if (!connected) out.push('Conta do canal conectada');
    if (env.PUBLISH_ENABLED !== 'true') out.push('Autorização do responsável para publicar (PUBLISH_ENABLED)');
  }
  return out;
}

/** Texto do rascunho para exportar quando o canal não está conectado. */
export function draftText(job: ContentJob, product: Pick<Product, 'name'>, version: ContentVersion, env: NodeJS.ProcessEnv): string {
  const canais = job.channels.map((c) => CHANNEL_LABEL[c]).join(', ');
  const pendencias = [...new Set(job.channels.flatMap((c) => pendenciasDoCanal(c, env)))];
  return [
    `Rascunho: ${product.name}`,
    `Canais: ${canais}`,
    `Formato: ${FORMAT_LABEL[job.format as ContentFormat] ?? job.format}`,
    `Versão: ${job.versions.findIndex((v) => v.id === version.id) + 1}`,
    '',
    'Legenda:',
    version.caption,
    '',
    `Falta para ativar: ${pendencias.length ? pendencias.join('; ') : 'nada'}.`,
  ].join('\n');
}

export interface JobRow {
  id: string;
  productId: string;
  productName: string;
  channels: ContentChannel[];
  channelsLabel: string;
  format: ContentFormat;
  formatLabel: string;
  status: ContentJobStatus;
  statusLabel: string;
  versionCount: number;
  regenerationsUsed: number;
  approvedBy?: string;
  scheduledAt?: string;
  scheduledLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export function toJobRow(job: ContentJob, productName: string): JobRow {
  return {
    id: job.id,
    productId: job.productId,
    productName,
    channels: job.channels,
    channelsLabel: job.channels.map((c) => CHANNEL_LABEL[c]).join(', '),
    format: job.format as ContentFormat,
    formatLabel: FORMAT_LABEL[job.format as ContentFormat] ?? job.format,
    status: job.status,
    statusLabel: JOB_STATUS_LABEL[job.status],
    versionCount: job.versions.length,
    regenerationsUsed: job.regenerationsUsed,
    approvedBy: job.approvedBy,
    scheduledAt: job.scheduledAt,
    scheduledLabel: job.scheduledAt ? formatSchedule(job.scheduledAt) : undefined,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}

function nameOf(state: StoreState, productId: string): string {
  return state.products.find((p) => p.id === productId)?.name ?? 'Produto removido';
}

function audit(state: StoreState, actor: string, text: string, at: string): void {
  const entry: AuditEntry = { at, actor, area: 'conteudo', text };
  state.audit.push(entry);
}

/** Geração simulada: passa por gerando e entrega uma nova versão pronta para revisão. */
function generate(job: ContentJob, product: Product, at: string): void {
  job.status = 'gerando';
  job.updatedAt = at;
  const number = job.versions.length + 1;
  job.versions.push({
    id: `${job.id}-v${number}`,
    caption: captionFor(product, number),
    assetAlt: `${FORMAT_LABEL[job.format as ContentFormat] ?? job.format} de ${product.name}`,
    art: product.images[0]?.art ?? 'acessorio',
    createdAt: at,
  });
  job.status = 'pronto_para_revisao';
  job.updatedAt = at;
}

export interface StudioOverview {
  prontosParaRevisao: number;
  falhas: number;
  emProducao: number;
  agendadas: number;
  campanhasAguardando: number;
}

export async function studioOverview(): Promise<StudioOverview> {
  return read((s) => ({
    prontosParaRevisao: s.contentJobs.filter((j) => j.status === 'pronto_para_revisao').length,
    falhas: s.contentJobs.filter((j) => j.status === 'falhou').length,
    emProducao: s.contentJobs.filter((j) => j.status === 'na_fila' || j.status === 'gerando').length,
    agendadas: s.contentJobs.filter((j) => j.status === 'agendado').length,
    campanhasAguardando: s.campaigns.filter((c) => c.status === 'aguardando_aprovacao').length,
  }));
}

export async function listJobs(): Promise<JobRow[]> {
  return read((s) =>
    s.contentJobs
      .map((j) => toJobRow(j, nameOf(s, j.productId)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  );
}

export interface LibraryRow {
  jobId: string;
  versionId: string;
  versionNumber: number;
  productName: string;
  channelsLabel: string;
  jobStatusLabel: string;
  createdAt: string;
}

/** Biblioteca: uma linha por versão, com produto, canal, data e número da versão. */
export async function libraryRows(): Promise<LibraryRow[]> {
  return read((s) =>
    s.contentJobs
      .flatMap((j) =>
        j.versions.map((v, i) => ({
          jobId: j.id,
          versionId: v.id,
          versionNumber: i + 1,
          productName: nameOf(s, j.productId),
          channelsLabel: j.channels.map((c) => CHANNEL_LABEL[c]).join(', '),
          jobStatusLabel: JOB_STATUS_LABEL[j.status],
          createdAt: v.createdAt,
        })),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
}

export interface StudioProductOption {
  id: string;
  name: string;
  category: string;
  priceCents: number;
  warnings: string[];
}

/** Produtos que podem ser origem: só publicados. Arquivados são contados, não listados. */
export async function listStudioProducts(): Promise<{ publicados: StudioProductOption[]; arquivados: number }> {
  return read((s) => ({
    publicados: s.products
      .filter((p) => p.status === 'publicado')
      .map((p) => ({ id: p.id, name: p.name, category: p.category, priceCents: p.priceCents, warnings: mediaWarnings(p) })),
    arquivados: s.products.filter((p) => p.status === 'arquivado').length,
  }));
}

export async function findJob(jobId: string): Promise<{ job: ContentJob; product: Product | null } | null> {
  return read((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return null;
    return { job, product: s.products.find((p) => p.id === job.productId) ?? null };
  });
}

export async function createContentJob(
  input: { productId: string; channels: string[]; format: string },
  actor: string,
  now: Date = new Date(),
): Promise<Result<{ jobId: string; status: ContentJobStatus; warnings: string[] }>> {
  const channels = [...new Set(input.channels)];
  if (channels.length === 0) return { ok: false, error: 'Escolha pelo menos um canal.' };
  if (!channels.every(isContentChannel)) return { ok: false, error: 'Canal inválido.' };
  if (!isContentFormat(input.format)) return { ok: false, error: 'Escolha um formato.' };
  const format = input.format;
  return write((s) => {
    const product = s.products.find((p) => p.id === input.productId);
    if (!product) return { ok: false, error: 'Escolha um produto da lista.' };
    if (product.status === 'arquivado') return { ok: false, error: 'Produto arquivado não pode gerar conteúdo. Escolha um produto publicado.' };
    if (product.status !== 'publicado') return { ok: false, error: 'Só produtos publicados geram conteúdo.' };
    const at = now.toISOString();
    const job: ContentJob = {
      id: newId('job'),
      productId: product.id,
      channels: channels as ContentChannel[],
      format: format as ContentFormat,
      status: 'na_fila',
      versions: [],
      regenerationsUsed: 0,
      createdAt: at,
      updatedAt: at,
    };
    s.contentJobs.push(job);
    // na_fila -> gerando -> pronto_para_revisao, na mesma escrita (geração simulada).
    generate(job, product, at);
    audit(s, actor, `Tarefa ${job.id} criada para ${product.name}.`, at);
    return { ok: true, jobId: job.id, status: job.status, warnings: mediaWarnings(product) };
  });
}

/** Refazer: uma única vez por tarefa. Gera nova versão e incrementa regenerationsUsed. */
export async function regenerateContentJob(jobId: string, actor: string, now: Date = new Date()): Promise<Result<{ versionCount: number }>> {
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    const gate = canRegenerate(job);
    if (!gate.ok) return { ok: false, error: gate.reason ?? 'Não é possível refazer esta peça.' };
    if (!canTransitionJob(job.status, 'gerando')) return { ok: false, error: 'Esta peça não pode ser refeita agora.' };
    const product = s.products.find((p) => p.id === job.productId);
    if (!product || product.status !== 'publicado') return { ok: false, error: 'O produto não está publicado. Não é possível refazer.' };
    const at = now.toISOString();
    job.regenerationsUsed += 1;
    generate(job, product, at);
    audit(s, actor, `Peça ${job.id} refeita (versão ${job.versions.length}). Refação usada.`, at);
    return { ok: true, versionCount: job.versions.length };
  });
}

export async function approveContentJob(
  jobId: string,
  versionId: string,
  actor: string,
  now: Date = new Date(),
): Promise<Result> {
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    const index = job.versions.findIndex((v) => v.id === versionId);
    if (index < 0) return { ok: false, error: 'Escolha uma versão da peça.' };
    if (!canTransitionJob(job.status, 'aprovado')) {
      return { ok: false, error: `Esta peça está "${JOB_STATUS_LABEL[job.status]}". Só peças prontas para revisão podem ser aprovadas.` };
    }
    const at = now.toISOString();
    job.status = 'aprovado';
    job.approvedBy = actor;
    job.updatedAt = at;
    audit(s, actor, `Peça ${job.id}, versão ${index + 1}, aprovada por ${actor}.`, at);
    return { ok: true };
  });
}

export async function rejectContentJob(jobId: string, reason: string, actor: string, now: Date = new Date()): Promise<Result> {
  const text = reason.trim();
  if (text.length < 3) return { ok: false, error: 'Informe o motivo da rejeição (pelo menos 3 caracteres).' };
  if (text.length > 300) return { ok: false, error: 'O motivo tem no máximo 300 caracteres.' };
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    if (!canTransitionJob(job.status, 'rejeitado')) return { ok: false, error: 'Só peças prontas para revisão podem ser rejeitadas.' };
    const at = now.toISOString();
    job.status = 'rejeitado';
    job.updatedAt = at;
    audit(s, actor, `Peça ${job.id} rejeitada por ${actor}. Motivo: ${text}`, at);
    return { ok: true };
  });
}

/** Agendar peça aprovada, ou reagendar peça já agendada. Data e horário são de Brasília. */
export async function scheduleContentJob(
  jobId: string,
  date: string,
  time: string,
  actor: string,
  now: Date = new Date(),
): Promise<Result<{ scheduledAt: string }>> {
  const iso = scheduleToIso(date, time);
  if (!iso) return { ok: false, error: 'Informe uma data e um horário válidos.', field: 'data' };
  if (new Date(iso).getTime() <= now.getTime()) {
    return { ok: false, error: 'O horário precisa ser no futuro (horário de Brasília).', field: 'horario' };
  }
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    const at = now.toISOString();
    if (job.status === 'aprovado') {
      if (!canTransitionJob(job.status, 'agendado')) return { ok: false, error: 'Esta peça não pode ser agendada agora.' };
      job.status = 'agendado';
      job.scheduledAt = iso;
      job.updatedAt = at;
      audit(s, actor, `Peça ${job.id} agendada para ${formatSchedule(iso)} por ${actor}.`, at);
      return { ok: true, scheduledAt: iso };
    }
    if (job.status === 'agendado') {
      job.scheduledAt = iso;
      job.updatedAt = at;
      audit(s, actor, `Peça ${job.id} reagendada para ${formatSchedule(iso)} por ${actor}.`, at);
      return { ok: true, scheduledAt: iso };
    }
    return { ok: false, error: 'Só peças aprovadas podem ser agendadas.' };
  });
}

/** Cancelar agendamento: a peça volta a aprovado. */
export async function cancelScheduleContentJob(jobId: string, actor: string, now: Date = new Date()): Promise<Result> {
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    if (!canTransitionJob(job.status, 'aprovado')) return { ok: false, error: 'Só peças agendadas podem ter o agendamento cancelado.' };
    const at = now.toISOString();
    job.status = 'aprovado';
    job.scheduledAt = undefined;
    job.updatedAt = at;
    audit(s, actor, `Agendamento da peça ${job.id} cancelado por ${actor}.`, at);
    return { ok: true };
  });
}

/**
 * Publicar: bloqueado por canPublish enquanto PUBLISH_ENABLED estiver desligado ou o canal não estiver conectado.
 * Quando bloqueado, a peça continua agendada e o motivo fica registrado. Nunca marca como publicada sem o canal.
 */
export async function publishContentJob(
  jobId: string,
  actor: string,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<Result> {
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    const at = now.toISOString();
    const gate = canPublish(job, publishGate(job.channels, env));
    if (!gate.ok) {
      const reason = gate.reason ?? 'Publicação não realizada.';
      audit(s, actor, `Publicação da peça ${job.id} não realizada: ${reason}`, at);
      return { ok: false, error: reason };
    }
    job.status = 'publicado';
    job.updatedAt = at;
    audit(s, actor, `Peça ${job.id} publicada por ${actor}.`, at);
    return { ok: true };
  });
}

export interface ChannelSituation {
  channel: ContentChannel;
  label: string;
  connected: boolean;
  pendencias: string[];
}

export function channelSituations(channels: ContentChannel[], env: NodeJS.ProcessEnv): ChannelSituation[] {
  return channels.map((c) => ({
    channel: c,
    label: CHANNEL_LABEL[c],
    connected: isChannelConnected(c, env),
    pendencias: pendenciasDoCanal(c, env),
  }));
}
