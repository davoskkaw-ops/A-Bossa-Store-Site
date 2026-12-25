// Pedidos e expedição do painel de gestão (ADMIN 01).
// Funções puras sobre StoreState: app/actions/admin.ts faz a escrita dentro de write() e valida o papel.
// Regras do guia (página 18): conferência por SKU, fotos, caixa aberta, caixa fechada com lacre e rastreio,
// liberação validada no servidor. Pedido com mais de um volume registra cada volume separadamente.
// Cada mudança grava operador e horário em order.events e em state.audit.
import { contemPalavras } from '@/lib/domain/busca';
import { normalizeText } from '@/lib/domain/catalog';
import { contestacaoAberta, expedicaoRetida } from '@/lib/domain/contestacao';
import { movimentoDoPedido } from '@/lib/domain/finance';
import { acharOriginal, comVersaoAnterior, origemDoAcesso, rotuloDaFoto } from '@/lib/domain/fotos-expedicao';
import { canTransitionPayment, recusaDaAcao } from '@/lib/domain/orders';
import {
  canMarkShipped,
  canMarkVolumeShipped,
  canReleaseVolume,
  etapaPendenteRegistro,
  pacotesDoPedido,
  skusUnicos,
  unidadesDoPedido,
  unidadesDoVolume,
  validarFotoDataUrl,
  type RegistroVolume,
} from '@/lib/domain/packing';
import { paginar, type Pagina } from '@/lib/domain/paginacao';
import { recebimentoEmAberto } from '@/lib/domain/recebimento';
import { anotarRestante } from '@/lib/domain/reembolso';
import { pecaSaiu } from '@/lib/domain/retirada';
import { exigeRastreio } from '@/lib/domain/shipping';
import { fotosDisponiveis } from '@/lib/integrations/packing-photos';
import { consumeStock, releaseReservation, restock, shortagesFor } from '@/lib/domain/stock';
import { prepararEmail, prepararEmailsDeDevolucao } from './emails-pedido';
import type {
  FulfillmentStatus,
  Order,
  Package,
  Packing,
  PackingPhoto,
  PackingStepKey,
  PaymentStatus,
  Role,
  StoreState,
} from '@/lib/data/types';

export type Resultado =
  | { ok: true; mensagem: string; id?: string }
  | { ok: false; erro: string; etapa?: PackingStepKey; erros?: Record<string, string> };

export const ok = (mensagem: string): Resultado => ({ ok: true, mensagem });
export const falha = (erro: string, etapa?: PackingStepKey): Extract<Resultado, { ok: false }> => ({ ok: false, erro, etapa });

/** Máximo de volumes por pedido. */
export const MAX_VOLUMES = 10;

/** Campos de um pedido: mesma regra de fila usada pelo indicador da Visão geral. */
const SITUACOES_FILA: FulfillmentStatus[] = ['a_separar', 'em_separacao', 'embalado'];

/** Pedido pago, sem conciliação pendente, ainda não enviado: aparece em Expedição e no indicador "para enviar". */
export function estaNaFilaExpedicao(o: Pick<Order, 'payment' | 'fulfillment' | 'reconciliationNeeded'>): boolean {
  return o.payment.status === 'aprovado' && !o.reconciliationNeeded && SITUACOES_FILA.includes(o.fulfillment);
}

