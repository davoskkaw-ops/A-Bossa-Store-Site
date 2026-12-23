// Estoque com reserva. Funções puras: recebem os produtos e devolvem os produtos atualizados.
import type { Product, Variant } from '@/lib/data/types';

export interface StockItem {
  productId: string;
  variantId: string;
  qty: number;
}

export function availableOf(variant: Pick<Variant, 'stock' | 'reserved'>): number {
  return Math.max(0, variant.stock - variant.reserved);
}

function mapVariant(
  products: Product[],
  item: StockItem,
  fn: (v: Variant) => Variant,
): Product[] {
  return products.map((p) =>
    p.id !== item.productId
      ? p
      : { ...p, variants: p.variants.map((v) => (v.sku === item.variantId ? fn(v) : v)) },
  );
}

export function findVariant(products: Product[], productId: string, variantId: string): Variant | undefined {
  return products.find((p) => p.id === productId)?.variants.find((v) => v.sku === variantId);
}

/** Verifica se todos os itens cabem no disponível. Não altera nada. */
export function shortagesFor(products: Product[], items: StockItem[]): StockItem[] {
  return items.filter((item) => {
    const v = findVariant(products, item.productId, item.variantId);
    return !v || availableOf(v) < item.qty;
  });
}

/** Reserva as quantidades. Falha sem mudança parcial se algum item não couber. */
export function reserveStock(
  products: Product[],
  items: StockItem[],
): { ok: true; products: Product[] } | { ok: false; shortages: StockItem[] } {
  const shortages = shortagesFor(products, items);
  if (shortages.length) return { ok: false, shortages };
  let next = products;
  for (const item of items) {
    next = mapVariant(next, item, (v) => ({ ...v, reserved: v.reserved + item.qty }));
  }
  return { ok: true, products: next };
}

/** Libera uma reserva (expirada, recusada ou cancelada). Nunca deixa reserva negativa. */
export function releaseReservation(products: Product[], items: StockItem[]): Product[] {
  let next = products;
  for (const item of items) {
    next = mapVariant(next, item, (v) => ({ ...v, reserved: Math.max(0, v.reserved - item.qty) }));
  }
  return next;
}

/** Baixa definitiva do estoque quando o pagamento é aprovado. Libera a reserva correspondente. */
export function consumeStock(products: Product[], items: StockItem[], fromReservation: boolean): Product[] {
  let next = products;
  for (const item of items) {
    next = mapVariant(next, item, (v) => ({
      ...v,
      stock: Math.max(0, v.stock - item.qty),
      reserved: fromReservation ? Math.max(0, v.reserved - item.qty) : v.reserved,
    }));
  }
  return next;
}

/** Devolve ao estoque físico (ex.: estorno depois de baixa). */
export function restock(products: Product[], items: StockItem[]): Product[] {
  let next = products;
  for (const item of items) {
    next = mapVariant(next, item, (v) => ({ ...v, stock: v.stock + item.qty }));
  }
  return next;
}
