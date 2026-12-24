// Estúdio de conteúdo: tarefas, versões, agendamento e publicação bloqueada.
// Nada sai do rascunho sem aprovação. A geração é simulada e determinística na prévia.
// Não lê pedidos, endereços nem fotos de expedição: só produtos, tarefas e a situação dos canais.
import { newId, read, write } from '@/lib/data/repository';
import { srcPrincipal } from '@/lib/domain/fotos';
import type { AuditEntry, ContentChannel, ContentJob, ContentJobStatus, ContentVersion, Product, PublicacaoNoCanal, StoreState } from '@/lib/data/types';
import {
  canEditVersion,
  canPublish,
  canRegenerate,
  canTransitionJob,
  CHANNEL_LABEL,
  isOrigem,
  MIN_LADO_FOTO_PX,
  ORIGEM_LABEL,
  parseCenas,
  progressoDaTarefa,
  validarEdicaoVersao,
  type Origem,
} from '@/lib/domain/content';
import { lerEnquadramentos, medidaDaFoto, QUADROS, quadrosDaPeca, textoDoEnquadramento } from '@/lib/domain/enquadramento';
import { formatBRL } from '@/lib/domain/money';
import { availableOf } from '@/lib/domain/stock';
import { ENVIOS_AO_CANAL, type EnvioAoCanal, type RespostaDoCanal } from '@/lib/integrations/publicacao';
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
  pausado: 'Pausado',
  publicado: 'Publicado',
  falhou: 'Falhou',
};

/** A geração desta versão é simulada: gera legenda e referência de arte, sem imagem ou vídeo real. */
export const GERACAO_SIMULADA = true;
export const CUSTO_PREVISTO_TEXTO = 'Custo previsto: não aplicável na prévia (geração simulada).';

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

/**
 * Legenda a partir só de nome, categoria e preço. Sem atributos, marcas ou ofertas inventadas.
 * O texto muda a cada versão, para que refazer sempre traga uma opção diferente da anterior.
 */
export function captionFor(product: Pick<Product, 'name' | 'category' | 'priceCents'>, versionNumber: number): string {
  const cat = categoryLabel(product.category).toLowerCase();
  const price = formatBRL(product.priceCents);
  const opcoes = [
    `${product.name}, ${cat} da Bossa por ${price}. Veja os detalhes na loja.`,
    `Conheça ${product.name}: ${cat} da Bossa por ${price}. Veja os detalhes na loja.`,
    `${product.name} por ${price}. Confira a peça na loja.`,
    `Na Bossa: ${product.name}, por ${price}. Todos os detalhes estão na página da peça.`,
  ];
  return opcoes[(Math.max(1, versionNumber) - 1) % opcoes.length]!;
}

/** Avisos de mídia para a tela de criação. */
export function mediaWarnings(product: Pick<Product, 'images'>): string[] {
  if (product.images.length === 0) return ['Produto sem foto cadastrada. Cadastre uma foto no painel de gestão, em Produtos.'];
  const out: string[] = [];
  if (product.images.some((i) => i.placeholder)) {
    out.push('Foto provisória: substitua pela foto real no painel de gestão, em Produtos, antes de publicar.');
  }
  for (const i of product.images) {
    if (i.width && i.height && Math.min(i.width, i.height) < MIN_LADO_FOTO_PX) {
      out.push(
        `Foto "${i.alt || i.id}" com baixa resolução (${i.width}×${i.height} px). Envie uma imagem com pelo menos ${MIN_LADO_FOTO_PX} px no lado menor, em Produtos.`,
      );
    }
  }
  return out;
}

