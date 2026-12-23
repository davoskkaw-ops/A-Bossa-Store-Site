// Busca, filtros e ordenação do catálogo. Sem dependências: roda no servidor e no cliente.
import type { Department, Product } from '@/lib/data/types';

export function normalizeText(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export type SortKey = 'relevancia' | 'novidades' | 'preco-asc' | 'preco-desc';

export interface CatalogFilters {
  department?: Department | 'novidades';
  query?: string;
  categories?: string[];
  sizes?: string[];
  colors?: string[];
  volumes?: string[];
  minCents?: number;
  maxCents?: number;
  inStockOnly?: boolean;
  sort?: SortKey;
}

export function availableCount(p: Product): number {
  return p.variants.reduce((acc, v) => acc + Math.max(0, v.stock - v.reserved), 0);
}

export function matchesDepartment(p: Product, department: CatalogFilters['department']): boolean {
  if (!department) return true;
  if (department === 'novidades') return p.isNew;
  if (department === 'complementos') return p.department === 'complementos';
  if (p.department === 'complementos') return false;
  return p.department === department || p.unisex;
}

export function searchScore(p: Product, query: string): number {
  const q = normalizeText(query);
  if (!q) return 0;
  const name = normalizeText(p.name);
  const category = normalizeText(p.category);
  const tags = p.tags.map(normalizeText);
  const brand = normalizeText(p.brand);
  const desc = normalizeText(p.description);
  let score = 0;
  for (const term of q.split(/\s+/)) {
    if (!term) continue;
    if (name.includes(term)) score += 4;
    if (category.includes(term) || tags.some((t) => t.includes(term))) score += 3;
    if (brand.includes(term)) score += 2;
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
  if (f.sizes?.length) list = list.filter((p) => p.variants.some((v) => v.size && f.sizes!.includes(v.size)));
  if (f.colors?.length) list = list.filter((p) => p.variants.some((v) => v.color && f.colors!.includes(v.color)));
  if (f.volumes?.length) list = list.filter((p) => p.variants.some((v) => v.volume && f.volumes!.includes(v.volume)));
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

/** Sugestões quando a busca volta vazia: categorias e marcas próximas, sem inventar estoque. */
export function suggestionsFor(products: Product[], query: string): string[] {
  const q = normalizeText(query);
  const pool = new Set<string>();
  for (const p of products.filter((x) => x.status === 'publicado')) {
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
