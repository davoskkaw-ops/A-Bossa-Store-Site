import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUERY,
  activeFilterCount,
  catalogHref,
  clearFilters,
  readCatalogQuery,
  removeFilter,
  toCatalogFilters,
  type CatalogQuery,
} from '@/components/store/catalog-params';
import { sortSizes } from '@/components/store/labels';

const ativos: CatalogQuery = {
  ...DEFAULT_QUERY,
  q: 'linho',
  categoria: ['camisa', 'vestido'],
  cor: ['Linho'],
  preco: 'ate-200',
  disponivel: true,
};

describe('vitrine: leitura dos filtros da URL', () => {
  it('ignora faixa de preço e ordem desconhecidas', () => {
    const q = readCatalogQuery({ preco: 'qualquer', ordem: 'aleatoria' });
    expect(q.preco).toBeNull();
    expect(q.ordem).toBe('relevancia');
  });

  it('aceita faixa de preço e ordenação válidas', () => {
    const q = readCatalogQuery({ preco: 'acima-400', ordem: 'preco-desc' });
    expect(q.preco).toBe('acima-400');
    expect(q.ordem).toBe('preco-desc');
  });

  it('remove duplicados, espaços vazios e valores com mais de 40 caracteres', () => {
    const q = readCatalogQuery({ tamanho: [' M ', 'M', 'G', 'x'.repeat(41)] });
    expect(q.tamanho).toEqual(['M', 'G']);
  });

  it('limita cada lista a 20 valores', () => {
    const muitos = Array.from({ length: 25 }, (_, i) => `cor${i}`);
    expect(readCatalogQuery({ cor: muitos }).cor).toHaveLength(20);
  });

  it('aceita um valor único (texto) como lista', () => {
    expect(readCatalogQuery({ cor: 'Linho' }).cor).toEqual(['Linho']);
  });

  it('disponibilidade só vale com o valor "1"', () => {
    expect(readCatalogQuery({ disponivel: '1' }).disponivel).toBe(true);
    expect(readCatalogQuery({ disponivel: 'true' }).disponivel).toBe(false);
  });

  it('limita o termo da busca a 80 caracteres', () => {
    expect(readCatalogQuery({ q: 'a'.repeat(100) }).q).toHaveLength(80);
  });
});

describe('vitrine: endereço do catálogo', () => {
  it('sem filtros devolve só o endereço base', () => {
    expect(catalogHref('/feminino', DEFAULT_QUERY)).toBe('/feminino');
  });

  it('repete o parâmetro para cada valor e omite a ordenação padrão', () => {
    const href = catalogHref('/feminino', {
      ...DEFAULT_QUERY,
      categoria: ['camisa', 'vestido'],
      tamanho: ['M'],
    });
    expect(href).toBe('/feminino?categoria=camisa&categoria=vestido&tamanho=M');
  });

  it('inclui busca, faixa, disponibilidade e ordenação quando ativas', () => {
    const href = catalogHref('/busca', {
      ...DEFAULT_QUERY,
      q: 'linho',
      preco: '200-400',
      disponivel: true,
      ordem: 'preco-asc',
    });
    expect(href).toBe('/busca?q=linho&preco=200-400&disponivel=1&ordem=preco-asc');
  });
});

describe('vitrine: remover filtros', () => {
  it('remove só um valor de um filtro com várias opções', () => {
    expect(removeFilter(ativos, 'categoria', 'camisa').categoria).toEqual(['vestido']);
  });

  it('remove todos os valores quando nenhum valor é informado', () => {
    expect(removeFilter(ativos, 'categoria').categoria).toEqual([]);
  });

  it('remove faixa de preço, disponibilidade e termo de busca', () => {
    expect(removeFilter(ativos, 'preco').preco).toBeNull();
    expect(removeFilter(ativos, 'disponivel').disponivel).toBe(false);
    expect(removeFilter(ativos, 'q').q).toBe('');
  });

  it('não altera a consulta original', () => {
    removeFilter(ativos, 'categoria', 'camisa');
    expect(ativos.categoria).toEqual(['camisa', 'vestido']);
  });

  it('limpar filtros mantém o termo da busca', () => {
    const limpo = clearFilters(ativos);
    expect(limpo).toEqual({ ...DEFAULT_QUERY, q: 'linho' });
    expect(activeFilterCount(limpo)).toBe(0);
  });

  it('conta filtros ativos sem contar o termo da busca', () => {
    // categoria (2) + cor (1) + faixa (1) + disponibilidade (1)
    expect(activeFilterCount(ativos)).toBe(5);
  });
});

describe('vitrine: tradução para o filtro do domínio', () => {
  it('faixa "acima de R$ 400" começa em 40001 centavos e não tem teto', () => {
    const f = toCatalogFilters({ ...DEFAULT_QUERY, preco: 'acima-400' });
    expect(f.minCents).toBe(40001);
    expect(f.maxCents).toBeUndefined();
  });

  it('faixa "até R$ 200" não tem piso e termina em 20000 centavos', () => {
    const f = toCatalogFilters({ ...DEFAULT_QUERY, preco: 'ate-200' });
    expect(f.minCents).toBeUndefined();
    expect(f.maxCents).toBe(20000);
  });

  it('listas vazias viram undefined e o departamento é repassado', () => {
    const f = toCatalogFilters(DEFAULT_QUERY, 'masculino');
    expect(f.categories).toBeUndefined();
    expect(f.sizes).toBeUndefined();
    expect(f.inStockOnly).toBeUndefined();
    expect(f.department).toBe('masculino');
  });
});

describe('vitrine: ordem dos tamanhos', () => {
  it('ordena letras de PP a XGG', () => {
    expect(sortSizes(['G', 'PP', 'XG', 'M', 'P'])).toEqual(['PP', 'P', 'M', 'G', 'XG']);
  });

  it('ordena números em ordem crescente', () => {
    expect(sortSizes(['42', '38', '40'])).toEqual(['38', '40', '42']);
  });

  it('aceita vírgula decimal e deixa o restante por último', () => {
    expect(sortSizes(['Único', '41', '40,5', 'M'])).toEqual(['M', '40,5', '41', 'Único']);
  });
});
