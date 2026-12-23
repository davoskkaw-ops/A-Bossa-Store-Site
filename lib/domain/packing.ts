// Registro de expedição: conferência, fotos obrigatórias e liberação. Validado no servidor.
import type { Order, PackingPhoto } from '@/lib/data/types';

export interface PackingCheck {
  complete: boolean;
  missing: string[];
}

/** Lista o que falta para liberar a expedição. Não altera o pedido. */
export function evaluatePacking(order: Pick<Order, 'items' | 'packing' | 'needsProtection'>): PackingCheck {
  const missing: string[] = [];
  const skus = Array.from(new Set(order.items.map((i) => i.sku)));

  for (const sku of skus) {
    if (!order.packing.checkedSkus.includes(sku)) missing.push(`Conferir o item ${sku}`);
  }
  for (const sku of skus) {
    const has = order.packing.photos.some((p: PackingPhoto) => p.step === 'fotos_produtos' && p.sku === sku);
    if (!has) missing.push(`Foto do produto ${sku}`);
  }
  if (!order.packing.photos.some((p) => p.step === 'caixa_aberta' && p.label === 'geral')) {
    missing.push('Foto da caixa aberta com todos os produtos');
  }
  if (order.needsProtection && !order.packing.photos.some((p) => p.step === 'caixa_aberta' && p.label === 'protecao')) {
    missing.push('Foto da proteção aplicada');
  }
  if (!order.packing.photos.some((p) => p.step === 'caixa_fechada')) {
    missing.push('Foto da caixa fechada com o lacre');
  }
  return { complete: missing.length === 0, missing };
}

/** Liberação exige pedido embalado, pagamento aprovado e registro completo. */
export function canReleasePacking(
  order: Pick<Order, 'items' | 'packing' | 'needsProtection' | 'fulfillment' | 'payment' | 'reconciliationNeeded'>,
): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (order.payment.status !== 'aprovado') reasons.push('Pagamento não aprovado.');
  if (order.reconciliationNeeded) reasons.push('Conciliação pendente.');
  if (order.fulfillment !== 'em_separacao' && order.fulfillment !== 'embalado') {
    reasons.push('O pedido não está em separação.');
  }
  const check = evaluatePacking(order);
  if (!check.complete) reasons.push(...check.missing);
  return { ok: reasons.length === 0, reasons };
}

/** Marcar como enviado: só depois de liberado e com código de rastreio informado. */
export function canMarkShipped(order: Pick<Order, 'packing' | 'trackingCode' | 'fulfillment'>): {
  ok: boolean;
  reason?: string;
} {
  if (order.fulfillment !== 'embalado') return { ok: false, reason: 'Libere a expedição antes de marcar como enviado.' };
  if (!order.packing.released) return { ok: false, reason: 'A expedição ainda não foi liberada.' };
  if (!order.trackingCode?.trim()) return { ok: false, reason: 'Informe o código de rastreio após a postagem real.' };
  return { ok: true };
}
