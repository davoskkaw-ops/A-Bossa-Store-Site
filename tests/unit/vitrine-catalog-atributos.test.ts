import { describe, expect, it } from 'vitest';
import { DEFAULT_QUERY, catalogHref, catalogOptions, readCatalogQuery, removeFilter, activeFilterCount, toCatalogFilters } from '@/components/store/catalog-params';
import { SEED_PRODUCTS } from '@/lib/data/seed';
import { filterCatalog, matchesPublico, searchScore, suggestionsFor } from '@/lib/domain/catalog';
import type { Product } from '@/lib/data/types';

const byId = (id: string): Product => {
  const p = SEED_PRODUCTS.find((x) => x.id === id);
  if (!p) throw new Error(`produto ${id} ausente no seed`);
  return p;
};

describe('catálogo: público', () => {
  it('unissex entra em feminino e masculino; peça de departamento só no próprio público', () => {
    const camisa = byId('p-camisa-linho'); // masculino, unissex
    const vestido = byId('p-vestido-midi'); // feminino, não unissex
    expect(matchesPublico(camisa, 'feminino')).toBe(true);
    expect(matchesPublico(camisa, 'masculino')).toBe(true);
    expect(matchesPublico(vestido, 'masculino')).toBe(false);
    expect(matchesPublico(vestido, 'feminino')).toBe(true);
  });

  it('o filtro unissex devolve só peças marcadas como unissex', () => {
    const ids = filterCatalog(SEED_PRODUCTS, { publics: ['unissex'] }).map((p) => p.id);
    expect(ids).toContain('p-camisa-linho');
    expect(ids).not.toContain('p-vestido-midi');
  });

  it('lê só valores de público conhecidos da URL', () => {
    expect(readCatalogQuery({ publico: ['feminino', 'alien'] }).publico).toEqual(['feminino']);
  });
});

describe('catálogo: marca, família, material e diâmetro', () => {
  it('filtra por marca', () => {
    const q = readCatalogQuery({ marca: 'Bossa' });
    expect(filterCatalog(SEED_PRODUCTS, toCatalogFilters(q)).length).toBeGreaterThan(0);
    expect(filterCatalog(SEED_PRODUCTS, { brands: ['Outra'] })).toHaveLength(0);
  });

  it('família olfativa só existe em perfumes', () => {
    const ids = filterCatalog(SEED_PRODUCTS, { olfactoryFamilies: ['Floral'] }).map((p) => p.id);
    expect(ids).toEqual(['p-perfume-marfim']);
    expect(catalogOptions(SEED_PRODUCTS, 'complementos').olfactoryFamilies).toEqual(['Amadeirado', 'Floral']);
    expect(catalogOptions(SEED_PRODUCTS, 'feminino').olfactoryFamilies).toEqual([]);
  });

  it('material e diâmetro vêm dos relógios e aparecem só quando há relógios no escopo', () => {
    // O relógio de couro está em rascunho no seed (ainda sem fotografia): o teste o publica para ter dois relógios.
    const comDoisRelogios = SEED_PRODUCTS.map((p) => (p.id === 'p-relogio-couro' ? { ...p, status: 'publicado' as const } : p));
    const opts = catalogOptions(comDoisRelogios, 'complementos');
    expect(opts.materials).toEqual(['Aço e couro', 'Aço inoxidável']);
    expect(opts.diameters).toEqual(['38', '40']);
    expect(catalogOptions(comDoisRelogios, 'feminino').materials).toEqual([]);
    expect(filterCatalog(comDoisRelogios, { diameters: ['40'] }).map((p) => p.id)).toEqual(['p-relogio-couro']);
    // Em rascunho, o relógio de couro não entra nas opções nem nos resultados da vitrine.
    expect(catalogOptions(SEED_PRODUCTS, 'complementos').materials).toEqual(['Aço inoxidável']);
    expect(filterCatalog(SEED_PRODUCTS, { diameters: ['40'] })).toEqual([]);
  });

  it('a URL guarda os novos filtros e a remoção de um valor preserva os outros', () => {
    const q = readCatalogQuery({ publico: 'unissex', marca: 'Bossa', familia: ['Floral', 'Amadeirado'], diametro: '38' });
    expect(catalogHref('/complementos', q)).toContain('familia=Floral');
    expect(removeFilter(q, 'familia', 'Floral').familia).toEqual(['Amadeirado']);
    expect(activeFilterCount(q)).toBe(5);
    expect(activeFilterCount(DEFAULT_QUERY)).toBe(0);
  });
});

describe('busca: marca, categoria e termos próximos', () => {
  it('a pontuação considera marca e tags', () => {
    const p = byId('p-perfume-marfim');
    expect(searchScore(p, 'bossa')).toBeGreaterThan(0);
    expect(searchScore(p, 'floral')).toBeGreaterThan(0);
    expect(searchScore(p, 'inexistente')).toBe(0);
  });

  it('sugere termos próximos a partir de categorias, marcas e tags', () => {
    expect(suggestionsFor(SEED_PRODUCTS, 'rel')).toContain('relogio');
  });
});
