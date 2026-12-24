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

// ------------------------------------------------------------ De quem é cada linha guardada neste navegador

/** Marca da linha posta sem conta. As demais levam o identificador da conta, que não revela nome nem e-mail. */
export const VISITANTE = 'visitante';

export interface LinhaGuardada extends CartLine {
  dono: string;
}

export interface SacolaGuardada {
  linhas: LinhaGuardada[];
  /** Conta em uso neste navegador, ou a que ficou com mudança pendente quando a sessão acabou. */
  conta?: string;
  /** Mudança que ainda não chegou à conta: "gravar" troca a sacola da conta por esta; "unir" junta as duas. */
  pendente?: 'gravar' | 'unir';
  /** A sessão da conta acabou: as linhas dela esperam aqui, fora da vista, até a mesma conta voltar. */
  semSessao?: boolean;
}

export const SACOLA_VAZIA: SacolaGuardada = { linhas: [] };

const marcar = (linhas: readonly CartLine[], dono: string): LinhaGuardada[] => linhas.map((l) => ({ ...l, dono }));

/** Linhas de um dono, sem a marca: é o que aparece na tela de quem está na conta, ou do visitante (null). */
export function linhasVisiveis(g: SacolaGuardada, conta: string | null): CartLine[] {
  return g.linhas.filter((l) => l.dono === (conta ?? VISITANTE)).map(({ dono: _dono, ...linha }) => linha);
}

/** Lê o que está no navegador. Linha sem marca, guardada por uma versão anterior, é da conta anotada ao lado dela. */
export function lerSacolaGuardada(linhas: unknown, anotacao: unknown): SacolaGuardada {
  const a = Object(anotacao) as { conta?: unknown; pendente?: unknown; semSessao?: unknown };
  const conta = typeof a.conta === 'string' ? a.conta : undefined;
  const lista = Array.isArray(linhas) ? linhas : [];
  const donoDe = (l: { dono?: unknown } | null) => (typeof l?.dono === 'string' ? l.dono : (conta ?? VISITANTE));
  const g: SacolaGuardada = {
    linhas: [...new Set(lista.map(donoDe))].flatMap((dono) => marcar(linhasValidas(lista.filter((l) => donoDe(l) === dono)), dono)),
  };
  if (!conta) return g;
  g.conta = conta;
  if (a.pendente) g.pendente = a.pendente === 'unir' ? 'unir' : 'gravar';
  if (a.semSessao) g.semSessao = true;
  return g;
}

/**
 * A pessoa entrou numa conta: passam para ela só as linhas de visitante e as que já eram dela e não tinham chegado ao
 * servidor. As de outra conta saem deste navegador (continuam guardadas na conta de quem as pôs).
 */
export function entrarNaConta(g: SacolaGuardada, conta: string): SacolaGuardada {
  const visitante = linhasVisiveis(g, null);
  const minhas = g.conta === conta ? linhasVisiveis(g, conta) : [];
  if (g.conta === conta && !g.semSessao && visitante.length === 0) {
    return { linhas: marcar(minhas, conta), conta, ...(g.pendente ? { pendente: g.pendente } : {}) };
  }
  return { linhas: marcar(mergeLines(visitante, g.pendente ? minhas : []), conta), conta, pendente: 'unir' };
}

/** A sessão acabou sem a pessoa sair. O que a conta já tem sai do navegador; o que não chegou a ela espera, com a marca. */
export function perderSessao(g: SacolaGuardada): SacolaGuardada {
  if (g.conta && g.pendente) return { ...g, pendente: 'unir', semSessao: true };
  return { linhas: marcar(linhasVisiveis(g, null), VISITANTE) };
}

/** Mudança feita nesta aba, em nome da conta ou de um visitante (null). As linhas dos outros donos ficam como estão. */
export function mudarSacola(g: SacolaGuardada, conta: string | null, linhas: readonly CartLine[]): SacolaGuardada {
  const dono = conta ?? VISITANTE;
  const nova = { ...g, linhas: [...marcar(linhas, dono), ...g.linhas.filter((l) => l.dono !== dono)] };
  if (!conta) return nova;
  return { ...nova, conta, pendente: g.conta === conta && g.pendente !== 'unir' ? 'gravar' : 'unir' };
}

/** A conta confirmou estas linhas: nada mais está pendente. */
export function sacolaConfirmada(g: SacolaGuardada, conta: string, linhas: readonly CartLine[]): SacolaGuardada {
  return { linhas: [...marcar(linhas, conta), ...g.linhas.filter((l) => l.dono === VISITANTE)], conta };
}
