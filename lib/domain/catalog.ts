// Busca, filtros e ordenação do catálogo. Sem dependências: roda no servidor e no cliente.
import type { Department, Product } from '@/lib/data/types';

export function normalizeText(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export type SortKey = 'relevancia' | 'novidades' | 'preco-asc' | 'preco-desc';

/** Público de uma peça: feminino, masculino ou unissex (sem recorte de departamento). */
export type Publico = 'feminino' | 'masculino' | 'unissex';
export const PUBLICOS: Publico[] = ['feminino', 'masculino', 'unissex'];

export interface CatalogFilters {
  department?: Department | 'novidades';
  query?: string;
  categories?: string[];
  publics?: Publico[];
  brands?: string[];
  sizes?: string[];
  colors?: string[];
  volumes?: string[];
  olfactoryFamilies?: string[];
  materials?: string[];
  /** Diâmetros em milímetros, como texto (valores vêm da URL). */
  diameters?: string[];
  minCents?: number;
  maxCents?: number;
  inStockOnly?: boolean;
  sort?: SortKey;
}

/** Campos usados pela busca. Produto e item da sacola (snapshot) atendem a este formato. */
export interface SearchableProduct {
  name: string;
  category: string;
  brand: string;
  tags: string[];
  description?: string;
  status?: string;
}

export function availableCount(p: Pick<Product, 'variants'>): number {
  return p.variants.reduce((acc, v) => acc + Math.max(0, v.stock - v.reserved), 0);
}

export function matchesDepartment(p: Product, department: CatalogFilters['department']): boolean {
  if (!department) return true;
  if (department === 'novidades') return p.isNew;
  if (department === 'complementos') return p.department === 'complementos';
  if (p.department === 'complementos') return false;
  return p.department === department || p.unisex;
}

/** Público: unissex entra em feminino e masculino; uma peça de departamento entra no próprio público. */
export function matchesPublico(p: Pick<Product, 'department' | 'unisex'>, publico: Publico): boolean {
  if (publico === 'unissex') return p.unisex;
  return p.unisex || p.department === publico;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + cost);
      prev = cur;
    }
  }
  return row[b.length];
}

function stem(term: string): string {
  if (term.endsWith('oes') && term.length > 4) return `${term.slice(0, -3)}ao`;
  if (term.endsWith('ais') && term.length > 4) return `${term.slice(0, -3)}al`;
  if (term.endsWith('s') && term.length > 3) return term.slice(0, -1);
  return term;
}

function closeEnough(term: string, candidate: string): boolean {
  if (!term || !candidate) return false;
  if (candidate.includes(term) || term.includes(candidate)) return true;
  const a = stem(term);
  const b = stem(candidate);
  if (a === b || candidate.includes(a) || b.includes(a)) return true;
  const limit = term.length <= 4 ? 1 : 2;
  return levenshtein(a, b) <= limit;
}

/** Correção sugerida, sem substituir a consulta. Ex.: "camiza" → "camisa". */
export function suggestedCorrection(products: SearchableProduct[], query: string): string | null {
  const q = normalizeText(query);
  if (q.length < 3) return null;
  const pool = new Set<string>();
  for (const p of products) {
    pool.add(normalizeText(p.category));
    pool.add(normalizeText(p.name));
    p.tags.forEach((t) => pool.add(normalizeText(t)));
    normalizeText(p.name)
      .split(/\s+/)
      .forEach((w) => pool.add(w));
  }
  let best: { term: string; dist: number } | null = null;
  for (const term of q.split(/\s+/)) {
    if (term.length < 3) continue;
    for (const candidate of pool) {
      if (!candidate || candidate === term) continue;
      const dist = levenshtein(stem(term), stem(candidate));
      const limit = term.length <= 4 ? 1 : 2;
      if (dist > 0 && dist <= limit && (!best || dist < best.dist)) best = { term: candidate, dist };
    }
  }
  return best?.term ?? null;
}

