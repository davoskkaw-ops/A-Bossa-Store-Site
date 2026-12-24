import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { Product } from '@/lib/data/types';
import { filterCatalog, temVariacao, type CatalogFilters } from '@/lib/domain/catalog';

// O seed compartilha arrays de módulo. Cada teste parte de uma cópia.
const pecas = (): Product[] => structuredClone(createSeedState().products).filter((p) => p.status === 'publicado');
const nomes = (lista: Product[], f: CatalogFilters) => filterCatalog(lista, f).map((p) => p.name);
const CAMISA = 'Camisa de linho';

describe('filtros do catálogo na mesma variação', () => {
  it('"Somente disponíveis" olha o tamanho escolhido, não a peça inteira', () => {
    const lista = pecas();
    // O GG da camisa está zerado e os outros tamanhos têm unidades.
    expect(nomes(lista, { department: 'feminino', sizes: ['GG'] })).toEqual([CAMISA]);
    expect(nomes(lista, { department: 'feminino', sizes: ['GG'], inStockOnly: true })).toEqual([]);
    expect(nomes(lista, { department: 'feminino', sizes: ['GG', 'M'], inStockOnly: true })).toContain(CAMISA);
  });

  it('unidade reservada não conta como disponível', () => {
    const lista = pecas();
    const m = lista.find((p) => p.name === CAMISA)!.variants.filter((v) => v.size === 'M');
    for (const v of m) v.reserved = v.stock;
    expect(nomes(lista, { sizes: ['M'], inStockOnly: true })).not.toContain(CAMISA);
    m[0].reserved = m[0].stock - 1;
    expect(nomes(lista, { sizes: ['M'], inStockOnly: true })).toContain(CAMISA);
  });

  it('tamanho e cor se cruzam na mesma variação', () => {
    const lista = pecas();
    // A camisa existe em GG (só Marfim) e em Café (sem GG).
    expect(nomes(lista, { sizes: ['GG'], colors: ['Café'] })).not.toContain(CAMISA);
    expect(nomes(lista, { sizes: ['GG'], colors: ['Marfim'] })).toEqual([CAMISA]);
    expect(nomes(lista, { sizes: ['GG'], colors: ['Café', 'Marfim'] })).toContain(CAMISA);
  });

  it('cor esgotada sai de "Somente disponíveis" mesmo com outra cor à venda', () => {
    const lista = pecas();
    for (const v of lista.find((p) => p.name === CAMISA)!.variants) if (v.color === 'Areia') v.stock = v.reserved;
    expect(nomes(lista, { colors: ['Areia'] })).toContain(CAMISA);
    expect(nomes(lista, { colors: ['Areia'], inStockOnly: true })).not.toContain(CAMISA);
  });

  it('volume segue a mesma regra', () => {
    const lista = pecas();
    const perfume = lista.find((p) => p.variants.some((v) => v.volume === '100 ml'))!;
    for (const v of perfume.variants) v.stock = v.volume === '100 ml' ? v.reserved : v.reserved + 3;
    expect(nomes(lista, { volumes: ['100 ml'] })).toContain(perfume.name);
    expect(nomes(lista, { volumes: ['100 ml'], inStockOnly: true })).not.toContain(perfume.name);
    expect(nomes(lista, { volumes: ['50 ml'], inStockOnly: true })).toContain(perfume.name);
  });

  it('o cartão mostra a foto de uma cor que atende aos outros filtros', () => {
    const camisa = pecas().find((p) => p.name === CAMISA)!;
    expect(['Café', 'Marfim'].find((c) => temVariacao(camisa, { sizes: ['GG'], colors: [c] }))).toBe('Marfim');
  });
});
