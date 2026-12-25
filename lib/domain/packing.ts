// Registro de expedição: conferência, fotos obrigatórias, lacre e rastreio por volume. Validado no servidor.
// Pedido com um volume usa order.packing e order.trackingCode. Pedido com mais de um volume usa order.packages,
// e cada volume tem conferência, fotos, lacre e rastreio próprios.
import type { Courier, Order, OrderItem, Package, Packing, PackingPhoto, PackingStepKey, Product } from '@/lib/data/types';
import { expedicaoRetida } from './contestacao';
import { canStartFulfillment, RETIDA } from './orders';
import { exigeRastreio } from './shipping';

/** Limite da foto comprimida, depois da conversão para bytes. */
export const MAX_FOTO_BYTES = 300 * 1024;

const PREFIXO_FOTO = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

export interface PackingCheck {
  complete: boolean;
  missing: string[];
}

/** Registro de um volume (ou do pedido, quando há um volume só). */
export type RegistroVolume = Pick<Packing, 'checkedSkus' | 'photos' | 'released'> & {
  trackingCode?: string;
  /** Retirada ou entrega da própria loja: não há postagem, então não há código a registrar. */
  semRastreio?: boolean;
};

export function skusUnicos(items: { sku: string }[]): string[] {
  return Array.from(new Set(items.map((i) => i.sku)));
}

/** Unidades de cada SKU no pedido inteiro. */
export function unidadesDoPedido(items: Pick<OrderItem, 'sku' | 'qty'>[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const i of items) total[i.sku] = (total[i.sku] ?? 0) + i.qty;
  return total;
}

/** Unidades de cada SKU em um volume. */
export function unidadesDoVolume(items: Pick<OrderItem, 'sku' | 'qty'>[], volume: Pick<Package, 'skus' | 'qtys'>): Record<string, number> {
  const total = unidadesDoPedido(items);
  return Object.fromEntries(volume.skus.map((sku) => [sku, volume.qtys?.[sku] ?? total[sku] ?? 0]));
}

/** Itens de um volume, um por SKU, com a quantidade que vai nele. */
export function itensDoVolume(items: OrderItem[], volume: Pick<Package, 'skus' | 'qtys'>): OrderItem[] {
  const unidades = unidadesDoVolume(items, volume);
  return skusUnicos(items).filter((sku) => unidades[sku]).map((sku) => ({ ...items.find((i) => i.sku === sku)!, qty: unidades[sku] }));
}

/**
 * Itens que ainda estavam na loja, com as unidades que ficaram: as dos volumes já enviados foram embora, e a mesma peça
 * pode estar em dois volumes. Fora daqui, o pedido inteiro saiu ou não (pecaSaiu).
 */
export function itensQueNaoSairam(o: Pick<Order, 'items' | 'packages'>): OrderItem[] {
  const sairam: Record<string, number> = {};
  for (const p of o.packages ?? []) {
    if (p.shippedAt) for (const [sku, qty] of Object.entries(unidadesDoVolume(o.items, p))) sairam[sku] = (sairam[sku] ?? 0) + qty;
  }
  return o.items.flatMap((i) => {
    const foram = Math.min(i.qty, sairam[i.sku] ?? 0);
    sairam[i.sku] = (sairam[i.sku] ?? 0) - foram;
    return i.qty > foram ? [{ ...i, qty: i.qty - foram }] : [];
  });
}

/** O pedido nasce exigindo proteção quando alguma peça dele exige. */
export function exigeProtecao(items: { productId: string }[], products: Pick<Product, 'id' | 'needsProtection'>[]): boolean {
  return items.some((i) => products.find((p) => p.id === i.productId)?.needsProtection);
}

/** Tamanho aproximado, em bytes, do conteúdo binário de uma data URL base64. */
export function bytesDoDataUrl(dataUrl: string): number {
  const corpo = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const padding = corpo.endsWith('==') ? 2 : corpo.endsWith('=') ? 1 : 0;
  return Math.floor((corpo.length * 3) / 4) - padding;
}

type TipoFoto = 'jpeg' | 'png' | 'webp';

/**
 * Confere os primeiros bytes do arquivo com o formato declarado: JPEG FF D8 FF; PNG 89 50 4E 47 0D 0A 1A 0A;
 * WebP 'RIFF' + tamanho + 'WEBP'. Decodifica só a cabeça (16 caracteres de base64 = 12 bytes).
 */