export function searchScore(p: SearchableProduct, query: string): number {
  const q = normalizeText(query);
  if (!q) return 0;
  const name = normalizeText(p.name);
  const category = normalizeText(p.category);
  const tags = p.tags.map(normalizeText);
  const brand = normalizeText(p.brand);
  const desc = normalizeText(p.description ?? '');
  const nameWords = name.split(/\s+/);
  let score = 0;
  for (const term of q.split(/\s+/)) {
    if (!term) continue;
    if (name.includes(term) || nameWords.some((w) => closeEnough(term, w))) score += 4;
    if (category.includes(term) || closeEnough(term, category) || tags.some((t) => t.includes(term) || closeEnough(term, t))) score += 3;
    if (brand.includes(term) || closeEnough(term, brand)) score += 2;
    if (desc.includes(term)) score += 1;
  }
  return score;
}

export function filterCatalog(products: Product[], f: CatalogFilters): Product[] {
  let list = products.filter((p) => p.status === 'publicado');
  list = list.filter((p) => matchesDepartment(p, f.department));

  if (f.query && normalizeText(f.query)) {
    list = list.map((p) => ({ p, s: searchScore(p, f.query!) })).filter((x) => x.s > 0).map((x) => x.p);
  }
  if (f.categories?.length) list = list.filter((p) => f.categories!.includes(p.category));
  if (f.publics?.length) list = list.filter((p) => f.publics!.some((pb) => matchesPublico(p, pb)));
  if (f.brands?.length) list = list.filter((p) => f.brands!.includes(p.brand));
  if (f.sizes?.length) list = list.filter((p) => p.variants.some((v) => v.size && f.sizes!.includes(v.size)));
  if (f.colors?.length) list = list.filter((p) => p.variants.some((v) => v.color && f.colors!.includes(v.color)));
  if (f.volumes?.length) list = list.filter((p) => p.variants.some((v) => v.volume && f.volumes!.includes(v.volume)));
  if (f.olfactoryFamilies?.length) {
    list = list.filter((p) => p.olfactoryFamily !== undefined && f.olfactoryFamilies!.includes(p.olfactoryFamily));
  }
  if (f.materials?.length) list = list.filter((p) => p.material !== undefined && f.materials!.includes(p.material));
  if (f.diameters?.length) {
    list = list.filter((p) => p.diameterMm !== undefined && f.diameters!.includes(String(p.diameterMm)));
  }
  if (f.minCents !== undefined) list = list.filter((p) => p.priceCents >= f.minCents!);
  if (f.maxCents !== undefined) list = list.filter((p) => p.priceCents <= f.maxCents!);
  if (f.inStockOnly) list = list.filter((p) => availableCount(p) > 0);

  const sort = f.sort ?? 'relevancia';
  const sorted = [...list];
  if (sort === 'preco-asc') sorted.sort((a, b) => a.priceCents - b.priceCents);
  else if (sort === 'preco-desc') sorted.sort((a, b) => b.priceCents - a.priceCents);
  else if (sort === 'novidades') sorted.sort((a, b) => Number(b.isNew) - Number(a.isNew) || b.createdAt.localeCompare(a.createdAt));
  else if (f.query) sorted.sort((a, b) => searchScore(b, f.query!) - searchScore(a, f.query!));
  return sorted;
}

/** Sugestões quando a busca volta vazia: categorias, marcas e tags próximas, sem inventar estoque. */
export function suggestionsFor(products: SearchableProduct[], query: string): string[] {
  const q = normalizeText(query);
  const pool = new Set<string>();
  for (const p of products.filter((x) => x.status === undefined || x.status === 'publicado')) {
    pool.add(p.category);
    pool.add(p.brand);
    p.tags.forEach((t) => pool.add(t));
  }
  return Array.from(pool)
    .filter((term) => {
      const n = normalizeText(term);
      return q.length >= 2 && (n.includes(q.slice(0, 2)) || q.includes(n));
    })
    .slice(0, 6);
}
