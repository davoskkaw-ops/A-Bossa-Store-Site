import { describe, expect, it } from 'vitest';
import { atalhosProximos } from '@/components/site/busca-atalhos';
import { SEED_PRODUCTS } from '@/lib/data/seed';
import { correcaoDaBusca, filterCatalog, searchScore, suggestionsFor } from '@/lib/domain/catalog';

const publicados = SEED_PRODUCTS.filter((p) => p.status === 'publicado');
const rotulos = (q: string, ja: string[] = []) => atalhosProximos(publicados, q, ja).map((a) => a.rotulo);
const nomes = (q: string) => filterCatalog(SEED_PRODUCTS, { query: q }).map((p) => p.name);

describe('busca: termos realmente próximos', () => {
  it.each([
    ['vestdo', 'Vestidos'],
    ['camiza', 'Camisas'],
    ['calsa', 'Calças'],
    ['relojio', 'Relógios'],
    ['bolça', 'Bolsas'],
    ['perfme', 'Perfumes'],
    ['blaser', 'Blazers'],
    ['camsia', 'Camisas'],
  ])('%s sugere só %s', (digitado, certo) => {
    expect(rotulos(digitado)).toEqual([certo]);
  });

  it('não sugere termo que só divide duas letras com o digitado', () => {
    expect(rotulos('Ralph')).toEqual([]);
    expect(rotulos('xyzq')).toEqual([]);
    expect(rotulos('seda')).not.toContain('Camisetas');
  });

  it('termo que já existe não vira erro de digitação; mostra a categoria das peças achadas por ele', () => {
    expect(rotulos('amadeirado')).toEqual(['Perfumes']);
    expect(rotulos('seda')).toEqual(['Blusas']);
    expect(rotulos('bossa', ['Bossa'])).toEqual([]);
  });

  it('começo de palavra a partir de três letras', () => {
    expect(suggestionsFor(publicados, 'rel')).toContain('relogio');
    expect(suggestionsFor(publicados, 'zz')).toEqual([]);
  });
});

describe('busca com várias palavras', () => {
  it('corrige palavra por palavra e mantém as ligações', () => {
    expect(correcaoDaBusca(publicados, 'camiza de lino')).toBe('camisa de linho');
    expect(correcaoDaBusca(publicados, 'camisa de lino')).toBe('camisa de linho');
    expect(correcaoDaBusca(publicados, 'calsa alfaiatria')).toBe('calça alfaiataria');
    expect(correcaoDaBusca(publicados, 'camisa de linho')).toBeNull();
    expect(correcaoDaBusca(publicados, 'zebra listrada')).toBeNull();
    expect(rotulos('camiza de lino')[0]).toBe('camisa de linho');
  });

  it('"de" não conta como busca: peça sem relação não aparece', () => {
    expect(nomes('camiza de lino')).toEqual([]);
    expect(nomes('camisa de lino')[0]).toBe('Camisa de linho');
    expect(nomes('camisa de lino')).not.toContain('Perfume café amadeirado');
    expect(nomes('camisa de linho')[0]).toBe('Camisa de linho');
  });

  it('acha pelo começo da palavra e no plural, nunca pelo meio dela', () => {
    expect(nomes('calças')).toEqual(['Calça de alfaiataria']);
    expect(nomes('vestidos')).toEqual(['Vestido midi']);
    expect(nomes('cam')).toContain('Camisa de linho');
    expect(searchScore(publicados[0], 'lino')).toBe(0);
  });
});
