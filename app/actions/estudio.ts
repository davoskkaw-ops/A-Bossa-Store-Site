'use server';

// Server actions do estúdio de conteúdo. Todas conferem o papel no servidor antes de escrever.
// Autorização de verba exige o papel "gestao" (além de "estudio"): editor não autoriza gasto.
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/session';
import { parseBRLToCents } from '@/lib/domain/money';
import {
  approveContentJob,
  cancelScheduleContentJob,
  createContentJob,
  editContentVersion,
  gerarNovasVersoes,
  pauseContentJob,
  publishContentJob,
  regenerateContentJob,
  rejectContentJob,
  resumeContentJob,
  scheduleContentJob,
} from '@/lib/services/content';
import {
  activateCampaign,
  authorizeCampaignBudget,
  changeCampaignBudget,
  createCampaign,
  editCampaign,
  pauseCampaign,
  requestCampaignApproval,
  withdrawCampaignRequest,
  type CampaignInput,
} from '@/lib/services/campaigns';

export interface StudioState {
  error?: string;
  field?: string;
  message?: string;
}

const ROLE = ['estudio'] as const;
const DEST = '/estudio';

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === 'string' ? v.trim() : '';
}

/** Vazio = campo não enviado. Texto que não é JSON vira nulo, e o serviço recusa. */
function lerJson(valor: string): unknown {
  if (!valor) return undefined;
  try {
    return JSON.parse(valor);
  } catch {
    return null;
  }
}

function refreshStudio(): void {
  revalidatePath(DEST, 'layout');
}

/** Pedidos e mudanças de verba também mudam a fila da gestão. */
function refreshVerbas(): void {
  refreshStudio();
  revalidatePath('/admin', 'layout');
}

export async function criarConteudo(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await createContentJob(
    {
      productId: text(formData, 'produto'),
      channels: formData.getAll('canais').map(String),
      format: text(formData, 'formato'),
      origem: text(formData, 'origem') || 'produto',
      campaignId: text(formData, 'campanha') || undefined,
    },
    user.name,
  );
  if (!result.ok) return { error: result.error, field: result.field };
  refreshStudio();
  if (result.status === 'falhou') return { error: 'A geração simulada falhou. Veja o motivo na fila de produção.' };
  const warn = result.warnings.length ? ` Atenção: ${result.warnings.join(' ')}` : '';
  return { message: `Pronto para revisão (simulado).${warn}` };
}

/** Gerar novas versões: a próxima versão de cada peça do produto, com o número de cada uma. */
export async function gerarVersoes(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await gerarNovasVersoes(text(formData, 'produto'), user.name);
  if (!result.ok) return { error: result.error };
  refreshStudio();
  const prontas = result.pecas.filter((p) => p.versao !== undefined).map((p) => `${p.canais}, versão ${p.versao}`);
  const falhas = result.pecas.filter((p) => p.erro).map((p) => `${p.canais}: ${p.erro}`);
  const pronto = prontas.length ? `Pronto para revisão: ${prontas.join('; ')}.` : '';
  if (falhas.length) return { error: `${pronto} Não foi gerado: ${falhas.join(' ')}`.trim() };
  const refeitas = result.pecas.some((p) => (p.versao ?? 0) > 1);
  return { message: refeitas ? `${pronto} As versões anteriores continuam guardadas.` : pronto };
}

/** Editor: grava uma nova versão e preserva as anteriores. A prévia mostra o resultado antes de salvar. */
export async function editarVersao(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await editContentVersion(
    text(formData, 'job'),
    {
      baseVersionId: text(formData, 'base') || undefined,
      channels: formData.getAll('canais').map(String),
      format: text(formData, 'formato'),
      legenda: text(formData, 'legenda'),
      texto: text(formData, 'texto'),
      capa: text(formData, 'capa'),
      duracao: text(formData, 'duracao'),
      cenas: text(formData, 'cenas'),
      imagemId: text(formData, 'imagem') || undefined,
      enquadramentos: lerJson(text(formData, 'enquadramentos')),
    },
    user.name,
  );
  if (!result.ok) return { error: result.error, field: result.field };
  refreshStudio();
  return { message: `Versão ${result.versionNumber} salva. A versão anterior foi preservada.` };
}

export async function aprovarPeca(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await approveContentJob(text(formData, 'job'), text(formData, 'versao'), user.name);
  if (!result.ok) return { error: result.error };
  refreshStudio();
  return { message: 'Peça aprovada. Agora ela pode ser agendada.' };
}

export async function rejeitarPeca(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await rejectContentJob(text(formData, 'job'), text(formData, 'versao'), text(formData, 'motivo'), user.name);
  if (!result.ok) return { error: result.error, field: result.field };
  refreshStudio();
  if (result.versaoEmRevisao) return { message: `Versão ${result.versionNumber} rejeitada. A versão ${result.versaoEmRevisao} continua em revisão.` };
  return { message: `Versão ${result.versionNumber} rejeitada. O motivo aparece na peça e na lista de aprovações.` };
}

export async function refazerPeca(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await regenerateContentJob(text(formData, 'job'), user.name);
  if (!result.ok) return { error: result.error };
  refreshStudio();
  return { message: `Versão ${result.versionCount} gerada. As anteriores continuam guardadas.` };
}

export async function agendarPeca(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await scheduleContentJob(text(formData, 'job'), text(formData, 'data'), text(formData, 'horario'), user.name);
  if (!result.ok) return { error: result.error, field: result.field };
  refreshStudio();
  return { message: 'Agendamento salvo. Horário de Brasília.' };
}