export function filaExpedicao(orders: Order[]): Order[] {
  return orders.filter(estaNaFilaExpedicao).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export const SITUACOES_DA_FILA = ['a_separar', 'em_separacao', 'embalado', 'retida'] as const;
export type SituacaoDaFila = (typeof SITUACOES_DA_FILA)[number];

export interface PaginaDaFila extends Pagina<Order> {
  /** Pedidos na fila inteira, antes da busca e do filtro. */
  naFila: number;
}

/** Fila da expedição, dez por página. Busca por número (com ou sem #), cliente, peça, opção ou código, em qualquer ordem. */
export function filtrarFila(orders: Order[], f: { q?: string; situacao?: SituacaoDaFila; pagina?: number } = {}): PaginaDaFila {
  const fila = filaExpedicao(orders);
  const q = (f.q ?? '').replace(/#(?=\d)/g, '');
  const achados = fila.filter((o) => {
    if (f.situacao === 'retida' ? !expedicaoRetida(o) : f.situacao && o.fulfillment !== f.situacao) return false;
    return contemPalavras([`${o.number}`, o.customerName, ...o.items.flatMap((i) => [i.name, i.sku, i.optionsLabel])].join(' '), q);
  });
  return { ...paginar(achados, f.pagina, 10), naFila: fila.length };
}

/** Primeira etapa (1 a 4) pendente em algum volume que ainda não foi enviado. Null quando tudo está pronto. */
export function etapaPendenteExpedicao(o: Order): { etapa: PackingStepKey; rotulo: string } | null {
  for (const v of pacotesDoPedido(o)) {
    if (v.enviado) continue;
    const pendente = etapaPendenteRegistro(
      v.skus,
      { checkedSkus: v.checkedSkus, photos: v.photos, released: v.released, trackingCode: v.trackingCode, semRastreio: !exigeRastreio(o) },
      o.needsProtection,
    );
    if (pendente) {
      return { etapa: pendente.etapa, rotulo: v.multiplo ? `Volume ${v.numero}, etapa ${pendente.rotulo}` : pendente.rotulo };
    }
  }
  return null;
}

export type FiltroPagamento = 'todos' | PaymentStatus | 'conciliacao' | 'contestacao' | 'vendas';
export type FiltroExpedicao = 'todos' | FulfillmentStatus;

export interface FiltroPedidos {
  q?: string;
  pagamento?: FiltroPagamento;
  expedicao?: FiltroExpedicao;
  /** Últimos N dias pela data de criação. Ausente = sem limite de período. */
  dias?: number;
  /** Referência do período. Padrão: agora. */
  agora?: Date;
  pagina?: number;
  porPagina?: number;
}

export interface PaginaPedidos {
  itens: Order[];
  total: number;
  pagina: number;
  paginas: number;
  /** Vendas menos devoluções destes pedidos no período, em todas as páginas. */
  movimentoCents: number;
}

/** Busca por número (com ou sem #), cliente, produto, SKU e opção. Mais recentes primeiro. */
export function filtrarPedidos(orders: Order[], f: FiltroPedidos = {}): PaginaPedidos {
  const termo = normalizeText((f.q ?? '').replace(/^#/, ''));
  const pagamento = f.pagamento ?? 'todos';
  const expedicao = f.expedicao ?? 'todos';
  const inicioPeriodo = f.dias !== undefined ? (f.agora ?? new Date()).getTime() - f.dias * 86_400_000 : null;
  const movimento = (o: Order) => movimentoDoPedido(o, inicioPeriodo ?? undefined);
  const filtrados = orders.filter((o) => {
    if (pagamento === 'vendas') {
      // Compõem o indicador de vendas: compras pagas do período e devoluções registradas nele, de qualquer compra.
      const m = movimento(o);
      if (!m.vendaCents && !m.devolvidoCents) return false;
    } else if (inicioPeriodo !== null && new Date(o.createdAt).getTime() < inicioPeriodo) return false;
    if (pagamento === 'conciliacao' && !o.reconciliationNeeded) return false;
    if (pagamento === 'contestacao' && !contestacaoAberta(o)) return false;
    if (!['todos', 'conciliacao', 'contestacao', 'vendas'].includes(pagamento) && o.payment.status !== pagamento) return false;
    if (expedicao !== 'todos' && o.fulfillment !== expedicao) return false;
    if (!termo) return true;
    const alvo = normalizeText(
      [`${o.number}`, o.customerName, ...o.items.flatMap((i) => [i.name, i.sku, i.optionsLabel])].join(' '),
    );
    return alvo.includes(termo);
  });
  const ordenados = [...filtrados].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const porPagina = f.porPagina ?? 20;
  const total = ordenados.length;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pedido = Number.isFinite(f.pagina) ? Math.floor(f.pagina as number) : 1;
  const pagina = Math.min(Math.max(1, pedido), paginas);
  const movimentoCents = filtrados.reduce((soma, o) => soma + movimento(o).vendaCents - movimento(o).devolvidoCents, 0);
  return { itens: ordenados.slice((pagina - 1) * porPagina, pagina * porPagina), total, pagina, paginas, movimentoCents };
}

function orderOf(state: StoreState, id: string): Order | null {
  return state.orders.find((o) => o.id === id) ?? null;
}

/** Linha do histórico do pedido e da auditoria, com quem fez e o horário. */
export function log(state: StoreState, o: Order, actor: string, texto: string, now: Date, soGestao = false) {
  const at = now.toISOString();
  o.events.push({ at, actor, text: texto, ...(soGestao ? { soGestao } : {}) });
  o.updatedAt = at;
  state.audit.push({ at, actor, area: 'pedidos', text: `Pedido #${o.number}: ${texto}` });
}

export function motivoValido(raw: string): string | null {
  const t = raw.trim();
  if (t.length < 3) return 'Informe o motivo (pelo menos 3 caracteres).';
  if (t.length > 200) return 'O motivo tem no máximo 200 caracteres.';
  return null;
}

/** Código de rastreio: letras e números, 8 a 30 caracteres. Retorna null quando inválido. */
export function normalizarRastreio(raw: string): string | null {
  const c = raw.trim().toUpperCase().replace(/\s+/g, '');
  return /^[A-Z0-9]{8,30}$/.test(c) ? c : null;
}

/** Quem sai com a caixa: de 2 a 60 letras, com espaço, ponto, hífen ou apóstrofo entre elas. Retorna null quando inválido. */
export function normalizarEntregador(raw: unknown): string | null {
  const nome = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  return nome.length <= 60 && /^\p{L}[\p{L}\p{M} .'’-]*[\p{L}\p{M}.]$/u.test(nome) ? nome : null;
}

// ---------------------------------------------------------------- Volumes

/** Volume que uma ação de expedição vai alterar: o pedido inteiro (um volume) ou um pacote. */
interface Alvo {
  numero: number;
  multiplo: boolean;
  skus: string[];
  /** Unidades de cada SKU neste volume. */
  unidades: Record<string, number>;
  /** Registro gravável: conferência, fotos, liberação. Para pedido de um volume, é o próprio order.packing. */
  registro: Packing;
  /** Preenchido quando o pedido tem volumes. */
  pacote?: Package;
  /** Prefixo dos registros no histórico: "Volume 2 · " ou vazio. */
  rotulo: string;
}

type ResolucaoAlvo = { ok: true; alvo: Alvo } | { ok: false; resultado: Resultado };

function resolverAlvo(o: Order, volumeId?: string): ResolucaoAlvo {
  if (!o.packages?.length) {
    return { ok: true, alvo: { numero: 1, multiplo: false, skus: skusUnicos(o.items), unidades: unidadesDoPedido(o.items), registro: o.packing, rotulo: '' } };
  }
  if (!volumeId) return { ok: false, resultado: falha('Escolha o volume do pedido.') };
  const pacote = o.packages.find((p) => p.id === volumeId);
  if (!pacote) return { ok: false, resultado: falha('Volume não encontrado neste pedido.') };
  return {
    ok: true,
    alvo: {
      numero: pacote.numero,
      multiplo: true,
      skus: pacote.skus,
      unidades: unidadesDoVolume(o.items, pacote),
      registro: pacote,
      pacote,
      rotulo: `Volume ${pacote.numero} · `,
    },
  };
}

function rastreioDoAlvo(o: Order, alvo: Alvo): string | undefined {
  return alvo.pacote ? alvo.pacote.trackingCode : o.trackingCode;
}

function registroDoAlvo(o: Order, alvo: Alvo): RegistroVolume {
  return { ...alvo.registro, trackingCode: rastreioDoAlvo(o, alvo), semRastreio: !exigeRastreio(o) };
}

function gravarRastreioDoAlvo(o: Order, alvo: Alvo, codigo: string) {
  if (alvo.pacote) alvo.pacote.trackingCode = codigo;
  else o.trackingCode = codigo;
}

function etapaDoAlvo(o: Order, alvo: Alvo) {
  return etapaPendenteRegistro(alvo.skus, registroDoAlvo(o, alvo), o.needsProtection);
}

function todosLiberados(o: Order): boolean {
  return pacotesDoPedido(o).every((v) => v.released);
}

/** Rastreios dos volumes, na ordem do volume, sem repetir código: "AA..., BB...". */
function codigosDosVolumes(o: Order): string {
  const codigos = [...(o.packages ?? [])]
    .sort((a, b) => a.numero - b.numero)
    .map((p) => p.trackingCode)
    .filter((c): c is string => !!c);
  return Array.from(new Set(codigos)).join(', ');
}

/** Unidades de uma peça. O código sozinho vale pela linha inteira. */
export type UnidadesDaPeca = string | { sku: string; qty: number };

function lerUnidades(u: UnidadesDaPeca, doTotal: Record<string, number>): { sku: string; qty: number } {
  return typeof u === 'string' ? { sku: u, qty: doTotal[u] } : u;
}

/**
 * Divide o pedido em volumes. grupos[i] diz quantas unidades de cada peça vão no volume i+1; cada unidade vai em um só.
 * Só antes de qualquer conferência ou foto, com pagamento aprovado e a separação iniciada.
 */
export function definirVolumes(state: StoreState, orderId: string, grupos: UnidadesDaPeca[][], actor: string, now: Date): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const recusa = recusaDaAcao(o, 'dividir');
  if (recusa) return falha(recusa);
  if (o.packages?.length) return falha('O pedido já está dividido em volumes.');
  if (o.packing.checkedSkus.length || o.packing.checkedQtys || o.packing.photos.length) {
    return falha('Já há conferência ou fotos neste pedido. Divida o pedido antes de registrar.');
  }
  if (grupos.length < 2 || grupos.length > MAX_VOLUMES) return falha(`Informe de 2 a ${MAX_VOLUMES} volumes.`);
  if (grupos.some((g) => g.length === 0)) return falha('Cada volume precisa de pelo menos um item.');
  const doPedido = unidadesDoPedido(o.items);
  const validos = Object.keys(doPedido);
  const pedidas = grupos.flat().map((u) => lerUnidades(u, doPedido));
  const fora = pedidas.filter((u) => !validos.includes(u.sku));
  if (fora.length) return falha(`SKU fora deste pedido: ${fora.map((u) => u.sku).join(', ')}.`);
  if (pedidas.some((u) => !Number.isInteger(u.qty) || u.qty < 1)) return falha('Informe uma quantidade inteira, de pelo menos uma unidade, para cada item do volume.');
  const usadas = unidadesDoPedido(pedidas);
  const sobrando = validos.filter((sku) => usadas[sku] > doPedido[sku]);
  if (sobrando.length) return falha(`Há mais unidades nos volumes do que no pedido: ${sobrando.join(', ')}.`);
  const faltando = validos.filter((sku) => (usadas[sku] ?? 0) < doPedido[sku]);
  if (faltando.length) return falha(`Falta atribuir a um volume: ${faltando.join(', ')}.`);
  const qtysDos = grupos.map((g) => unidadesDoPedido(g.map((u) => lerUnidades(u, doPedido))));
  o.packages = qtysDos.map((qtys, i) => ({
    id: `vol-${i + 1}`,
    numero: i + 1,
    skus: Object.keys(qtys),
    qtys,
    checkedSkus: [],
    photos: [],
    released: false,
  }));
  // Rastreio de nível de pedido, anterior à divisão, não pode aparecer ao cliente: cada volume tem o seu.
  o.trackingCode = undefined;
  log(state, o, actor, `pedido dividido em ${grupos.length} volumes.`, now);
  return ok(`Pedido dividido em ${grupos.length} volumes.`);
}

// ---------------------------------------------------------------- Separação e cancelamento

export function iniciarSeparacao(state: StoreState, orderId: string, actor: string, now: Date): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const recusa = recusaDaAcao(o, 'iniciar');
  if (recusa) return falha(recusa);
  o.fulfillment = 'em_separacao';
  log(state, o, actor, 'separação iniciada.', now);
  return ok('Separação iniciada.');
}

/**
 * Cancela pedido ainda não pago. Pedido pago não se cancela: é estorno, pelo fluxo de pagamento.
 * A cobrança fica marcada como aberta até o provedor confirmar o encerramento (lib/services/cancelamento.ts).
 */
export function cancelarPedido(state: StoreState, orderId: string, motivo: string, actor: string, now: Date): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const erroMotivo = motivoValido(motivo);
  if (erroMotivo) return falha(erroMotivo);
  const recusa = recusaDaAcao(o, 'cancelar');
  if (recusa) return falha(recusa);
  const reservado = !!o.reservationExpiresAt;
  if (reservado) {
    const itens = o.items.map((i) => ({ productId: i.productId, variantId: i.sku, qty: i.qty }));
    state.products = releaseReservation(state.products, itens);
    o.reservationExpiresAt = undefined;
  }
  if (o.payment.status === 'pendente') {
    o.payment.status = 'expirado';
    if (o.payment.providerRef) o.chargeToClose = { ref: o.payment.providerRef };
  }
  o.fulfillment = 'cancelado';
  o.cancelledAt = now.toISOString();
  log(state, o, actor, `cancelado: ${motivo.trim()}.${reservado ? ' Reserva liberada.' : ''}`, now);
  return ok('Pedido cancelado.');
}

/** Reabre a separação de um pedido embalado, ou de um volume liberado e ainda não enviado. */
export function reabrirSeparacao(
  state: StoreState,
  orderId: string,
  motivo: string,
  actor: string,
  now: Date,
  volumeId?: string,
): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const erroMotivo = motivoValido(motivo);
  if (erroMotivo) return falha(erroMotivo);
  const recusa = recusaDaAcao(o, 'reabrir');
  if (recusa) return falha(recusa);
  const res = resolverAlvo(o, volumeId);
  if (!res.ok) return res.resultado;
  const alvo = res.alvo;
  if (alvo.pacote) {
    if (!alvo.pacote.released || alvo.pacote.shippedAt) {
      return falha('Só é possível reabrir um volume liberado e ainda não enviado.');
    }
    alvo.pacote.released = false;
    alvo.pacote.lastSavedAt = now.toISOString();
    if (o.fulfillment === 'embalado') o.fulfillment = 'em_separacao';
    log(state, o, actor, `${alvo.rotulo}separação reaberta: ${motivo.trim()}.`, now);
    return ok(`Volume ${alvo.numero} reaberto.`);
  }
  o.fulfillment = 'em_separacao';
  o.packing.released = false;
  o.packing.lastSavedAt = now.toISOString();
  log(state, o, actor, `separação reaberta: ${motivo.trim()}.`, now);
  return ok('Separação reaberta.');
}

/** Estado de edição do registro de expedição. Bloqueia qualquer alteração fora da separação. */
function bloqueioEdicao(o: Order, alvo: Alvo): Extract<Resultado, { ok: false }> | null {
  const recusa = recusaDaAcao(o, 'registrar');
  if (recusa) return falha(recusa);
  if (alvo.pacote?.shippedAt) return falha('Este volume já foi enviado.');
  if (alvo.registro.released) return falha('Este volume já foi liberado. Reabra o volume para alterar o registro.');
  return null;
}

/** Guarda quantas unidades de cada peça foram conferidas. A linha só conclui com todas; a peça ausente volta a zero. */
export function salvarConferencia(
  state: StoreState,
  orderId: string,
  contadas: UnidadesDaPeca[],
  actor: string,
  now: Date,
  volumeId?: string,
): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const res = resolverAlvo(o, volumeId);
  if (!res.ok) return res.resultado;
  const alvo = res.alvo;
  const bloqueio = bloqueioEdicao(o, alvo);
  if (bloqueio) return { ...bloqueio, etapa: 'conferencia' };
  const lidas = contadas.map((u) => lerUnidades(u, alvo.unidades));
  const onde = alvo.multiplo ? 'volume' : 'pedido';
  const fora = lidas.filter((u) => !alvo.skus.includes(u.sku));
  if (fora.length) return falha(`SKU fora deste ${onde}: ${fora.map((u) => u.sku).join(', ')}.`, 'conferencia');
  if (lidas.some((u) => !Number.isInteger(u.qty) || u.qty < 0 || u.qty > alvo.unidades[u.sku])) {
    return falha(`Conte de zero até a quantidade de cada peça neste ${onde}.`, 'conferencia');
  }
  const conferidas = new Map(lidas.map((u) => [u.sku, u.qty]));
  const parciais = [...conferidas].filter(([sku, qty]) => qty > 0 && qty < alvo.unidades[sku]);
  alvo.registro.checkedSkus = alvo.skus.filter((sku) => conferidas.get(sku) === alvo.unidades[sku]);
  alvo.registro.checkedQtys = parciais.length ? Object.fromEntries(parciais) : undefined;
  alvo.registro.lastSavedAt = now.toISOString();
  const soma = (n: Iterable<number>) => [...n].reduce((a, b) => a + b, 0);
  const total = soma(Object.values(alvo.unidades));
  log(state, o, actor, `${alvo.rotulo}conferência salva (${soma(conferidas.values())} de ${total} ${total === 1 ? 'unidade' : 'unidades'}).`, now);
  return ok('Conferência salva.');
}