function assinaturaCompativel(tipo: TipoFoto, base64: string): boolean {
  let cabeca: number[];
  try {
    cabeca = Array.from(atob(base64.slice(0, 16)), (c) => c.charCodeAt(0));
  } catch {
    return false;
  }
  const comeca = (assinatura: number[], deslocamento = 0) => assinatura.every((b, i) => cabeca[deslocamento + i] === b);
  if (tipo === 'jpeg') return comeca([0xff, 0xd8, 0xff]);
  if (tipo === 'png') return comeca([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return comeca([0x52, 0x49, 0x46, 0x46]) && comeca([0x57, 0x45, 0x42, 0x50], 8);
}

/**
 * Foto aceita: JPEG, PNG ou WebP em data URL, com a assinatura do formato declarado e até 300 KB.
 * Retorna a mensagem de erro, ou null.
 */
export function validarFotoDataUrl(dataUrl: string): string | null {
  const casa = PREFIXO_FOTO.exec(dataUrl);
  if (!casa || !assinaturaCompativel(casa[1] as TipoFoto, casa[2])) {
    return 'A foto precisa ser uma imagem JPEG, PNG ou WebP.';
  }
  if (bytesDoDataUrl(dataUrl) > MAX_FOTO_BYTES) return 'A foto passa de 300 KB mesmo comprimida. Tire outra captura.';
  return null;
}

/** Lista o que falta para liberar um registro. Não altera o pedido. */
export function evaluateRegistro(skus: string[], reg: RegistroVolume, needsProtection: boolean): PackingCheck {
  const missing: string[] = [];
  for (const sku of skus) {
    if (!reg.checkedSkus.includes(sku)) missing.push(`Conferir o item ${sku}`);
  }
  for (const sku of skus) {
    if (!reg.photos.some((p: PackingPhoto) => p.step === 'fotos_produtos' && p.sku === sku)) missing.push(`Foto do produto ${sku}`);
  }
  if (!reg.photos.some((p) => p.step === 'caixa_aberta' && p.label === 'geral')) {
    missing.push('Foto da caixa aberta com todos os produtos');
  }
  if (needsProtection && !reg.photos.some((p) => p.step === 'caixa_aberta' && p.label === 'protecao')) {
    missing.push('Foto da proteção aplicada');
  }
  if (!reg.photos.some((p) => p.step === 'caixa_fechada')) missing.push('Foto da caixa fechada com o lacre');
  if (!reg.semRastreio && !reg.trackingCode?.trim()) missing.push('Código de rastreio da caixa, separado da foto');
  return { complete: missing.length === 0, missing };
}

/** Pedido com um volume: lista o que falta. */
export function evaluatePacking(order: Pick<Order, 'items' | 'packing' | 'needsProtection' | 'trackingCode' | 'pickup' | 'carrier'>): PackingCheck {
  return evaluateRegistro(skusUnicos(order.items), registroDoPedido(order), order.needsProtection);
}

function registroDoPedido(o: Pick<Order, 'packing' | 'trackingCode' | 'pickup' | 'carrier'>): RegistroVolume {
  return { ...o.packing, trackingCode: o.trackingCode, semRastreio: !exigeRastreio(o) };
}

type PortaoPedido = Pick<Order, 'payment' | 'fulfillment' | 'reconciliationNeeded'>;

function motivosPortao(o: PortaoPedido): string[] {
  const reasons: string[] = [];
  if (o.payment.status !== 'aprovado') reasons.push('Pagamento não aprovado.');
  if (o.reconciliationNeeded) reasons.push('Conciliação pendente.');
  if (o.fulfillment !== 'em_separacao' && o.fulfillment !== 'embalado') reasons.push('O pedido não está em separação.');
  return reasons;
}

/** Liberação de um volume: pagamento, conciliação, situação do pedido e registro completo (com lacre e rastreio). */
export function canReleaseVolume(
  o: PortaoPedido,
  skus: string[],
  reg: RegistroVolume,
  needsProtection: boolean,
): { ok: boolean; reasons: string[] } {
  const reasons = motivosPortao(o);
  const check = evaluateRegistro(skus, reg, needsProtection);
  if (!check.complete) reasons.push(...check.missing);
  return { ok: reasons.length === 0, reasons };
}

/** Pedido com um volume: liberação pelo registro em order.packing. */
export function canReleasePacking(
  order: Pick<Order, 'items' | 'packing' | 'needsProtection' | 'fulfillment' | 'payment' | 'reconciliationNeeded' | 'trackingCode' | 'pickup' | 'carrier'>,
): { ok: boolean; reasons: string[] } {
  return canReleaseVolume(order, skusUnicos(order.items), registroDoPedido(order), order.needsProtection);
}

/** Marcar a saída (pedido com um volume): só depois de liberado e, com transportadora, com o código de rastreio. */
export function canMarkShipped(order: Pick<Order, 'packing' | 'trackingCode' | 'fulfillment' | 'pickup' | 'carrier'>): {
  ok: boolean;
  reason?: string;
} {
  if (order.fulfillment !== 'embalado') return { ok: false, reason: 'Libere a expedição antes de marcar como enviado.' };
  if (!order.packing.released) return { ok: false, reason: 'A expedição ainda não foi liberada.' };
  if (exigeRastreio(order) && !order.trackingCode?.trim()) return { ok: false, reason: 'Informe o código de rastreio após a postagem real.' };
  return { ok: true };
}

/** Marcar a saída de um volume: pagamento aprovado e sem retenção, volume liberado, não enviado e, com transportadora, com rastreio. */
export function canMarkVolumeShipped(
  o: Pick<Order, 'fulfillment' | 'payment' | 'reconciliationNeeded' | 'disputes' | 'pickup' | 'carrier'>,
  volume: Pick<Package, 'released' | 'shippedAt'>,
  trackingCode: string | undefined,
): { ok: boolean; reason?: string } {
  if (o.fulfillment !== 'em_separacao' && o.fulfillment !== 'embalado') {
    return { ok: false, reason: 'O pedido não está em separação nem embalado.' };
  }
  if (expedicaoRetida(o)) return { ok: false, reason: RETIDA };
  const portao = canStartFulfillment(o);
  if (!portao.ok) return portao;
  if (!volume.released) return { ok: false, reason: `Libere este volume antes de ${exigeRastreio(o) ? 'marcar como enviado' : 'registrar a saída para entrega'}.` };
  if (volume.shippedAt) return { ok: false, reason: 'Este volume já foi marcado como enviado.' };
  if (exigeRastreio(o) && !trackingCode?.trim()) return { ok: false, reason: 'Informe o código de rastreio após a postagem real.' };
  return { ok: true };
}

/** Volume tal como a tela e as regras o leem. Pedido sem packages vira um volume ('principal'). */
export interface PacoteVista {
  id: string;
  numero: number;
  /** true quando o pedido tem mais de um volume. */
  multiplo: boolean;
  skus: string[];
  /** Unidades de cada SKU neste volume, e quantas delas já foram conferidas. */
  unidades: Record<string, number>;
  conferidas: Record<string, number>;
  checkedSkus: string[];
  photos: PackingPhoto[];
  released: boolean;
  enviado: boolean;
  trackingCode?: string;
  courier?: Courier;
  lastSavedAt?: string;
}

function contagem(unidades: Record<string, number>, reg: Pick<Packing, 'checkedSkus' | 'checkedQtys'>) {
  const conferidas = Object.fromEntries(
    Object.entries(unidades).map(([sku, qty]) => [sku, reg.checkedSkus.includes(sku) ? qty : reg.checkedQtys?.[sku] ?? 0]),
  );
  return { unidades, conferidas };
}

export function pacotesDoPedido(
  o: Pick<Order, 'items' | 'packing' | 'packages' | 'trackingCode' | 'courier' | 'fulfillment'>,
): PacoteVista[] {
  if (!o.packages?.length) {
    return [
      {
        id: 'principal',
        numero: 1,
        multiplo: false,
        skus: skusUnicos(o.items),
        ...contagem(unidadesDoPedido(o.items), o.packing),
        checkedSkus: o.packing.checkedSkus,
        photos: o.packing.photos,
        released: o.packing.released,
        enviado: o.fulfillment === 'enviado' || o.fulfillment === 'entregue',
        trackingCode: o.trackingCode,
        courier: o.courier,
        lastSavedAt: o.packing.lastSavedAt,
      },
    ];
  }
  return o.packages.map((p) => ({
    id: p.id,
    numero: p.numero,
    multiplo: true,
    skus: p.skus,
    ...contagem(unidadesDoVolume(o.items, p), p),
    checkedSkus: p.checkedSkus,
    photos: p.photos,
    released: p.released,
    enviado: !!p.shippedAt,
    trackingCode: p.trackingCode,
    courier: p.courier,
    lastSavedAt: p.lastSavedAt,
  }));
}

/** Primeira etapa (1 a 4) que ainda falta em um volume. Null quando ele está pronto para liberar. */
export function etapaPendenteRegistro(
  skus: string[],
  reg: RegistroVolume,
  needsProtection: boolean,
): { etapa: PackingStepKey; rotulo: string } | null {
  if (skus.some((s) => !reg.checkedSkus.includes(s))) return { etapa: 'conferencia', rotulo: '1 · Conferência por SKU' };
  if (skus.some((s) => !reg.photos.some((p) => p.step === 'fotos_produtos' && p.sku === s))) {
    return { etapa: 'fotos_produtos', rotulo: '2 · Fotos dos produtos' };
  }
  const geral = reg.photos.some((p) => p.step === 'caixa_aberta' && p.label === 'geral');
  const protecao = reg.photos.some((p) => p.step === 'caixa_aberta' && p.label === 'protecao');
  if (!geral || (needsProtection && !protecao)) return { etapa: 'caixa_aberta', rotulo: '3 · Caixa aberta' };
  if (!reg.photos.some((p) => p.step === 'caixa_fechada') || (!reg.semRastreio && !reg.trackingCode?.trim())) {
    return { etapa: 'caixa_fechada', rotulo: reg.semRastreio ? '4 · Caixa fechada e lacre' : '4 · Caixa fechada, lacre e rastreio' };
  }
  return null;
}
