import { describe, expect, it } from 'vitest';
import {
  SELECAO_VAZIA,
  escolherEsgotada,
  escolherNaPeca,
  incluirPeca,
  pecaDaAcao,
  semUnidade,
  tocarPeca,
  type PecaDoLook,
} from '@/components/store/look-selecao';
import { toProductView, type VariantView } from '@/components/store/product-options';
import { reposicaoDosLooks } from '@/components/store/look-reposicao';
import { createSeedState } from '@/lib/data/seed';
import { AVISOS_PADRAO } from '@/lib/domain/textos-padrao';
import { pedirAvisoReposicao } from '@/lib/services/reposicao';

const produtos = createSeedState().products;
const peca = (n: number, id: string, sem: (v: VariantView) => boolean = () => false, color?: string): PecaDoLook => {
  const product = toProductView(produtos.find((p) => p.id === id)!);
  return { n, color, product: { ...product, variants: product.variants.map((v) => (sem(v) ? { ...v, available: 0 } : v)) } };
};
const camisaSemM = peca(1, 'p-camisa-linho', (v) => v.size === 'M');
const calca = peca(2, 'p-calca-alfaiataria');

describe('look: peça ou opção esgotada', () => {
  it('tocar no tamanho esgotado marca o tamanho e tira a peça da compra', () => {
    let s = escolherNaPeca(tocarPeca(SELECAO_VAZIA, camisaSemM, false), 1, { color: 'Marfim', size: 'P' });
    s = escolherEsgotada(s, 1, { color: 'Marfim', size: 'M' });
    expect(s).toMatchObject({ emEdicao: 1, incluidas: [], consultada: undefined });
    expect(s.selecoes[1]).toEqual({ color: 'Marfim', size: 'M' });
    expect(semUnidade(s, camisaSemM)).toBe(true);
    expect(pecaDaAcao(s, [1, 2])).toBe(1);
  });

  it('as outras peças escolhidas continuam, e um tamanho com unidade devolve a peça à compra', () => {
    let s = escolherNaPeca(tocarPeca(SELECAO_VAZIA, calca, false), 2, { color: 'Café', size: '38' });
    s = escolherEsgotada(tocarPeca(s, camisaSemM, true), 1, { color: 'Marfim', size: 'M' });
    expect(s.incluidas).toEqual([2]);
    s = escolherNaPeca(s, 1, { color: 'Marfim', size: 'P' });
    expect(s.incluidas).toEqual([2, 1]);
    expect(semUnidade(s, camisaSemM)).toBe(false);
  });

  it('voltar à peça com a opção esgotada marcada não a coloca na compra', () => {
    const s = escolherEsgotada(tocarPeca(SELECAO_VAZIA, camisaSemM, false), 1, { color: 'Marfim', size: 'M' });
    expect(tocarPeca(s, camisaSemM, false).incluidas).toEqual([]);
    expect(incluirPeca(s, camisaSemM).incluidas).toEqual([]);
  });

  it('peça que abre em uma cor toda esgotada também não entra na compra', () => {
    const cor = calca.product.variants[0].color!;
    const semCor = peca(2, 'p-calca-alfaiataria', (v) => v.color === cor, cor);
    expect(tocarPeca(SELECAO_VAZIA, semCor, false)).toMatchObject({ emEdicao: 2, incluidas: [] });
  });
});

describe('look: dados do aviso de reposição', () => {
  it('sem conta, leva só os textos publicados', () => {
    expect(reposicaoDosLooks(createSeedState(), ['p-camisa-linho'])).toEqual({ textos: AVISOS_PADRAO, email: '', pedidos: [], envioConfigurado: false });
  });

  it('com conta, leva os pedidos dela para as peças dos looks, e nenhum de outra pessoa', () => {
    const s = createSeedState();
    const agora = new Date('2026-12-24T12:00:00Z');
    const camisa = s.products.find((p) => p.id === 'p-camisa-linho')!;
    const perfume = s.products.find((p) => p.id === 'p-perfume-cafe')!;
    for (const v of [...camisa.variants, ...perfume.variants]) v.stock = 0;
    const pedir = (productId: string, sku: string, email: string) =>
      pedirAvisoReposicao(s, { productId, sku, email, autorizado: true }, agora);
    expect(pedir(camisa.id, camisa.variants[0].sku, 'a@exemplo.com').ok).toBe(true);
    expect(pedir(perfume.id, perfume.variants[0].sku, 'a@exemplo.com').ok).toBe(true);
    expect(pedir(camisa.id, camisa.variants[1].sku, 'b@exemplo.com').ok).toBe(true);
    expect(reposicaoDosLooks(s, [camisa.id, camisa.id], 'a@exemplo.com')).toEqual({
      textos: AVISOS_PADRAO,
      email: 'a@exemplo.com',
      pedidos: [camisa.variants[0].sku],
      envioConfigurado: false,
    });
  });
});