/** A caixa precisa de proteção extra: a foto dela passa a ser obrigatória em todos os volumes que ainda não saíram. */
export function exigirProtecao(state: StoreState, orderId: string, actor: string, now: Date): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const recusa = recusaDaAcao(o, 'registrar');
  if (recusa) return falha(recusa, 'caixa_aberta');
  if (o.needsProtection) return falha('Este pedido já exige proteção na embalagem.', 'caixa_aberta');
  if (o.packages?.some((p) => p.released && !p.shippedAt)) {
    return falha('Há volume liberado sem a foto da proteção. Reabra esse volume antes de exigir a proteção.', 'caixa_aberta');
  }
  o.needsProtection = true;
  o.protectionAddedBy = actor;
  log(state, o, actor, 'proteção na embalagem passou a ser exigida.', now);
  return ok('Proteção exigida. A foto da proteção aplicada passou a ser obrigatória.');
}

/** Quem separa só desfaz a exigência ligada na separação. A que veio da peça é decisão da gestão. */
export function dispensarProtecao(state: StoreState, orderId: string, motivo: string, gestao: boolean, actor: string, now: Date): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const recusa = recusaDaAcao(o, 'registrar');
  if (recusa) return falha(recusa, 'caixa_aberta');
  if (!o.needsProtection) return falha('Este pedido não exige proteção na embalagem.', 'caixa_aberta');
  if (!o.protectionAddedBy && !gestao) return falha('A proteção é exigida por uma peça deste pedido. Só a gestão pode dispensar.', 'caixa_aberta');
  const erro = motivoValido(motivo);
  if (erro) return { ok: false, erro, etapa: 'caixa_aberta', erros: { motivo: erro } };
  o.needsProtection = false;
  o.protectionAddedBy = undefined;
  log(state, o, actor, `proteção na embalagem dispensada: ${motivo.trim()}.`, now);
  return ok('Proteção dispensada neste pedido.');
}