/** Link público do produto, usado nas versões e no rascunho exportado. */
export function linkDoProduto(product: Pick<Product, 'slug'>): string {
  return `/produto/${product.slug}`;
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

/** O que falta para o canal publicar ou anunciar, em palavras da equipe. Vai para as telas e para o arquivo exportado. */
export function pendenciasDoCanal(channel: ContentChannel, env: NodeJS.ProcessEnv): string[] {
  const out: string[] = [];
  const connected = isChannelConnected(channel, env);
  if (channel === 'google_ads' || channel === 'meta_ads') {
    if (!connected) out.push('Conta de anúncios conectada');
    if (env.ADS_ENABLED !== 'true') out.push('Integração de anúncios ligada');
    out.push('Verba autorizada pelo responsável');
  } else {
    if (!connected) out.push('Conta do canal conectada');
    if (env.PUBLISH_ENABLED !== 'true') out.push('Autorização do responsável para publicar');
  }
  return out;
}

/** Texto do rascunho para exportar quando o canal não está conectado. */
export function draftText(job: ContentJob, product: Pick<Product, 'name'> & Partial<Pick<Product, 'slug'>>, version: ContentVersion, env: NodeJS.ProcessEnv): string {
  const canais = job.channels.map((c) => CHANNEL_LABEL[c]).join(', ');
  const pendencias = [...new Set(job.channels.flatMap((c) => pendenciasDoCanal(c, env)))];
  const link = version.link ?? (product.slug ? linkDoProduto({ slug: product.slug }) : 'não informado');
  const disponibilidade = version.disponibilidade === undefined ? 'não informada' : `${version.disponibilidade} unidade(s)`;
  return [
    `Rascunho: ${product.name}`,
    `Canais: ${canais}`,
    `Formato: ${FORMAT_LABEL[job.format as ContentFormat] ?? job.format}`,
    `Versão: ${job.versions.findIndex((v) => v.id === version.id) + 1}`,
    `Disponibilidade no momento da geração: ${disponibilidade}`,
    `Link do produto: ${link}`,
    ...quadrosDaPeca(job.format, job.channels).map((q) => `Enquadramento, ${QUADROS[q].rotulo}: ${textoDoEnquadramento(version.enquadramentos?.[q])}`),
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
  origem: Origem;
  origemLabel: string;
  channels: ContentChannel[];
  channelsLabel: string;
  format: ContentFormat;
  formatLabel: string;
  status: ContentJobStatus;
  statusLabel: string;
  /** Geração simulada nesta versão: a interface mostra o rótulo "Simulado". */
  simulado: boolean;
  versionCount: number;
  regenerationsUsed: number;
  approvedBy?: string;
  approvedVersionNumber?: number;
  scheduledAt?: string;
  scheduledLabel?: string;
  /** Tentativas de publicar, uma linha por canal. */
  publicacoes: PublicacaoNoCanal[];
  failureReason?: string;
  /** Preenchido só enquanto a peça está rejeitada. */
  rejeicao?: ContentVersion['rejeicao'];
  createdAt: string;
  updatedAt: string;
}

export function toJobRow(job: ContentJob, productName: string): JobRow {
  const origem: Origem = job.origem && isOrigem(job.origem) ? job.origem : 'produto';
  const approvedIndex = job.approvedVersionId ? job.versions.findIndex((v) => v.id === job.approvedVersionId) : -1;
  return {
    id: job.id,
    productId: job.productId,
    productName,
    origem,
    origemLabel: ORIGEM_LABEL[origem],
    channels: job.channels,
    channelsLabel: job.channels.map((c) => CHANNEL_LABEL[c]).join(', '),
    format: job.format as ContentFormat,
    formatLabel: FORMAT_LABEL[job.format as ContentFormat] ?? job.format,
    status: job.status,
    statusLabel: JOB_STATUS_LABEL[job.status],
    simulado: GERACAO_SIMULADA,
    versionCount: job.versions.length,
    regenerationsUsed: job.regenerationsUsed,
    approvedBy: job.approvedBy,
    approvedVersionNumber: approvedIndex >= 0 ? approvedIndex + 1 : undefined,
    scheduledAt: job.scheduledAt,
    scheduledLabel: job.scheduledAt ? formatSchedule(job.scheduledAt) : undefined,
    publicacoes: job.publicacoes ?? [],
    failureReason: job.failureReason,
    rejeicao: job.status === 'rejeitado' ? job.versions[job.versions.length - 1]?.rejeicao : undefined,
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

/** Textos de anúncio com dados do produto apenas (nome, categoria, link). Sem oferta inventada. */
function textosDeAnuncio(product: Pick<Product, 'name' | 'category' | 'slug'>): Pick<ContentVersion, 'titulo' | 'descricao' | 'chamada' | 'paginaDestino'> {
  return {
    titulo: product.name.slice(0, 30),
    descricao: `${categoryLabel(product.category)} da Bossa. Veja cores e tamanhos na loja.`.slice(0, 90),
    chamada: 'Veja na loja',
    paginaDestino: linkDoProduto(product),
  };
}

/** Uma versão simulada com os dados do produto no momento da geração. Pode lançar erro; quem chama trata. */
function buildVersion(job: ContentJob, product: Product, number: number, at: string): ContentVersion {
  const format = job.format as ContentFormat;
  if (product.images.length === 0 && format === 'video_vertical') throw new Error('Sem foto para montar o vídeo. Cadastre uma foto do produto.');
  const version: ContentVersion = {
    id: `${job.id}-v${number}`,
    caption: captionFor(product, number),
    assetAlt: `${FORMAT_LABEL[format] ?? job.format} de ${product.name}`,
    art: product.images[0]?.art ?? 'acessorio',
    src: srcPrincipal(product.images),
    createdAt: at,
    disponibilidade: product.variants.reduce((sum, v) => sum + availableOf(v), 0),
    link: linkDoProduto(product),
    fotosAutorizadas: product.images.filter((i) => i.autorizada === true).length,
  };
  if (format === 'anuncio') Object.assign(version, textosDeAnuncio(product));
  return version;
}

/**
 * Geração simulada: passa por gerando e entrega uma nova versão pronta para revisão.
 * Falha do gerador vira status falhou com o motivo, sem versão parcial.
 */
function generate(job: ContentJob, product: Product, at: string): void {
  job.status = 'gerando';
  job.updatedAt = at;
  try {
    job.versions.push(buildVersion(job, product, job.versions.length + 1, at));
    job.status = 'pronto_para_revisao';
    job.failureReason = undefined;
  } catch (err) {
    job.status = 'falhou';
    job.failureReason = err instanceof Error ? err.message : 'Falha desconhecida na geração simulada.';
  }
  job.updatedAt = at;
}

export interface StudioOverview {
  prontosParaRevisao: number;
  /** Rejeitadas, à espera de quem vai refazer. */
  rejeitadas: number;
  falhas: number;
  emProducao: number;
  agendadas: number;
  campanhasAguardando: number;
}

export async function studioOverview(): Promise<StudioOverview> {
  return read((s) => ({
    prontosParaRevisao: s.contentJobs.filter((j) => j.status === 'pronto_para_revisao').length,
    rejeitadas: s.contentJobs.filter((j) => j.status === 'rejeitado').length,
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
  channels: ContentChannel[];
  channelsLabel: string;
  jobStatus: ContentJobStatus;
  jobStatusLabel: string;
  simulado: boolean;
  /** Esta é a versão escolhida na aprovação. */
  aprovada: boolean;
  createdAt: string;
}

/** Biblioteca: uma linha por versão, com produto, canal, data, número da versão e se é a aprovada. */
export async function libraryRows(): Promise<LibraryRow[]> {
  return read((s) =>
    s.contentJobs
      .flatMap((j) =>
        j.versions.map((v, i) => ({
          jobId: j.id,
          versionId: v.id,
          versionNumber: i + 1,
          productName: nameOf(s, j.productId),
          channels: j.channels,
          channelsLabel: j.channels.map((c) => CHANNEL_LABEL[c]).join(', '),
          jobStatus: j.status,
          jobStatusLabel: JOB_STATUS_LABEL[j.status],
          simulado: GERACAO_SIMULADA,
          aprovada: j.approvedVersionId === v.id,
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

/** Produtos que podem ser origem: só publicados. Arquivados são listados por nome, com a instrução de correção. */
export async function listStudioProducts(): Promise<{
  publicados: StudioProductOption[];
  arquivados: number;
  arquivadosNomes: { id: string; name: string }[];
}> {
  return read((s) => {
    const arquivados = s.products.filter((p) => p.status === 'arquivado');
    return {
      publicados: s.products
        .filter((p) => p.status === 'publicado')
        .map((p) => ({ id: p.id, name: p.name, category: p.category, priceCents: p.priceCents, warnings: mediaWarnings(p) })),
      arquivados: arquivados.length,
      arquivadosNomes: arquivados.map((p) => ({ id: p.id, name: p.name })),
    };
  });
}

/** Campanhas com produto vinculado, para criar tarefa a partir de campanha. */
export async function listCampaignOrigins(): Promise<{ id: string; name: string; productName: string }[]> {
  return read((s) =>
    s.campaigns
      .filter((c) => c.productId)
      .map((c) => ({ id: c.id, name: c.name, productName: nameOf(s, c.productId!) })),
  );
}

export interface QueueRow {
  id: string;
  productName: string;
  statusLabel: string;
  progresso: number;
  failureReason?: string;
  custo: string;
}

/** Fila de produção: tarefas na fila, em geração ou com falha, com progresso e custo previsto. */
export async function filaDeProducao(): Promise<QueueRow[]> {
  return read((s) =>
    s.contentJobs
      .filter((j) => j.status === 'na_fila' || j.status === 'gerando' || j.status === 'falhou')
      .map((j) => ({
        id: j.id,
        productName: nameOf(s, j.productId),
        statusLabel: JOB_STATUS_LABEL[j.status],
        progresso: progressoDaTarefa(j.status),
        failureReason: j.failureReason,
        custo: CUSTO_PREVISTO_TEXTO,
      })),
  );
}

export async function findJob(jobId: string): Promise<{ job: ContentJob; product: Product | null } | null> {
  return read((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return null;
    return { job, product: s.products.find((p) => p.id === job.productId) ?? null };
  });
}

/** Cria a tarefa e já gera a primeira versão, na mesma escrita: na_fila -> gerando -> pronto_para_revisao (ou falhou). */
function criarTarefa(
  s: StoreState,
  product: Product,
  dados: Pick<ContentJob, 'campaignId' | 'channels' | 'format'> & { origem: Origem },
  actor: string,
  at: string,
): ContentJob {
  const job: ContentJob = {
    id: newId('job'),
    productId: product.id,
    ...dados,
    status: 'na_fila',
    versions: [],
    regenerationsUsed: 0,
    createdAt: at,
    updatedAt: at,
  };
  s.contentJobs.push(job);
  generate(job, product, at);
  audit(s, actor, `Tarefa ${job.id} criada para ${product.name} (origem: ${ORIGEM_LABEL[dados.origem].toLowerCase()}).`, at);
  return job;
}

/** Gera a próxima versão da tarefa. As anteriores ficam guardadas, mesmo quando a geração falha. */
function refazerTarefa(s: StoreState, job: ContentJob, product: Product, actor: string, at: string): void {
  job.regenerationsUsed += 1;
  generate(job, product, at);
  audit(
    s,
    actor,
    job.status === 'falhou'
      ? `Peça ${job.id} não foi refeita: ${job.failureReason}`
      : `Peça ${job.id} refeita (versão ${job.versions.length}). As anteriores foram guardadas.`,
    at,
  );
}

export async function createContentJob(
  input: { productId: string; channels: string[]; format: string; origem?: string; campaignId?: string },
  actor: string,
  now: Date = new Date(),
): Promise<Result<{ jobId: string; status: ContentJobStatus; warnings: string[] }>> {
  const channels = [...new Set(input.channels)];
  if (channels.length === 0) return { ok: false, error: 'Escolha pelo menos um canal.', field: 'canais' };
  if (!channels.every(isContentChannel)) return { ok: false, error: 'Canal inválido.', field: 'canais' };
  if (!isContentFormat(input.format)) return { ok: false, error: 'Escolha um formato.', field: 'formato' };
  const format = input.format;
  const origem = input.origem ?? 'produto';
  if (!isOrigem(origem)) return { ok: false, error: 'Escolha a origem: produto ou campanha.', field: 'origem' };
  if (origem === 'colecao') {
    return { ok: false, error: 'Coleção ainda não é origem disponível: o catálogo não tem modelo de coleção.', field: 'origem' };
  }
  return write((s) => {
    let productId = input.productId;
    let campaignId: string | undefined;
    if (origem === 'campanha') {
      const campaign = s.campaigns.find((c) => c.id === input.campaignId);
      if (!campaign) return { ok: false, error: 'Escolha uma campanha da lista.', field: 'campanha' };
      if (!campaign.productId) {
        return { ok: false, error: 'A campanha não tem produto vinculado. Vincule um produto na campanha.', field: 'campanha' };
      }
      productId = campaign.productId;
      campaignId = campaign.id;
    }
    const product = s.products.find((p) => p.id === productId);
    if (!product) return { ok: false, error: 'Escolha um produto da lista.', field: 'produto' };
    if (product.status === 'arquivado') return { ok: false, error: 'Peça arquivada não gera conteúdo. Escolha uma peça publicada.', field: 'produto' };
    if (product.status !== 'publicado') return { ok: false, error: 'Só peças publicadas geram conteúdo.', field: 'produto' };
    const job = criarTarefa(s, product, { origem, campaignId, channels: channels as ContentChannel[], format }, actor, now.toISOString());
    return { ok: true, jobId: job.id, status: job.status, warnings: mediaWarnings(product) };
  });
}

/** Refazer: gera a próxima versão da mesma peça e guarda as anteriores. */
export async function regenerateContentJob(jobId: string, actor: string, now: Date = new Date()): Promise<Result<{ versionCount: number }>> {
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    const gate = canRegenerate(job);
    if (!gate.ok) return { ok: false, error: gate.reason ?? 'Não é possível refazer esta peça.' };
    if (!canTransitionJob(job.status, 'gerando')) return { ok: false, error: 'Esta peça não pode ser refeita agora.' };
    const product = s.products.find((p) => p.id === job.productId);
    if (!product || product.status !== 'publicado') return { ok: false, error: 'O produto não está publicado. Não é possível refazer.' };
    refazerTarefa(s, job, product, actor, now.toISOString());
    if (job.status === 'falhou') return { ok: false, error: job.failureReason ?? 'A geração simulada falhou.' };
    return { ok: true, versionCount: job.versions.length };
  });
}

/** As peças que a criação automática mantém para cada produto: uma por grupo de canais. */
const CONJUNTO: { channels: ContentChannel[]; format: ContentFormat }[] = [
  { channels: ['instagram', 'tiktok'], format: 'video_vertical' },
  { channels: ['google_ads'], format: 'anuncio' },
  { channels: ['meta_ads'], format: 'anuncio' },
];

export interface PecaGerada {
  canais: string;
  /** Número da versão gerada. Ausente quando a geração falhou. */
  versao?: number;
  erro?: string;
}

/**
 * Gerar novas versões: cada peça do conjunto que ainda pode mudar ganha a próxima versão, sem criar tarefa repetida.
 * Peça nova só quando o canal não tem nenhuma, ou quando a que existe já foi aprovada e não pode mudar por baixo.
 */
export async function gerarNovasVersoes(productId: string, actor: string, now: Date = new Date()): Promise<Result<{ pecas: PecaGerada[] }>> {
  return write((s) => {
    const product = s.products.find((p) => p.id === productId);
    if (!product || product.status !== 'publicado') return { ok: false, error: 'Só peças publicadas geram conteúdo.' };
    const at = now.toISOString();
    const abertas = s.contentJobs
      .filter((j) => j.productId === productId && canRegenerate(j).ok)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const feitas: ContentJob[] = [];
    for (const g of CONJUNTO) {
      const comCanal = abertas.filter((j) => j.format === g.format && j.channels.some((c) => g.channels.includes(c)));
      const existente = comCanal.find((j) => j.channels.length === g.channels.length && g.channels.every((c) => j.channels.includes(c))) ?? comCanal[0];
      // Um anúncio que serve ao Google e à Meta aparece nos dois grupos e muda uma vez só.
      if (existente && feitas.includes(existente)) continue;
      if (existente) refazerTarefa(s, existente, product, actor, at);
      feitas.push(existente ?? criarTarefa(s, product, { origem: 'produto', ...g, channels: [...g.channels] }, actor, at));
    }
    return {
      ok: true,
      pecas: feitas.map((j) => ({
        canais: j.channels.map((c) => CHANNEL_LABEL[c]).join(' e '),
        ...(j.status === 'falhou' ? { erro: j.failureReason ?? 'A geração simulada falhou.' } : { versao: j.versions.length }),
      })),
    };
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
    job.approvedVersionId = versionId;
    job.updatedAt = at;
    audit(s, actor, `Peça ${job.id}, versão ${index + 1}, aprovada por ${actor}.`, at);
    return { ok: true };
  });
}

/**
 * Rejeitar a versão que a pessoa estava vendo. Só a rejeição da versão mais nova muda a situação da peça:
 * a de uma versão antiga fica registrada nela, e a mais nova continua em revisão.
 */
export async function rejectContentJob(
  jobId: string,
  versionId: string,
  reason: string,
  actor: string,
  now: Date = new Date(),
): Promise<Result<{ versionNumber: number; versaoEmRevisao?: number }>> {
  const text = reason.trim();
  if (text.length < 3) return { ok: false, error: 'Informe o motivo da rejeição (pelo menos 3 caracteres).', field: 'motivo' };
  if (text.length > 300) return { ok: false, error: 'O motivo tem no máximo 300 caracteres.', field: 'motivo' };
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    if (!canTransitionJob(job.status, 'rejeitado')) return { ok: false, error: 'Só peças prontas para revisão podem ser rejeitadas.' };
    const index = job.versions.findIndex((v) => v.id === versionId);
    const versao = job.versions[index];
    if (!versao) return { ok: false, error: 'Esta versão não existe mais. Abra a peça de novo e escolha a versão.' };
    if (versao.rejeicao) return { ok: false, error: `A versão ${index + 1} já foi rejeitada.` };
    const at = now.toISOString();
    const total = job.versions.length;
    versao.rejeicao = { por: actor, motivo: text, em: at };
    job.updatedAt = at;
    if (index === total - 1) {
      job.status = 'rejeitado';
      audit(s, actor, `Peça ${job.id}, versão ${total}, rejeitada por ${actor}. Motivo: ${text}`, at);
      return { ok: true, versionNumber: total };
    }
    audit(s, actor, `Peça ${job.id}, versão ${index + 1}, rejeitada por ${actor}. A versão ${total} continua em revisão. Motivo: ${text}`, at);
    return { ok: true, versionNumber: index + 1, versaoEmRevisao: total };
  });
}

/** Depois deste prazo sem resposta do canal, o envio pode ser tentado de novo, com a mesma chave. */
const ENVIO_SEM_RESPOSTA_MS = 10 * 60_000;
const ENVIO_EM_CURSO = 'A publicação está em andamento. Espere a resposta do canal.';

function envioEmCurso(job: ContentJob, now: Date): boolean {
  return (job.publicacoes ?? []).some((p) => p.situacao === 'enviando' && now.getTime() - new Date(p.em).getTime() < ENVIO_SEM_RESPOSTA_MS);
}

/** Agendar peça aprovada, reagendar peça já agendada ou retomar peça pausada com novo horário. Data e horário são de Brasília. */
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
    if (envioEmCurso(job, now)) return { ok: false, error: ENVIO_EM_CURSO };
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
    // Pausada: o novo horário já retoma, sem voltar para aprovada.
    if (job.status === 'pausado') {
      job.status = 'agendado';
      job.scheduledAt = iso;
      job.updatedAt = at;
      audit(s, actor, `Agendamento da peça ${job.id} retomado por ${actor} com novo horário: ${formatSchedule(iso)}.`, at);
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
    if (envioEmCurso(job, now)) return { ok: false, error: ENVIO_EM_CURSO };
    const at = now.toISOString();
    job.status = 'aprovado';
    job.scheduledAt = undefined;
    // As falhas eram do horário cancelado. O que um canal já confirmou continua valendo.
    job.publicacoes = job.publicacoes?.filter((p) => p.situacao === 'confirmada');
    job.updatedAt = at;
    audit(s, actor, `Agendamento da peça ${job.id} cancelado por ${actor}.`, at);
    return { ok: true };
  });
}

/** Chama o canal e só aceita como confirmação a resposta com identificador e horário. */
async function enviarAoCanal(envio: EnvioAoCanal | undefined, pedido: Parameters<EnvioAoCanal>[0]): Promise<RespostaDoCanal> {
  const canal = CHANNEL_LABEL[pedido.channel];
  if (!envio) return { ok: false, motivo: `O envio para ${canal} ainda não está disponível.` };
  try {
    const r = await envio(pedido);
    if (r.ok && (!r.id.trim() || Number.isNaN(Date.parse(r.em)))) return { ok: false, motivo: `${canal} não confirmou a publicação.` };
    return r;
  } catch {
    return { ok: false, motivo: `O envio para ${canal} não respondeu. Tente de novo.` };
  }
}

/**
 * Publicar: bloqueado por canPublish enquanto PUBLISH_ENABLED estiver desligado ou o canal não estiver conectado.
 * Liberado, envia a cada canal que ainda não confirmou. A peça só vira publicada quando todos confirmam; se um
 * falhar, continua agendada, com o motivo, e a nova tentativa não repete o que já saiu.
 */
export async function publishContentJob(
  jobId: string,
  actor: string,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
  envios: Partial<Record<ContentChannel, EnvioAoCanal>> = ENVIOS_AO_CANAL,
): Promise<Result> {
  const at = now.toISOString();
  const inicio = await write((s): Result<{ pedidos: Parameters<EnvioAoCanal>[0][] }> => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    const gate = canPublish(job, publishGate(job.channels, env));
    if (!gate.ok) {
      const reason = gate.reason ?? 'Publicação não realizada.';
      audit(s, actor, `Publicação da peça ${job.id} não realizada: ${reason}`, at);
      return { ok: false, error: reason };
    }
    if (envioEmCurso(job, now)) return { ok: false, error: ENVIO_EM_CURSO };
    const versionId = job.approvedVersionId;
    if (!versionId) return { ok: false, error: 'A peça não tem versão aprovada para publicar.' };
    const anteriores = job.publicacoes ?? [];
    job.publicacoes = job.channels.map((channel) => {
      const antes = anteriores.find((p) => p.channel === channel);
      if (antes?.situacao === 'confirmada') return antes;
      return { channel, situacao: 'enviando', chave: `${versionId}:${channel}`, tentativas: (antes?.tentativas ?? 0) + 1, por: actor, em: at };
    });
    job.updatedAt = at;
    return {
      ok: true,
      pedidos: job.publicacoes.filter((p) => p.situacao === 'enviando').map((p) => ({ chave: p.chave, channel: p.channel, jobId: job.id, versionId })),
    };
  });
  if (!inicio.ok) return inicio;
  const respostas = await Promise.all(inicio.pedidos.map(async (p) => ({ channel: p.channel, resposta: await enviarAoCanal(envios[p.channel], p) })));
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    for (const { channel, resposta } of respostas) {
      const p = job.publicacoes?.find((x) => x.channel === channel);
      // Outra tentativa pode ter sido confirmada enquanto esta esperava.
      if (!p || p.situacao === 'confirmada') continue;
      if (resposta.ok) {
        p.situacao = 'confirmada';
        p.confirmacao = { id: resposta.id.trim(), em: resposta.em };
        p.motivo = undefined;
      } else {
        p.situacao = 'falhou';
        p.motivo = resposta.motivo;
      }
    }
    job.updatedAt = at;
    const publicacoes = job.publicacoes ?? [];
    if (publicacoes.length > 0 && publicacoes.every((p) => p.situacao === 'confirmada')) {
      job.status = 'publicado';
      audit(s, actor, `Peça ${job.id} publicada por ${actor}. Confirmada por ${publicacoes.map((p) => CHANNEL_LABEL[p.channel]).join(' e ')}.`, at);
      return { ok: true };
    }
    const motivo = publicacoes.flatMap((p) => (p.motivo ? [p.motivo] : [])).join(' ') || ENVIO_EM_CURSO;
    audit(s, actor, `Publicação da peça ${job.id} não concluída: ${motivo}`, at);
    return { ok: false, error: motivo };
  });
}

/** Pausar agendamento: não publica. A peça fica pausada até ser retomada ou cancelada. */
export async function pauseContentJob(jobId: string, actor: string, now: Date = new Date()): Promise<Result> {
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    if (!canTransitionJob(job.status, 'pausado')) return { ok: false, error: 'Só peças agendadas podem ser pausadas.' };
    if (envioEmCurso(job, now)) return { ok: false, error: ENVIO_EM_CURSO };
    const at = now.toISOString();
    job.status = 'pausado';
    job.updatedAt = at;
    audit(s, actor, `Agendamento da peça ${job.id} pausado por ${actor}. Nada foi publicado.`, at);
    return { ok: true };
  });
}

/** Retomar: volta a agendado com o mesmo horário. Se o horário já passou, pede novo agendamento. */
export async function resumeContentJob(jobId: string, actor: string, now: Date = new Date()): Promise<Result> {
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    if (!canTransitionJob(job.status, 'agendado')) return { ok: false, error: 'Só peças pausadas podem ser retomadas.' };
    if (!job.scheduledAt || new Date(job.scheduledAt).getTime() <= now.getTime()) {
      return { ok: false, error: 'O horário agendado já passou. Escolha um novo horário para retomar.' };
    }
    const at = now.toISOString();
    job.status = 'agendado';
    job.updatedAt = at;
    audit(s, actor, `Agendamento da peça ${job.id} retomado por ${actor} para ${formatSchedule(job.scheduledAt)}.`, at);
    return { ok: true };
  });
}