export async function pausarAgendamento(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await pauseContentJob(text(formData, 'job'), user.name);
  if (!result.ok) return { error: result.error };
  refreshStudio();
  return { message: 'Agendamento pausado. Nada foi publicado.' };
}

export async function retomarAgendamento(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await resumeContentJob(text(formData, 'job'), user.name);
  if (!result.ok) return { error: result.error };
  refreshStudio();
  return { message: 'Agendamento retomado.' };
}

export async function cancelarAgendamento(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await cancelScheduleContentJob(text(formData, 'job'), user.name);
  if (!result.ok) return { error: result.error };
  refreshStudio();
  return { message: 'Agendamento cancelado. A peça voltou para aprovada.' };
}

/** Publicar: sempre passa por canPublish e só dá certo com a confirmação do canal. Bloqueio ou falha volta com o motivo. */
export async function publicarPeca(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await publishContentJob(text(formData, 'job'), user.name);
  refreshStudio();
  if (!result.ok) return { error: result.error };
  return { message: 'Publicação confirmada pelo canal.' };
}

function lerCampanha(formData: FormData, dailyBudgetCents: number): CampaignInput {
  return {
    name: text(formData, 'nome'),
    channel: text(formData, 'canal'),
    productId: text(formData, 'produto') || undefined,
    objective: text(formData, 'objetivo'),
    audience: text(formData, 'publico'),
    startAt: text(formData, 'inicio') || undefined,
    endAt: text(formData, 'termino') || undefined,
    dailyBudgetCents,
    criativos: text(formData, 'criativos') || undefined,
    textos: text(formData, 'textos') || undefined,
    paginaDestino: text(formData, 'paginaDestino') || undefined,
  };
}

const ORCAMENTO_INVALIDO: StudioState = { error: 'Informe o orçamento diário em reais, por exemplo 50,00.', field: 'orcamento' };

export async function criarCampanha(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const budget = parseBRLToCents(text(formData, 'orcamento'));
  if (budget === null) return ORCAMENTO_INVALIDO;
  const result = await createCampaign(lerCampanha(formData, budget), user.name);
  if (!result.ok) return { error: result.error, field: result.field };
  refreshStudio();
  return { message: 'Rascunho criado. Peça a aprovação quando estiver pronto.' };
}

/** Editar rascunho ou campanha pausada. Orçamento em branco só vale enquanto ele nunca foi definido; o serviço confere. */
export async function editarCampanha(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const orcamento = text(formData, 'orcamento');
  const budget = orcamento === '' ? 0 : parseBRLToCents(orcamento);
  if (budget === null) return ORCAMENTO_INVALIDO;
  const result = await editCampaign(text(formData, 'campanha'), lerCampanha(formData, budget), user.name);
  if (!result.ok) return { error: result.error, field: result.field };
  if (result.mudou.length === 0) return { message: 'Nada mudou nesta campanha.' };
  refreshStudio();
  return { message: `Campanha salva. Mudou: ${result.mudou.join(', ')}.${result.pedeNovaAutorizacao ? ' A verba precisa de nova autorização: peça a aprovação de novo.' : ''}` };
}

export async function pedirAprovacaoCampanha(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await requestCampaignApproval(text(formData, 'campanha'), user.name);
  if (!result.ok) return { error: result.error };
  refreshVerbas();
  return { message: 'Aprovação pedida ao responsável.' };
}

export async function retirarPedidoDeVerba(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await withdrawCampaignRequest(text(formData, 'campanha'), user.name);
  // Também quando falha: a gestão pode ter decidido enquanto a tela estava aberta.
  refreshVerbas();
  if (!result.ok) return { error: result.error };
  return { message: 'Pedido de verba retirado. A campanha voltou para rascunho.' };
}

/** Autorizar verba: só com papel "gestao". O serviço recusa qualquer outro usuário. */
export async function autorizarVerba(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const valor = parseBRLToCents(text(formData, 'valor'));
  const limite = parseBRLToCents(text(formData, 'limite'));
  if (text(formData, 'conta') !== '1') return { error: 'Confirme a conta de anúncios antes de autorizar.', field: 'conta' };
  if (valor === null) return { error: 'Informe o valor autorizado em reais.', field: 'valor' };
  if (limite === null) return { error: 'Informe o limite em reais.', field: 'limite' };
  const result = await authorizeCampaignBudget(
    text(formData, 'campanha'),
    { by: user.name, dailyBudgetCents: valor, limitCents: limite, accountConfirmed: true, totalPedidoCents: Number(text(formData, 'totalPedido')) || undefined },
    { name: user.name, roles: user.roles },
  );
  if (!result.ok) return { error: result.error, field: result.field };
  refreshVerbas();
  return { message: 'Verba autorizada. A campanha está aprovada para ativação.' };
}

export async function alterarVerba(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const valor = parseBRLToCents(text(formData, 'valor'));
  if (valor === null) return { error: 'Informe o orçamento diário em reais.', field: 'valor' };
  const result = await changeCampaignBudget(text(formData, 'campanha'), valor, user.name);
  if (!result.ok) return { error: result.error };
  refreshVerbas();
  return { message: 'Verba alterada. Será preciso nova autorização.' };
}

export async function ativarCampanha(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await activateCampaign(text(formData, 'campanha'), user.name);
  refreshStudio();
  if (!result.ok) return { error: result.error };
  return { message: 'Campanha ativada.' };
}

export async function pausarCampanha(_prev: StudioState, formData: FormData): Promise<StudioState> {
  const user = await requireRole([...ROLE], DEST);
  const result = await pauseCampaign(text(formData, 'campanha'), user.name);
  if (!result.ok) return { error: result.error };
  refreshStudio();
  return { message: 'Campanha pausada.' };
}