export interface FotoInput {
  step: 'fotos_produtos' | 'caixa_aberta' | 'caixa_fechada';
  sku?: string;
  tipo?: 'geral' | 'protecao';
  /** Volume da foto. Obrigatório quando o pedido tem volumes. */
  volumeId?: string;
  /**
   * Imagem comprimida (data URL, até 300 KB). Obrigatória quando a gravação de fotos está disponível:
   * sem ela a ação recusa, e foto sem imagem nunca libera volume.
   */
  dataUrl?: string;
}

/**
 * Registra uma foto no volume indicado. Cada etapa só aceita o que a anterior já permitiu.
 * Uma imagem diferente passa a ser a atual e a anterior fica guardada para a gestão; a mesma imagem de novo não gera registro.
 * Fora de produção (ou com BOSSA_PREVIEW=1) a imagem é guardada no estado da prévia. Em produção recusa.
 */
export function registrarFoto(
  state: StoreState,
  orderId: string,
  input: FotoInput,
  actor: string,
  now: Date,
  env: NodeJS.ProcessEnv = process.env,
): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  if (!fotosDisponiveis(env)) {
    return falha('O armazenamento de fotos ainda não está ligado neste ambiente. Nenhuma foto foi gravada.', input.step);
  }
  const res = resolverAlvo(o, input.volumeId);
  if (!res.ok) return res.resultado;
  const alvo = res.alvo;
  const bloqueio = bloqueioEdicao(o, alvo);
  if (bloqueio) return { ...bloqueio, etapa: input.step };
  if (!input.dataUrl) return falha('Foto não recebida. Tire a foto de novo.', input.step);
  const erroFoto = validarFotoDataUrl(input.dataUrl);
  if (erroFoto) return falha(erroFoto, input.step);
  const at = now.toISOString();
  const id = `ph-${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const fotos = alvo.registro.photos;
  let nova: PackingPhoto;
  let manter: PackingPhoto[];

  if (input.step === 'fotos_produtos') {
    const sku = input.sku ?? '';
    if (!alvo.skus.includes(sku)) return falha('Este produto não faz parte deste volume.', 'fotos_produtos');
    nova = { id, step: 'fotos_produtos', sku, label: `Produto ${sku}`, takenAt: at, by: actor, dataUrl: input.dataUrl };
    manter = fotos.filter((p) => !(p.step === 'fotos_produtos' && p.sku === sku));
  } else if (input.step === 'caixa_aberta') {
    const tipo = input.tipo;
    if (tipo !== 'geral' && tipo !== 'protecao') return falha('Escolha a foto geral ou a da proteção.', 'caixa_aberta');
    if (tipo === 'protecao' && !o.needsProtection) return falha('Este pedido não exige proteção.', 'caixa_aberta');
    if (tipo === 'geral') {
      const faltaConferencia = alvo.skus.filter((s) => !alvo.registro.checkedSkus.includes(s));
      if (faltaConferencia.length) return falha(`Conferência incompleta: ${faltaConferencia.join(', ')}.`, 'conferencia');
      const faltaFoto = alvo.skus.filter((s) => !fotos.some((p) => p.step === 'fotos_produtos' && p.sku === s));
      if (faltaFoto.length) return falha(`Faltam fotos de produto: ${faltaFoto.join(', ')}.`, 'fotos_produtos');
    } else if (!fotos.some((p) => p.step === 'caixa_aberta' && p.label === 'geral')) {
      return falha('Tire primeiro a foto geral da caixa aberta.', 'caixa_aberta');
    }
    nova = { id, step: 'caixa_aberta', label: tipo, takenAt: at, by: actor, dataUrl: input.dataUrl };
    manter = fotos.filter((p) => !(p.step === 'caixa_aberta' && p.label === tipo));
  } else {
    if (!fotos.some((p) => p.step === 'caixa_aberta' && p.label === 'geral')) {
      return falha('Tire a foto da caixa aberta antes do lacre.', 'caixa_aberta');
    }
    if (o.needsProtection && !fotos.some((p) => p.step === 'caixa_aberta' && p.label === 'protecao')) {
      return falha('Falta a foto da proteção aplicada.', 'caixa_aberta');
    }
    nova = { id, step: 'caixa_fechada', label: 'lacre', takenAt: at, by: actor, dataUrl: input.dataUrl };
    manter = fotos.filter((p) => p.step !== 'caixa_fechada');
  }

  // A mesma imagem para o mesmo lugar é a requisição repetida (resposta perdida, toque duplo): nada muda.
  const atual = fotos.find((p) => !manter.includes(p));
  if (atual?.dataUrl === nova.dataUrl) return ok('Esta foto já estava registrada.');

  alvo.registro.photos = [...manter, comVersaoAnterior(nova, atual)];
  alvo.registro.lastSavedAt = at;
  log(state, o, actor, `${alvo.rotulo}foto registrada: ${rotuloDaFoto(o, nova)}${atual ? ', nova versão' : ''}.`, now);
  return ok('Foto registrada.');
}

/** Código de rastreio separado da foto (etapa 4). Pode ser salvo antes da liberação. */
export function salvarRastreio(
  state: StoreState,
  orderId: string,
  codigo: string,
  actor: string,
  now: Date,
  volumeId?: string,
): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const recusa = recusaDaAcao(o, 'rastreio');
  if (recusa) return falha(recusa, 'caixa_fechada');
  if (!exigeRastreio(o)) return falha('A entrega é feita pela própria loja: não há código de rastreio a registrar.', 'caixa_fechada');
  const res = resolverAlvo(o, volumeId);
  if (!res.ok) return res.resultado;
  const alvo = res.alvo;
  const bloqueio = bloqueioEdicao(o, alvo);
  if (bloqueio) return { ...bloqueio, etapa: 'caixa_fechada' };
  const code = normalizarRastreio(codigo);
  if (!code) return falha('Informe o código de rastreio com 8 a 30 letras ou números.', 'caixa_fechada');
  gravarRastreioDoAlvo(o, alvo, code);
  alvo.registro.lastSavedAt = now.toISOString();
  log(state, o, actor, `${alvo.rotulo}código de rastreio registrado: ${code}.`, now);
  return ok('Código de rastreio salvo.');
}

/** Liberação: o servidor confere conferência, fotos obrigatórias, lacre e rastreio do volume. Não depende da tela. */
export function liberarExpedicao(state: StoreState, orderId: string, actor: string, now: Date, volumeId?: string): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const res = resolverAlvo(o, volumeId);
  if (!res.ok) return res.resultado;
  const alvo = res.alvo;
  if (alvo.registro.released) return falha(alvo.multiplo ? 'Este volume já foi liberado.' : 'A expedição já foi liberada.');
  const recusa = recusaDaAcao(o, 'liberar');
  if (recusa) return falha(recusa);
  const check = canReleaseVolume(o, alvo.skus, registroDoAlvo(o, alvo), o.needsProtection);
  if (!check.ok) {
    return falha(`Não é possível liberar: ${check.reasons.join(' ')}`, etapaDoAlvo(o, alvo)?.etapa);
  }
  alvo.registro.released = true;
  alvo.registro.lastSavedAt = now.toISOString();
  if (todosLiberados(o)) o.fulfillment = 'embalado';
  log(state, o, actor, `${alvo.rotulo}expedição liberada após conferência e fotos.`, now);
  if (alvo.multiplo && !todosLiberados(o)) {
    return ok(`Volume ${alvo.numero} liberado. Os demais volumes ainda precisam ser liberados.`);
  }
  return ok(`Expedição liberada. Agora é possível marcar como ${o.pickup ? 'disponível para retirada' : exigeRastreio(o) ? 'enviado' : 'saiu para entrega'}.`);
}

/**
 * A caixa saiu da loja: só com registro completo e saída confirmada. Com volumes, por volume. Na transportadora vale o
 * código de rastreio; na entrega da própria loja, o nome de quem saiu com ela, que não aparece para o cliente.
 */
export function marcarEnviado(
  state: StoreState,
  orderId: string,
  input: { postado: boolean; trackingCode?: string; entregador?: string; volumeId?: string },
  actor: string,
  now: Date,
): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const recusa = recusaDaAcao(o, 'enviar');
  if (recusa) return falha(recusa);
  const res = resolverAlvo(o, input.volumeId);
  if (!res.ok) return res.resultado;
  const alvo = res.alvo;
  if (!exigeRastreio(o)) return registrarSaidaParaEntrega(state, o, alvo, input, actor, now);
  if (!input.postado) return falha('Confirme que o pacote foi postado antes de avisar o cliente.');
  const code = normalizarRastreio(input.trackingCode ?? '');
  if (!code) return falha('Informe o código de rastreio com 8 a 30 letras ou números.', 'caixa_fechada');

  if (!alvo.pacote) {
    const check = canMarkShipped({ ...o, trackingCode: code });
    if (!check.ok) return falha(check.reason ?? 'Não é possível marcar como enviado.', etapaDoAlvo(o, alvo)?.etapa);
    o.trackingCode = code;
    o.fulfillment = 'enviado';
    log(state, o, actor, `marcado como enviado. Rastreio ${code}.`, now);
    prepararEmail(state, o, 'envio', now);
    return ok('Pedido marcado como enviado.');
  }

  const check = canMarkVolumeShipped(o, alvo.pacote, code);
  if (!check.ok) return falha(check.reason ?? 'Não é possível marcar como enviado.', etapaDoAlvo(o, alvo)?.etapa);
  alvo.pacote.trackingCode = code;
  alvo.pacote.shippedAt = now.toISOString();
  const todos = pacotesDoPedido(o).every((v) => v.enviado);
  if (todos) {
    o.fulfillment = 'enviado';
    o.trackingCode = codigosDosVolumes(o);
  }
  log(state, o, actor, `${alvo.rotulo}marcado como enviado. Rastreio ${code}.`, now);
  prepararEmail(state, o, 'envio', now, { volume: alvo.pacote });
  return ok(todos ? 'Pedido marcado como enviado. Todos os volumes foram postados.' : `Volume ${alvo.numero} marcado como enviado.`);
}

function registrarSaidaParaEntrega(
  state: StoreState,
  o: Order,
  alvo: Alvo,
  input: { postado: boolean; entregador?: string },
  actor: string,
  now: Date,
): Resultado {
  const check = alvo.pacote ? canMarkVolumeShipped(o, alvo.pacote, undefined) : canMarkShipped(o);
  if (!check.ok) return falha(check.reason ?? 'Não é possível registrar a saída.', etapaDoAlvo(o, alvo)?.etapa);
  const nome = normalizarEntregador(input.entregador);
  if (!nome) {
    const erro = 'Informe o nome de quem vai entregar, com 2 a 60 letras.';
    return { ok: false, erro, erros: { entregador: erro } };
  }
  if (!input.postado) return falha('Confirme que o pacote saiu com esta pessoa antes de avisar o cliente.');
  const at = now.toISOString();
  const courier = { name: nome, by: actor, at };
  if (alvo.pacote) Object.assign(alvo.pacote, { courier, shippedAt: at });
  else o.courier = courier;
  const todos = !alvo.pacote || pacotesDoPedido(o).every((v) => v.enviado);
  if (todos) o.fulfillment = 'enviado';
  log(state, o, actor, `${alvo.rotulo}saiu para entrega.`, now);
  log(state, o, actor, `${alvo.rotulo}quem entrega: ${nome}.`, now, true);
  prepararEmail(state, o, 'envio', now, { volume: alvo.pacote });
  if (!alvo.pacote) return ok('Saída para entrega registrada.');
  return ok(todos ? 'Saída para entrega registrada. Todos os volumes saíram.' : `Saída do volume ${alvo.numero} registrada.`);
}

/** Retirada: a peça separada e conferida está pronta para a pessoa buscar. Usa o mesmo passo do envio. */
export function marcarDisponivelParaRetirada(state: StoreState, orderId: string, actor: string, now: Date): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const recusa = recusaDaAcao(o, 'disponivel');
  if (recusa) return falha(recusa);
  o.fulfillment = 'enviado';
  log(state, o, actor, 'marcado como disponível para retirada.', now);
  prepararEmail(state, o, 'envio', now);
  return ok('Pedido marcado como disponível para retirada.');
}

export function marcarEntregue(state: StoreState, orderId: string, actor: string, now: Date): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  const recusa = recusaDaAcao(o, 'entregar');
  if (recusa) return falha(recusa);
  o.fulfillment = 'entregue';
  prepararEmail(state, o, 'entrega', now);
  if (o.pickup) {
    log(state, o, actor, 'marcado como retirado.', now);
    return ok('Retirada registrada.');
  }
  log(state, o, actor, 'marcado como entregue.', now);
  return ok('Pedido marcado como entregue.');
}

/**
 * Entrega o original de uma foto e registra quem abriu, na mesma escrita: não há abertura sem registro.
 * A expedição vê só a foto atual; as versões anteriores são da gestão. Sem função ou sem foto, devolve null.
 */
export function abrirOriginal(
  state: StoreState,
  orderId: string,
  fotoId: string,
  usuario: { id: string; name: string; roles: Role[] },
  de: string | null,
  now: Date,
): string | null {
  const gestao = usuario.roles.includes('gestao');
  if (!gestao && !usuario.roles.includes('expedicao')) return null;
  const o = orderOf(state, orderId);
  const achada = o && acharOriginal(o, fotoId);
  if (!achada?.dataUrl || (achada.anterior && !gestao)) return null;
  (state.photoAccesses ??= []).push({
    orderId,
    photoId: fotoId,
    photo: achada.nome,
    userId: usuario.id,
    actor: usuario.name,
    at: now.toISOString(),
    from: origemDoAcesso(de, achada.anterior),
  });
  return achada.dataUrl;
}

/** Consulta do registro de expedição (etapa 6) ou do relatório: só fica registrada, sem alterar o pedido. */
export function registrarConsultaExpedicao(state: StoreState, orderId: string, actor: string, now: Date, oQue: 'registro' | 'relatorio' = 'registro'): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  state.audit.push({ at: now.toISOString(), actor, area: 'pedidos', text: `Pedido #${o.number}: ${oQue === 'relatorio' ? 'relatório' : 'registro'} de expedição consultado.` });
  return ok('Consulta registrada.');
}

