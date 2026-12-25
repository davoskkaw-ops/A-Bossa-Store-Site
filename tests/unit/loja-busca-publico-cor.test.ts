import { describe, expect, it } from 'vitest';
import { atalhosDeSecao, atalhosProximos } from '@/components/site/busca-atalhos';
import { SEED_PRODUCTS } from '@/lib/data/seed';
import { buscarPecas, correcaoDaBusca, filterCatalog, suggestionsFor } from '@/lib/domain/catalog';
import { toSnapshot } from '@/lib/domain/snapshot';

// A busca acha a peça pelo público e pela cor, e o nome de uma seção da loja vira link da seção.
const publicados = SEED_PRODUCTS.filter((p) => p.status === 'publicado');
const naPagina = (q: string) => filterCatalog(SEED_PRODUCTS, { query: q }).map((p) => p.name);
const noPainel = (q: string) => buscarPecas(publicados.map(toSnapshot), q).map((p) => p.name);
const daLista = (publico: 'feminino' | 'masculino' | 'unissex') => filterCatalog(SEED_PRODUCTS, { publics: [publico] }).map((p) => p.name).sort();

describe('busca pelo público', () => {
  it.each(['feminino', 'masculino', 'unissex'] as const)('"%s" traz as mesmas peças do filtro de público', (publico) => {
    expect(naPagina(publico).sort()).toEqual(daLista(publico));
    expect(naPagina(publico).length).toBeGreaterThan(0);
  });

  it('o adjetivo concorda com a peça: "masculina" e "feminina" valem como o nome da seção', () => {
    expect(naPagina('masculina').sort()).toEqual(naPagina('masculino').sort());
    expect(naPagina('femininas').sort()).toEqual(naPagina('feminino').sort());
  });

  it('"complementos" traz o departamento e "novidades" o que está em Novidades', () => {
    expect(naPagina('complementos').sort()).toEqual(publicados.filter((p) => p.department === 'complementos').map((p) => p.name).sort());
    expect(naPagina('novidades').sort()).toEqual(publicados.filter((p) => p.isNew).map((p) => p.name).sort());
  });

  it('com o tipo da peça, quem atende às duas palavras vem primeiro', () => {
    expect(naPagina('camisa masculina')[0]).toBe('Camisa de linho');
    expect(naPagina('blusa feminina')[0]).toBe('Blusa de seda');
  });
});

describe('busca pela cor', () => {
  it('"caramelo" traz a peça que tem essa cor', () => {
    expect(naPagina('caramelo')).toEqual(['Bolsa de couro']);
  });

  it('a cor também concorda com a peça e aceita o começo da palavra', () => {
    const areia = publicados.filter((p) => p.variants.some((v) => v.color === 'Areia')).map((p) => p.name);
    expect(naPagina('areia')).toEqual(areia);
    expect(naPagina('are')).toEqual(areia);
    expect(naPagina('caramela')).toEqual(['Bolsa de couro']);
  });

  it('nome, tipo e marca pesam mais que a cor: a peça chamada "café" vem antes das peças cor de café', () => {
    const achadas = naPagina('café');
    expect(achadas[0]).toBe('Perfume café amadeirado');
    expect(achadas).toContain('Vestido midi');
    expect(naPagina('vestido café')[0]).toBe('Vestido midi');
  });

  it('cor com erro de digitação tem conserto', () => {
    expect(correcaoDaBusca(publicados, 'caramello')).toBe('caramelo');
    expect(suggestionsFor(publicados, 'caramello')).toEqual(['Caramelo']);
    expect(atalhosProximos(publicados, 'caramello').map((a) => a.href)).toEqual(['/busca?q=Caramelo']);
  });
});

describe('painel da busca e página acham as mesmas peças', () => {
  it.each(['masculino', 'feminina', 'unissex', 'complementos', 'novidades', 'caramelo', 'café', 'camisa areia'])('%s', (termo) => {
    expect(noPainel(termo)).toEqual(naPagina(termo));
  });
});

describe('nome de seção vira link da seção', () => {
  it.each([
    ['masculino', '/masculino'],
    ['masculina', '/masculino'],
    ['masc', '/masculino'],
    ['feminino', '/feminino'],
    ['novidades', '/novidades'],
    ['novidade', '/novidades'],
    ['complemento', '/complementos'],
    ['masculno', '/masculino'],
    ['camisa masculina', '/masculino'],
  ])('%s leva a %s', (termo, href) => {
    expect(atalhosDeSecao(termo).map((a) => a.href)).toEqual([href]);
  });

  it('termo que não cita seção não ganha link de seção', () => {
    for (const termo of ['camisa', 'linho', 'no', 'ma', 'xyzq', 'relogio']) expect(atalhosDeSecao(termo)).toEqual([]);
  });

  it('nos termos próximos a seção vem primeiro e não se repete quando a tela já a mostra', () => {
    expect(atalhosProximos(publicados, 'masculino')[0]).toEqual({ chave: 's-/masculino', rotulo: 'Masculino', href: '/masculino' });
    expect(atalhosProximos(publicados, 'masculino', ['Masculino']).map((a) => a.rotulo)).not.toContain('Masculino');
  });
});
