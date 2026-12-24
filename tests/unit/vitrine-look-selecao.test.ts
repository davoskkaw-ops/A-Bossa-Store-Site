import { describe, expect, it } from 'vitest';
import {
  SELECAO_VAZIA,
  escolherNaPeca,
  incluirPeca,
  pecaDaAcao,
  retirarPeca,
  tocarPeca,
  type PecaDoLook,
} from '@/components/store/look-selecao';
import type { ProductView, VariantView } from '@/components/store/product-options';

function produto(id: string, name: string, priceCents: number, variants: VariantView[]): ProductView {
  return {
    id,
    slug: id,
    name,
    brand: 'Bossa',
    category: 'camisa',
    categoryLabel: 'Camisas',
    department: 'feminino',
    unisex: false,
    isNew: false,
    priceCents,
    description: '',
    details: [],
    care: '',
    optionKeys: [],
    images: [],
    variants,
  };
}

const camisa: PecaDoLook = {
  n: 1,
  product: produto(
    'camisa',
    'Camisa de linho',
    18900,
    ['P', 'M', 'G'].map((size) => ({ sku: `CAM-${size}`, color: 'Marfim', size, available: 3 })),
  ),
};
const calca: PecaDoLook = {
  n: 2,
  product: produto(
    'calca',
    'Calça de alfaiataria',
    22900,
    ['P', 'M'].map((size) => ({ sku: `CAL-${size}`, color: 'Café', size, available: 3 })),
  ),
};
const bolsa: PecaDoLook = {
  n: 3,
  product: produto('bolsa', 'Bolsa de couro', 24900, [{ sku: 'BOL', color: 'Caramelo', available: 2 }]),
};
const esgotada: PecaDoLook = {
  n: 4,
  product: produto('cinto', 'Cinto', 9900, [{ sku: 'CIN', color: 'Café', available: 0 }]),
};

describe('look: peça em edição separada das peças incluídas', () => {
  it('o primeiro toque, com o painel fechado, abre a peça já como escolha ativa e sem tamanho marcado', () => {
    const s = tocarPeca(SELECAO_VAZIA, bolsa, false);
    expect(s.emEdicao).toBe(3);
    expect(s.incluidas).toEqual([3]);
    const c = tocarPeca(SELECAO_VAZIA, camisa, false);
    expect(c.selecoes[1]).toEqual({ color: 'Marfim' });
  });

  it('com o painel aberto, tocar nos outros números só muda a peça em edição', () => {
    let s = tocarPeca(SELECAO_VAZIA, camisa, false);
    for (const p of [calca, bolsa]) s = tocarPeca(s, p, true);
    expect(s.emEdicao).toBe(3);
    expect(s.incluidas).toEqual([1]);
  });

  it('mudar o foco não apaga a escolha já feita', () => {
    let s = tocarPeca(SELECAO_VAZIA, camisa, false);
    s = escolherNaPeca(s, 1, { color: 'Marfim', size: 'M' });
    s = tocarPeca(tocarPeca(s, calca, true), camisa, true);
    expect(s.selecoes[1]).toEqual({ color: 'Marfim', size: 'M' });
    expect(s.incluidas).toEqual([1]);
  });

  it('inclui pelo "+" ou ao escolher a variação', () => {
    const s = tocarPeca(tocarPeca(SELECAO_VAZIA, camisa, false), calca, true);
    expect(incluirPeca(s, bolsa)).toMatchObject({ emEdicao: 3, incluidas: [1, 3] });
    expect(escolherNaPeca(s, 2, { color: 'Café', size: 'P' }).incluidas).toEqual([1, 2]);
  });

  it('retirar a peça em edição devolve a edição para a última que continua incluída', () => {
    const s = incluirPeca(tocarPeca(SELECAO_VAZIA, camisa, false), bolsa);
    expect(retirarPeca(s, 3)).toMatchObject({ emEdicao: 1, incluidas: [1] });
    expect(retirarPeca(retirarPeca(s, 3), 1)).toMatchObject({ emEdicao: null, incluidas: [] });
  });

  it('peça esgotada abre para consulta, mas não entra na seleção', () => {
    expect(tocarPeca(SELECAO_VAZIA, esgotada, false)).toMatchObject({ emEdicao: 4, incluidas: [] });
  });

  it('o botão de adicionar acompanha uma peça que será adicionada', () => {
    const s = tocarPeca(SELECAO_VAZIA, camisa, false);
    expect(pecaDaAcao(s, [1, 2, 3])).toBe(1);
    expect(pecaDaAcao(tocarPeca(s, bolsa, true), [1, 2, 3])).toBe(1);
    expect(pecaDaAcao(incluirPeca(s, bolsa), [1, 2, 3])).toBe(3);
    expect(pecaDaAcao(SELECAO_VAZIA, [1, 2, 3])).toBe(1);
  });
});