/** Unidades de cada SKU que continuam na loja, descontadas as dos volumes já enviados. */
function unidadesQueNaoSairam(o: Order): Record<string, number> {
  const restam = unidadesDoPedido(o.items);
  for (const p of o.packages ?? []) {
    if (p.shippedAt) for (const [sku, qty] of Object.entries(unidadesDoVolume(o.items, p))) restam[sku] -= qty;
  }
  return Object.fromEntries(Object.entries(restam).filter(([, qty]) => qty > 0));
}

export type DecisaoConciliacao = 'liberar' | 'estornar';

/**
 * Resolve um pagamento em conciliação (guia, página 14). 'liberar': com estoque disponível, baixa e libera a expedição.
 * 'estornar': registra o estorno, devolve o estoque baixado e encerra o pedido. Motivo e histórico são obrigatórios.
 */
export function resolverConciliacao(
  state: StoreState,
  orderId: string,
  decisao: DecisaoConciliacao,
  motivo: string,
  actor: string,
  now: Date,
): Resultado {
  const o = orderOf(state, orderId);
  if (!o) return falha('Pedido não encontrado.');
  if (!o.reconciliationNeeded) return falha('Este pedido não está em conciliação.');
  if (recebimentoEmAberto(o)) return falha('Decida em Pagamento com valor diferente: aceitar o valor recebido ou devolver e cancelar.');
  const erroMotivo = motivoValido(motivo);
  if (erroMotivo) return falha(erroMotivo);
  const items = o.items.map((i) => ({ productId: i.productId, variantId: i.sku, qty: i.qty }));

  if (decisao === 'liberar') {
    if (o.payment.status !== 'aprovado') return falha('Só é possível liberar pedido com pagamento aprovado.');
    if (o.fulfillment === 'cancelado') return falha('Pedido cancelado. Para encerrar, registre o estorno.');
    if (!o.stockConsumed) {
      if (shortagesFor(state.products, items).length > 0) {
        return falha('Não há estoque para liberar este pedido. Registre o estorno.');
      }
      state.products = consumeStock(state.products, items, false);
      o.stockConsumed = true;
    }
    o.reconciliationNeeded = false;
    if (pecaSaiu(o)) {
      log(state, o, actor, `conciliação concluída com o pedido já enviado. Motivo: ${motivo.trim()}.`, now, true);
      return ok('Conciliação concluída.');
    }
    log(state, o, actor, `conciliação resolvida: liberado para expedição. Motivo: ${motivo.trim()}.`, now);
    return ok('Conciliação resolvida. Pedido liberado para expedição.');
  }

  // Pagamento já estornado no provedor (aviso após envio parcial) também chega aqui para fechar a conciliação.
  if (o.payment.status !== 'estornado' && !canTransitionPayment(o.payment.status, 'estornado')) {
    return falha('Só é possível estornar pagamento aprovado.');
  }
  if (pecaSaiu(o)) {
    return falha('Pedido já enviado: a devolução é tratada fora do painel.');
  }
  if (o.stockConsumed) {
    // Unidades de volume já enviado não voltam ao estoque: só repõe o que não saiu.
    const reposicao = Object.entries(unidadesQueNaoSairam(o)).map(([sku, qty]) => ({ ...items.find((i) => i.variantId === sku)!, qty }));
    if (reposicao.length) state.products = restock(state.products, reposicao);
    o.stockConsumed = false;
  }
  anotarRestante(o, { id: `conciliacao-${now.getTime()}`, reason: motivo.trim(), actor, at: now.toISOString() });
  o.payment.status = 'estornado';
  o.fulfillment = 'cancelado';
  o.reconciliationNeeded = false;
  prepararEmailsDeDevolucao(state, o, now);
  log(state, o, actor, `conciliação resolvida com estorno. Motivo: ${motivo.trim()}. O reembolso é feito no painel do provedor.`, now);
  return ok('Conciliação resolvida com estorno registrado.');
}
