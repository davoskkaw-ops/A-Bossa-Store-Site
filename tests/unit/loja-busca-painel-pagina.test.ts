import { describe, expect, it } from 'vitest';
import { SEED_PRODUCTS } from '@/lib/data/seed';
import { buscarPecas, filterCatalog } from '@/lib/domain/catalog';
import { toSnapshot } from '@/lib/domain/snapshot';

// O painel da busca procura no recorte do catálogo que vai ao navegador; a página procura nas peças inteiras.
const noPainel = SEED_PRODUCTS.filter((p) => p.status === 'publicado').map(toSnapshot);
const painel = (q: string) => buscarPecas(noPainel, q).map((p) => p.name);
const pagina = (q: string) => filterCatalog(SEED_PRODUCTS, { query: q }).map((p) => p.name);

describe('painel da busca e página de resultados', () => {
  it.each(['camisas', 'c', 'camisa de linho', 'camisa de lino', 'linho', 'botões', 'bossa', 'calça', 'perfume floral', 'gola', 'xyz', 'de'])(
    '"%s" traz as mesmas peças, na mesma ordem',
    (q) => {
      expect(painel(q)).toEqual(pagina(q));
    },
  );

  it('citar "camisa" na descrição não faz da blusa uma camisa', () => {
    expect(pagina('camisas')).toEqual(['Camisa de linho']);
    expect(pagina('camisa de lino')).toEqual(['Camisa de linho']);
  });

  it('busca vazia não traz peça', () => {
    expect(painel('  ')).toEqual([]);
  });
});
