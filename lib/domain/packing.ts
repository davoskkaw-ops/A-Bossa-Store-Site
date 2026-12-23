// Registro de expedição: conferência, fotos obrigatórias, lacre e rastreio por volume. Validado no servidor.
// Pedido com um volume usa order.packing e order.trackingCode. Pedido com mais de um volume usa order.packages,
// e cada volume tem conferência, fotos, lacre e rastreio próprios.
import type { Order, Package, Packing, PackingPhoto, PackingStepKey } from '@/lib/data/types';

/** Limite da foto comprimida, depois da conversão para bytes. */
export const MAX_FOTO_BYTES = 300 * 1024;

const PREFIXO_FOTO = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

export interface PackingCheck {
  complete: boolean;
  missing: string[];
}

/** Registro de um volume (ou do pedido, quando há um volume só). */
export type RegistroVolume = Pick<Packing, 'checkedSkus' | 'photos' | 'released'> & { trackingCode?: string };

export function skusUnicos(items: { sku: string }[]): string[] {
  return Array.from(new Set(items.map((i) => i.sku)));
}

/** Tamanho aproximado, em bytes, do conteúdo binário de uma data URL base64. */
export function bytesDoDataUrl(dataUrl: string): number {
  const corpo = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const padding = corpo.endsWith('==') ? 2 : corpo.endsWith('=') ? 1 : 0;
  return Math.floor((corpo.length * 3) / 4) - padding;
}

/** Foto aceita: JPEG, PNG ou WebP em data URL, com até 300 KB. Retorna a mensagem de erro, ou null. */
export function validarFotoDataUrl(dataUrl: string): string | null {
  if (!PREFIXO_FOTO.test(dataUrl)) return 'A foto precisa ser uma imagem JPEG, PNG ou WebP.';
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
  if (!reg.trackingCode?.trim()) missing.push('Código de rastreio da caixa, separado da foto');
  return { complete: missing.length === 0, missing };
}

/** Pedido com um volume: lista o que falta. */
export function evaluatePacking(order: Pick<Order, 'items' | 'packing' | 'needsProtection' | 'trackingCode'>): PackingCheck {
  return evaluateRegistro(skusUnicos(order.items), { ...order.packing, trackingCode: order.trackingCode }, order.needsProtection);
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
  order: Pick<Order, 'items' | 'packing' | 'needsProtection' | 'fulfillment' | 'payment' | 'reconciliationNeeded' | 'trackingCode'>,
): { ok: boolean; reasons: string[] } {
  return canReleaseVolume(order, skusUnicos(order.items), { ...order.packing, trackingCode: order.trackingCode }, order.needsProtection);
}

/** Marcar como enviado (pedido com um volume): só depois de liberado e com código de rastreio informado. */
export function canMarkShipped(order: Pick<Order, 'packing' | 'trackingCode' | 'fulfillment'>): {
  ok: boolean;
  reason?: string;
} {
  if (order.fulfillment !== 'embalado') return { ok: false, reason: 'Libere a expedição antes de marcar como enviado.' };
  if (!order.packing.released) return { ok: false, reason: 'A expedição ainda não foi liberada.' };
  if (!order.trackingCode?.trim()) return { ok: false, reason: 'Informe o código de rastreio após a postagem real.' };
  return { ok: true };
}

/** Marcar um volume como enviado: liberado, ainda não enviado e com código de rastreio informado. */
export function canMarkVolumeShipped(
  o: Pick<Order, 'fulfillment'>,
  volume: Pick<Package, 'released' | 'shippedAt'>,
  trackingCode: string | undefined,
): { ok: boolean; reason?: string } {
  if (o.fulfillment !== 'em_separacao' && o.fulfillment !== 'embalado') {
    return { ok: false, reason: 'O pedido não está em separação nem embalado.' };
  }
  if (!volume.released) return { ok: false, reason: 'Libere este volume antes de marcar como enviado.' };
  if (volume.shippedAt) return { ok: false, reason: 'Este volume já foi marcado como enviado.' };
  if (!trackingCode?.trim()) return { ok: false, reason: 'Informe o código de rastreio após a postagem real.' };
  return { ok: true };
}

/** Volume tal como a tela e as regras o leem. Pedido sem packages vira um volume ('principal'). */
export interface PacoteVista {
  id: string;
  numero: number;
  /** true quando o pedido tem mais de um volume. */
  multiplo: boolean;
  skus: string[];
  checkedSkus: string[];
  photos: PackingPhoto[];
  released: boolean;
  enviado: boolean;
  trackingCode?: string;
  lastSavedAt?: string;
}

export function pacotesDoPedido(
  o: Pick<Order, 'items' | 'packing' | 'packages' | 'trackingCode' | 'fulfillment'>,
): PacoteVista[] {
  if (!o.packages?.length) {
    return [
      {
        id: 'principal',
        numero: 1,
        multiplo: false,
        skus: skusUnicos(o.items),
        checkedSkus: o.packing.checkedSkus,
        photos: o.packing.photos,
        released: o.packing.released,
        enviado: o.fulfillment === 'enviado' || o.fulfillment === 'entregue',
        trackingCode: o.trackingCode,
        lastSavedAt: o.packing.lastSavedAt,
      },
    ];
  }
  return o.packages.map((p) => ({
    id: p.id,
    numero: p.numero,
    multiplo: true,
    skus: p.skus,
    checkedSkus: p.checkedSkus,
    photos: p.photos,
    released: p.released,
    enviado: !!p.shippedAt,
    trackingCode: p.trackingCode,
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
  if (!reg.photos.some((p) => p.step === 'caixa_fechada') || !reg.trackingCode?.trim()) {
    return { etapa: 'caixa_fechada', rotulo: '4 · Caixa fechada, lacre e rastreio' };
  }
  return null;
}
