// Sacola: regras puras de linhas e quantidades. A precificação fica em pricing.ts.

export interface CartLine {
  productId: string;
  variantId: string;
  qty: number;
  /** Preço unitário visto quando a peça entrou na sacola (centavos). Ausente em linhas antigas. */
  unitPriceCents?: number;
}

export interface PriceChange {
  productId: string;
  variantId: string;
  fromCents: number;
  toCents: number;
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
  unitPriceCents?: number,
): CartLine[] {
  const cap = Math.min(MAX_QTY_PER_LINE, Math.max(0, available));
  if (cap <= 0) return lines;
  const existing = lines.find((l) => l.productId === productId && l.variantId === variantId);
  if (existing) {
    const next = Math.min(cap, existing.qty + Math.max(1, qty));
    return lines.map((l) => (l === existing ? { ...l, qty: next } : l));
  }
  const line: CartLine = { productId, variantId, qty: Math.min(cap, Math.max(1, qty)) };
  if (unitPriceCents !== undefined) line.unitPriceCents = unitPriceCents;
  return [...lines, line];
}

/** Itens cujo preço atual é diferente do preço visto ao entrar na sacola. */
export function priceChanges(
  lines: CartLine[],
  currentPriceOf: (productId: string) => number | undefined,
): PriceChange[] {
  return lines.flatMap((l) => {
    const now = currentPriceOf(l.productId);
    if (l.unitPriceCents === undefined || now === undefined || now === l.unitPriceCents) return [];
    return [{ productId: l.productId, variantId: l.variantId, fromCents: l.unitPriceCents, toCents: now }];
  });
}

/** Aceita os preços atuais: a sacola passa a registrar o preço que a pessoa confirmou. */
export function acceptCurrentPrices(lines: CartLine[], currentPriceOf: (productId: string) => number | undefined): CartLine[] {
  return lines.map((l) => {
    const now = currentPriceOf(l.productId);
    return now === undefined ? l : { ...l, unitPriceCents: now };
  });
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

/** Mesmas variantes nas mesmas quantidades, em qualquer ordem. */
export function sameLines(a: readonly CartLine[], b: readonly CartLine[]): boolean {
  const somar = (lines: readonly CartLine[]) => {
    const porItem = new Map<string, number>();
    for (const l of lines) porItem.set(lineKey(l), (porItem.get(lineKey(l)) ?? 0) + l.qty);
    return porItem;
  };
  const x = somar(a);
  const y = somar(b);
  return x.size === y.size && [...x].every(([chave, qty]) => y.get(chave) === qty);
}

export function totalQty(lines: CartLine[]): number {
  return lines.reduce((acc, l) => acc + l.qty, 0);
}

/**
 * Une a sacola local à sacola salva da conta: soma quantidades da mesma variante,
 * com teto de estoque. Linhas sem estoque são descartadas. Não duplica linhas.
 */
export function mergeLines(
  local: CartLine[],
  saved: CartLine[],
  availableOf: (productId: string, variantId: string) => number,
): CartLine[] {
  let merged = [...saved];
  for (const line of local) {
    merged = addLine(merged, line.productId, line.variantId, line.qty, availableOf(line.productId, line.variantId));
  }
  return merged;
}
