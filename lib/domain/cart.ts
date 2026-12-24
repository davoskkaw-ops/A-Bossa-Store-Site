// Sacola: regras puras de linhas e quantidades. A precificação fica em pricing.ts.
import { formatBRL } from './money';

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
const MAX_LINES = 50;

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

/** Aviso junto do item: o mesmo texto na lateral e na página da sacola. */
export function avisoDePreco(change: PriceChange): string {
  return `Preço alterado: era ${formatBRL(change.fromCents)}, agora ${formatBRL(change.toCents)}.`;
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

/** Linhas aproveitáveis de um texto vindo de fora (navegador ou pedido): cada variante uma vez só, na maior quantidade. */
export function linhasValidas(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return [];
  const linhas = raw.flatMap((l: Partial<CartLine> | null): CartLine[] => {
    if (!l || typeof l.productId !== 'string' || typeof l.variantId !== 'string') return [];
    const { productId, variantId, qty, unitPriceCents } = l;
    if (!Number.isInteger(qty) || qty! < 1 || qty! > MAX_QTY_PER_LINE) return [];
    const preco = Number.isSafeInteger(unitPriceCents) && unitPriceCents! >= 0 ? { unitPriceCents } : {};
    return [{ productId, variantId, qty: qty!, ...preco }];
  });
  return mergeLines(linhas, []).slice(0, MAX_LINES);
}

/**
 * Une a sacola do navegador à sacola da conta: a mesma variante vira uma linha só, com a maior das duas
 * quantidades. Nunca soma: a mesma escolha feita em dois aparelhos não pode dobrar. A falta de estoque é avisada
 * na sacola, por isso nada é retirado aqui.
 */
export function mergeLines(local: readonly CartLine[], saved: readonly CartLine[]): CartLine[] {
  const porItem = new Map<string, CartLine>();
  for (const l of [...saved, ...local]) {
    const outra = porItem.get(lineKey(l));
    // O preço visto fica com o da conta, que veio antes: se mudou desde então, a sacola avisa.
    porItem.set(lineKey(l), outra ? { ...l, ...outra, qty: Math.max(outra.qty, l.qty) } : l);
  }
  return [...porItem.values()];
}
