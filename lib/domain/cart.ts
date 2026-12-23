// Sacola: regras puras de linhas e quantidades. A precificação fica em pricing.ts.

export interface CartLine {
  productId: string;
  variantId: string;
  qty: number;
}

export const MAX_QTY_PER_LINE = 10;

export function lineKey(line: Pick<CartLine, 'productId' | 'variantId'>): string {
  return `${line.productId}:${line.variantId}`;
}

/** Soma a quantidade da mesma variante e limita ao estoque disponível informado. */
export function addLine(
  lines: CartLine[],
  productId: string,
  variantId: string,
  qty: number,
  available: number,
): CartLine[] {
  const cap = Math.min(MAX_QTY_PER_LINE, Math.max(0, available));
  if (cap <= 0) return lines;
  const existing = lines.find((l) => l.productId === productId && l.variantId === variantId);
  if (existing) {
    const next = Math.min(cap, existing.qty + Math.max(1, qty));
    return lines.map((l) => (l === existing ? { ...l, qty: next } : l));
  }
  return [...lines, { productId, variantId, qty: Math.min(cap, Math.max(1, qty)) }];
}

export function setLineQty(
  lines: CartLine[],
  productId: string,
  variantId: string,
  qty: number,
  available: number,
): CartLine[] {
  const cap = Math.min(MAX_QTY_PER_LINE, Math.max(0, available));
  if (qty <= 0) return removeLine(lines, productId, variantId);
  return lines.map((l) =>
    l.productId === productId && l.variantId === variantId
      ? { ...l, qty: Math.min(cap || qty, qty) }
      : l,
  );
}

export function removeLine(lines: CartLine[], productId: string, variantId: string): CartLine[] {
  return lines.filter((l) => !(l.productId === productId && l.variantId === variantId));
}

/** Retira da sacola uma seleção temporária (ex.: troca de look) sem tocar nas demais linhas. */
export function removeLines(lines: CartLine[], keys: string[]): CartLine[] {
  const set = new Set(keys);
  return lines.filter((l) => !set.has(lineKey(l)));
}

export function totalQty(lines: CartLine[]): number {
  return lines.reduce((acc, l) => acc + l.qty, 0);
}
