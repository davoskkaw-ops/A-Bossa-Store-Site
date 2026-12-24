import { describe, expect, it } from 'vitest';
import {
  SELECAO_VAZIA,
  avisoDaTroca,
  escolherNaPeca,
  incluirPeca,
  linhaParaTrocar,
  pecaDaAcao,
  retirarPeca,
  selecaoInicial,
  tocarPeca,
  type PecaDoLook,
} from '@/components/store/look-selecao';
import { toProductView, type ProductView, type VariantView } from '@/components/store/product-options';
import { createSeedState } from '@/lib/data/seed';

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

  it('com o painel aberto e uma escolha feita, tocar nos outros números só muda a peça em edição', () => {
    let s = escolherNaPeca(tocarPeca(SELECAO_VAZIA, camisa, false), 1, { color: 'Marfim', size: 'M' });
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
    const s = tocarPeca(escolherNaPeca(SELECAO_VAZIA, 1, { color: 'Marfim', size: 'M' }), calca, true);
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
    const s = escolherNaPeca(tocarPeca(SELECAO_VAZIA, camisa, false), 1, { color: 'Marfim', size: 'M' });
    expect(pecaDaAcao(s, [1, 2, 3])).toBe(1);
    expect(pecaDaAcao(tocarPeca(s, bolsa, true), [1, 2, 3])).toBe(1);
    expect(pecaDaAcao(incluirPeca(s, bolsa), [1, 2, 3])).toBe(3);
    expect(pecaDaAcao(SELECAO_VAZIA, [1, 2, 3])).toBe(1);
  });
});

describe('look: trocar o tamanho de uma peça que já está na sacola', () => {
  const linha = (variantId: string, qty = 1, productId = 'camisa') => ({ productId, variantId, qty });

  it('a variação nova toma o lugar da que está na sacola', () => {
    const antiga = linha('CAM-M');
    expect(linhaParaTrocar([linha('BOL', 1, 'bolsa'), antiga], 'camisa', 'CAM-P')).toBe(antiga);
  });

  it('não há troca quando a variação escolhida já está na sacola ou a peça não está nela', () => {
    expect(linhaParaTrocar([linha('CAM-M')], 'camisa', 'CAM-M')).toBeUndefined();
    expect(linhaParaTrocar([linha('CAM-M'), linha('CAM-P')], 'camisa', 'CAM-P')).toBeUndefined();
    expect(linhaParaTrocar([linha('BOL', 1, 'bolsa')], 'camisa', 'CAM-P')).toBeUndefined();
  });

  it('com dois tamanhos na sacola, só troca o que veio deste painel', () => {
    const doPainel = linha('CAM-M');
    const daPaginaDaPeca = linha('CAM-G', 2);
    expect(linhaParaTrocar([daPaginaDaPeca, doPainel], 'camisa', 'CAM-P', 'CAM-M')).toBe(doPainel);
    expect(linhaParaTrocar([daPaginaDaPeca, doPainel], 'camisa', 'CAM-P')).toBeUndefined();
  });

  it('o aviso diz de qual tamanho para qual', () => {
    const [p, m] = camisa.product.variants;
    expect(avisoDaTroca(camisa.product, m, p, 1)).toBe('Camisa de linho: o tamanho foi trocado de M para P.');
  });

  it('o aviso nomeia a cor e avisa quando o estoque não cobre a quantidade que estava na sacola', () => {
    const caramelo = { sku: 'BOL', color: 'Caramelo', available: 2 };
    const cafe = { sku: 'BOL-CAF', color: 'Café', available: 1 };
    expect(avisoDaTroca(bolsa.product, caramelo, cafe, 3)).toBe(
      'Bolsa de couro: a cor foi trocada de Caramelo para Café. Só há 1 unidade disponível, e a quantidade foi ajustada.',
    );
    const marfimM = { sku: 'A', color: 'Marfim', size: 'M', available: 5 };
    const cafeP = { sku: 'B', color: 'Café', size: 'P', available: 5 };
    expect(avisoDaTroca(camisa.product, marfimM, cafeP, 1)).toBe('Camisa de linho: Marfim, M foi trocado por Café, P.');
  });
});

describe('cor da peça na foto do look (A4-08)', () => {
  const camisa = toProductView(createSeedState().products.find((p) => p.id === 'p-camisa-linho')!);

  it('abre a peça na cor que a gestão associou ao número, sem marcar tamanho', () => {
    const s = tocarPeca(SELECAO_VAZIA, { n: 1, product: camisa, color: 'Café' }, false);
    expect(s.selecoes[1]).toEqual({ color: 'Café' });
  });

  it('sem cor associada, ou com cor que saiu do catálogo, abre na primeira cor', () => {
    expect(selecaoInicial({ n: 1, product: camisa })).toEqual({ color: 'Marfim' });
    expect(selecaoInicial({ n: 1, product: camisa, color: 'Verde' })).toEqual({ color: 'Marfim' });
  });
});