export interface VersionEditInput {
  /** Versão de partida. Ausente = a versão mais recente. */
  baseVersionId?: string;
  channels: string[];
  format: string;
  legenda: string;
  texto: string;
  capa: string;
  duracao: string;
  cenas: string;
  imagemId?: string;
  /** Enquadramento de cada quadro. Ausente = o da versão de partida; vazio = recorte padrão. */
  enquadramentos?: unknown;
}

/**
 * Editor: grava uma nova versão a partir de outra e preserva todas as anteriores.
 * Só em pronto para revisão. Nada é publicado nem agendado aqui.
 */
export async function editContentVersion(
  jobId: string,
  input: VersionEditInput,
  actor: string,
  now: Date = new Date(),
): Promise<Result<{ versionId: string; versionNumber: number }>> {
  const channels = [...new Set(input.channels)];
  if (channels.length === 0 || !channels.every(isContentChannel)) return { ok: false, error: 'Escolha pelo menos um canal válido.', field: 'canais' };
  if (!isContentFormat(input.format)) return { ok: false, error: 'Escolha um formato.', field: 'formato' };
  const duracaoTexto = input.duracao.trim();
  const duracaoSeg = duracaoTexto === '' ? null : Number(duracaoTexto);
  const ordemCenas = parseCenas(input.cenas);
  const erro = validarEdicaoVersao({
    legenda: input.legenda,
    texto: input.texto,
    capa: input.capa,
    duracaoSeg: duracaoSeg === null || Number.isNaN(duracaoSeg) ? null : duracaoSeg,
    ordemCenas,
    formato: input.format,
  });
  if (erro) return { ok: false, error: erro.message, field: erro.field };
  return write((s) => {
    const job = s.contentJobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: 'Tarefa não encontrada.' };
    const gate = canEditVersion(job.status);
    if (!gate.ok) return { ok: false, error: gate.reason ?? 'Esta peça não pode ser editada agora.' };
    const product = s.products.find((p) => p.id === job.productId);
    if (!product) return { ok: false, error: 'O produto da peça não existe mais.' };
    const base = (input.baseVersionId && job.versions.find((v) => v.id === input.baseVersionId)) || job.versions[job.versions.length - 1];
    if (!base) return { ok: false, error: 'A peça não tem versão para editar.' };
    const at = now.toISOString();
    const number = job.versions.length + 1;
    const imagem = input.imagemId ? product.images.find((i) => i.id === input.imagemId) : undefined;
    let enquadramentos = base.enquadramentos;
    if (input.enquadramentos !== undefined) {
      // No vídeo, qualquer foto da peça pode ser uma cena: o enquadramento precisa servir a todas.
      const escolhida = imagem ?? product.images.find((i) => i.src === base.src) ?? product.images[0];
      const fotos = input.format === 'video_vertical' ? product.images.filter((i) => i.src) : escolhida ? [escolhida] : [];
      const lidos = lerEnquadramentos(input.enquadramentos, quadrosDaPeca(input.format, channels), fotos.map(medidaDaFoto));
      if (!lidos) return { ok: false, error: 'O enquadramento passou do limite e a peça sairia do quadro. Ajuste a posição ou a aproximação.', field: 'enquadramento' };
      enquadramentos = Object.keys(lidos).length > 0 ? lidos : undefined;
    }
    const version: ContentVersion = {
      ...base,
      id: `${job.id}-v${number}`,
      caption: input.legenda.trim(),
      texto: input.texto.trim() || undefined,
      capa: input.capa.trim() || undefined,
      duracaoSeg: duracaoSeg === null || Number.isNaN(duracaoSeg) ? undefined : duracaoSeg,
      ordemCenas: input.format === 'video_vertical' ? ordemCenas : undefined,
      enquadramentos,
      art: imagem?.art ?? base.art,
      src: imagem?.src ?? base.src,
      createdAt: at,
      origemVersaoId: base.id,
      editadaPor: actor,
      rejeicao: undefined,
    };
    job.versions.push(version);
    job.channels = channels as ContentChannel[];
    job.format = input.format as ContentFormat;
    job.updatedAt = at;
    audit(s, actor, `Peça ${job.id}: versão ${number} criada a partir da versão ${job.versions.indexOf(base) + 1} por ${actor}.`, at);
    return { ok: true, versionId: version.id, versionNumber: number };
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
