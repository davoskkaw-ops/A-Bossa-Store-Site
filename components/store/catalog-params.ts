// Filtros do catálogo na URL (?categoria=, ?tamanho=, ...). Funções puras e testáveis.
import type { Department, Product } from '@/lib/data/types';
import { filterCatalog, type CatalogFilters, type SortKey } from '@/lib/domain/catalog';
import { PRICE_BANDS, sortSizes, type PriceBandId } from './labels';

type RawParams = Record<string, string | string[] | undefined>;

export interface CatalogQuery {
  q: string;
  categoria: string[];
  tamanho: string[];
  cor: string[];
  volume: string[];
  preco: PriceBandId | null;
  disponivel: boolean;
  ordem: SortKey;
}

export type FilterKey = 'categoria' | 'tamanho' | 'cor' | 'volume' | 'preco' | 'disponivel' | 'q';

export const DEFAULT_QUERY: CatalogQuery = {
  q: '',
  categoria: [],
  tamanho: [],
  cor: [],
  volume: [],
  preco: null,
  disponivel: false,
  ordem: 'relevancia',
};

const SORTS: SortKey[] = ['relevancia', 'novidades', 'preco-asc', 'preco-desc'];

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

function list(value: string | string[] | undefined): string[] {
  const raw = Array.isArray(value) ? value : value ? [value] : [];
  const clean = raw.map((x) => x.trim()).filter((x) => x.length > 0 && x.length <= 40);
  return Array.from(new Set(clean)).slice(0, 20);
}

/** Lê os parâmetros da URL. Valores desconhecidos são ignorados. */
export function readCatalogQuery(raw: RawParams): CatalogQuery {
  const band = PRICE_BANDS.find((b) => b.id === first(raw.preco));
  const ordem = first(raw.ordem) as SortKey;
  return {
    q: first(raw.q).trim().slice(0, 80),
    categoria: list(raw.categoria),
    tamanho: list(raw.tamanho),
    cor: list(raw.cor),
    volume: list(raw.volume),
    preco: band ? band.id : null,
    disponivel: first(raw.disponivel) === '1',
    ordem: SORTS.includes(ordem) ? ordem : 'relevancia',
  };
}

export function toCatalogFilters(q: CatalogQuery, department?: Department | 'novidades'): CatalogFilters {
  const band = PRICE_BANDS.find((b) => b.id === q.preco);
  return {
    department,
    query: q.q || undefined,
    categories: q.categoria.length ? q.categoria : undefined,
    sizes: q.tamanho.length ? q.tamanho : undefined,
    colors: q.cor.length ? q.cor : undefined,
    volumes: q.volume.length ? q.volume : undefined,
    minCents: band?.minCents,
    maxCents: band?.maxCents,
    inStockOnly: q.disponivel || undefined,
    sort: q.ordem,
  };
}

/** Monta o endereço do catálogo com os filtros ativos. */
export function catalogHref(base: string, q: CatalogQuery): string {
  const sp = new URLSearchParams();
  if (q.q) sp.set('q', q.q);
  for (const c of q.categoria) sp.append('categoria', c);
  for (const t of q.tamanho) sp.append('tamanho', t);
  for (const c of q.cor) sp.append('cor', c);
  for (const v of q.volume) sp.append('volume', v);
  if (q.preco) sp.set('preco', q.preco);
  if (q.disponivel) sp.set('disponivel', '1');
  if (q.ordem !== 'relevancia') sp.set('ordem', q.ordem);
  const s = sp.toString();
  return s ? `${base}?${s}` : base;
}

/** Remove um filtro (ou um valor dele). Sem valor, remove todos os valores daquele filtro. */
export function removeFilter(q: CatalogQuery, key: FilterKey, value?: string): CatalogQuery {
  switch (key) {
    case 'categoria':
      return { ...q, categoria: value === undefined ? [] : q.categoria.filter((x) => x !== value) };
    case 'tamanho':
      return { ...q, tamanho: value === undefined ? [] : q.tamanho.filter((x) => x !== value) };
    case 'cor':
      return { ...q, cor: value === undefined ? [] : q.cor.filter((x) => x !== value) };
    case 'volume':
      return { ...q, volume: value === undefined ? [] : q.volume.filter((x) => x !== value) };
    case 'preco':
      return { ...q, preco: null };
    case 'disponivel':
      return { ...q, disponivel: false };
    case 'q':
      return { ...q, q: '' };
  }
}

/** Limpa todos os filtros. Mantém o termo da busca, se houver. */
export function clearFilters(q: CatalogQuery): CatalogQuery {
  return { ...DEFAULT_QUERY, q: q.q };
}

export function activeFilterCount(q: CatalogQuery): number {
  return (
    q.categoria.length +
    q.tamanho.length +
    q.cor.length +
    q.volume.length +
    (q.preco ? 1 : 0) +
    (q.disponivel ? 1 : 0)
  );
}

export interface CatalogOptions {
  categories: string[];
  sizes: string[];
  colors: string[];
  volumes: string[];
}

function present(values: (string | undefined)[]): string[] {
  return Array.from(new Set(values.filter((x): x is string => typeof x === 'string' && x.length > 0)));
}

/** Opções de filtro que existem no escopo (departamento) atual. Não mostra opções sem peça. */
export function catalogOptions(products: Product[], department?: Department | 'novidades'): CatalogOptions {
  const scope = filterCatalog(products, { department });
  const variants = scope.flatMap((p) => p.variants);
  return {
    categories: Array.from(new Set(scope.map((p) => p.category))),
    sizes: sortSizes(present(variants.map((v) => v.size))),
    colors: present(variants.map((v) => v.color)).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    volumes: present(variants.map((v) => v.volume)),
  };
}
