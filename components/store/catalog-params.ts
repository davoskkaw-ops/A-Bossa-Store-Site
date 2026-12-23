// Filtros do catálogo na URL (?categoria=, ?tamanho=, ...). Funções puras e testáveis.
import type { Department, Product } from '@/lib/data/types';
import { filterCatalog, PUBLICOS, type CatalogFilters, type Publico, type SortKey } from '@/lib/domain/catalog';
import { PRICE_BANDS, sortSizes, type PriceBandId } from './labels';

type RawParams = Record<string, string | string[] | undefined>;

export interface CatalogQuery {
  q: string;
  categoria: string[];
  publico: Publico[];
  marca: string[];
  tamanho: string[];
  cor: string[];
  volume: string[];
  familia: string[];
  material: string[];
  diametro: string[];
  preco: PriceBandId | null;
  disponivel: boolean;
  ordem: SortKey;
}

export type FilterKey =
  | 'categoria'
  | 'publico'
  | 'marca'
  | 'tamanho'
  | 'cor'
  | 'volume'
  | 'familia'
  | 'material'
  | 'diametro'
  | 'preco'
  | 'disponivel'
  | 'q';

export const DEFAULT_QUERY: CatalogQuery = {
  q: '',
  categoria: [],
  publico: [],
  marca: [],
  tamanho: [],
  cor: [],
  volume: [],
  familia: [],
  material: [],
  diametro: [],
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

function publicos(value: string | string[] | undefined): Publico[] {
  return list(value).filter((x): x is Publico => (PUBLICOS as string[]).includes(x));
}

/** Lê os parâmetros da URL. Valores desconhecidos são ignorados. */
export function readCatalogQuery(raw: RawParams): CatalogQuery {
  const band = PRICE_BANDS.find((b) => b.id === first(raw.preco));
  const ordem = first(raw.ordem) as SortKey;
  return {
    q: first(raw.q).trim().slice(0, 80),
    categoria: list(raw.categoria),
    publico: publicos(raw.publico),
    marca: list(raw.marca),
    tamanho: list(raw.tamanho),
    cor: list(raw.cor),
    volume: list(raw.volume),
    familia: list(raw.familia),
    material: list(raw.material),
    diametro: list(raw.diametro),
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
    publics: q.publico.length ? q.publico : undefined,
    brands: q.marca.length ? q.marca : undefined,
    sizes: q.tamanho.length ? q.tamanho : undefined,
    colors: q.cor.length ? q.cor : undefined,
    volumes: q.volume.length ? q.volume : undefined,
    olfactoryFamilies: q.familia.length ? q.familia : undefined,
    materials: q.material.length ? q.material : undefined,
    diameters: q.diametro.length ? q.diametro : undefined,
    minCents: band?.minCents,
    maxCents: band?.maxCents,
    inStockOnly: q.disponivel || undefined,
    sort: q.ordem,
  };
}

/** Ordem fixa dos parâmetros na URL: a mesma busca gera sempre o mesmo endereço. */
const MULTI_KEYS: [keyof CatalogQuery, string][] = [
  ['categoria', 'categoria'],
  ['publico', 'publico'],
  ['marca', 'marca'],
  ['tamanho', 'tamanho'],
  ['cor', 'cor'],
  ['volume', 'volume'],
  ['familia', 'familia'],
  ['material', 'material'],
  ['diametro', 'diametro'],
];

/** Monta o endereço do catálogo com os filtros ativos. */
export function catalogHref(base: string, q: CatalogQuery): string {
  const sp = new URLSearchParams();
  if (q.q) sp.set('q', q.q);
  for (const [key, param] of MULTI_KEYS) {
    for (const value of q[key] as string[]) sp.append(param, value);
  }
  if (q.preco) sp.set('preco', q.preco);
  if (q.disponivel) sp.set('disponivel', '1');
  if (q.ordem !== 'relevancia') sp.set('ordem', q.ordem);
  const s = sp.toString();
  return s ? `${base}?${s}` : base;
}

/** Remove um filtro (ou um valor dele). Sem valor, remove todos os valores daquele filtro. */
export function removeFilter(q: CatalogQuery, key: FilterKey, value?: string): CatalogQuery {
  switch (key) {
    case 'publico':
      return { ...q, publico: value === undefined ? [] : q.publico.filter((x) => x !== value) };
    case 'preco':
      return { ...q, preco: null };
    case 'disponivel':
      return { ...q, disponivel: false };
    case 'q':
      return { ...q, q: '' };
    default: {
      const current = q[key] as string[];
      return { ...q, [key]: value === undefined ? [] : current.filter((x) => x !== value) };
    }
  }
}

/** Limpa todos os filtros. Mantém o termo da busca, se houver. */
export function clearFilters(q: CatalogQuery): CatalogQuery {
  return { ...DEFAULT_QUERY, q: q.q };
}

export function activeFilterCount(q: CatalogQuery): number {
  return (
    q.categoria.length +
    q.publico.length +
    q.marca.length +
    q.tamanho.length +
    q.cor.length +
    q.volume.length +
    q.familia.length +
    q.material.length +
    q.diametro.length +
    (q.preco ? 1 : 0) +
    (q.disponivel ? 1 : 0)
  );
}

export interface CatalogOptions {
  categories: string[];
  brands: string[];
  sizes: string[];
  colors: string[];
  volumes: string[];
  olfactoryFamilies: string[];
  materials: string[];
  diameters: string[];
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
    brands: present(scope.map((p) => p.brand)).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    sizes: sortSizes(present(variants.map((v) => v.size))),
    colors: present(variants.map((v) => v.color)).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    volumes: present(variants.map((v) => v.volume)),
    olfactoryFamilies: present(scope.map((p) => p.olfactoryFamily)).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    materials: present(scope.map((p) => p.material)).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    diameters: present(scope.map((p) => (p.diameterMm === undefined ? undefined : String(p.diameterMm)))).sort(
      (a, b) => Number(a) - Number(b),
    ),
  };
}
