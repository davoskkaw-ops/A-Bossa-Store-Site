import { describe, expect, it } from 'vitest';
import {
  defaultSelection,
  findVariant,
  missingChoice,
  selectionAfterColorChange,
  sizesOf,
  type ProductView,
  type VariantView,
} from '@/components/store/product-options';

const base: ProductView = {
  id: 'prod-teste',
  slug: 'camisa-teste',
  name: 'Camisa de teste',
  brand: 'Bossa',
  category: 'camisa',
  categoryLabel: 'Camisas',
  department: 'feminino',
  unisex: false,
  isNew: false,
  priceCents: 18900,
  description: '',
  details: [],
  care: '',
  optionKeys: [],
  images: [],
  variants: [],
};

function produto(variants: VariantView[]): ProductView {
  return { ...base, variants };
}

function variante(
  sku: string,
  color: string | undefined,
  size: string | undefined,
  volume: string | undefined = undefined,
): VariantView {
  return { sku, color, size, volume, available: 3 };
}

const camisa = produto([
  variante('C-P-BR', 'Branco', 'P'),
  variante('C-M-BR', 'Branco', 'M'),
  variante('C-M-AZ', 'Azul', 'M'),
  variante('C-G-AZ', 'Azul', 'G'),
]);

const perfume = produto([variante('PF-50', undefined, undefined, '50 ml'), variante('PF-100', undefined, undefined, '100 ml')]);

describe('vitrine: escolhas obrigatórias da peça', () => {
  it('pede a cor antes de qualquer outra escolha', () => {
    expect(missingChoice(camisa, {})).toBe('cor');
  });

  it('pede o tamanho depois da cor', () => {
    expect(missingChoice(camisa, { color: 'Branco' })).toBe('tamanho');
  });

  it('não pede nada quando a variante está completa', () => {
    expect(missingChoice(camisa, { color: 'Branco', size: 'M' })).toBeNull();
  });

  it('peça com volume pede o volume quando não há cor nem tamanho', () => {
    expect(missingChoice(perfume, {})).toBe('volume');
    expect(missingChoice(perfume, { volume: '50 ml' })).toBeNull();
  });
});

describe('vitrine: seleção inicial', () => {
  it('seleciona só a primeira cor, sem tamanho', () => {
    expect(defaultSelection(camisa)).toEqual({ color: 'Branco' });
  });

  it('não seleciona nada em peça sem cor', () => {
    expect(defaultSelection(perfume)).toEqual({});
  });
});

describe('vitrine: tamanhos por cor', () => {
  it('lista só os tamanhos da cor escolhida, em ordem', () => {
    expect(sizesOf(camisa, 'Azul')).toEqual(['M', 'G']);
    expect(sizesOf(camisa, 'Branco')).toEqual(['P', 'M']);
  });

  it('sem cor, lista os tamanhos de todas as variantes', () => {
    expect(sizesOf(camisa)).toEqual(['P', 'M', 'G']);
  });
});

describe('vitrine: troca de cor', () => {
  it('desmarca o tamanho que não existe na nova cor e explica o motivo', () => {
    const r = selectionAfterColorChange(camisa, { color: 'Branco', size: 'P' }, 'Azul');
    expect(r.selection.color).toBe('Azul');
    expect(r.selection.size).toBeUndefined();
    expect(r.notice).toContain('O tamanho P não existe na cor Azul');
  });

  it('mantém o tamanho quando ele existe na nova cor', () => {
    const r = selectionAfterColorChange(camisa, { color: 'Branco', size: 'M' }, 'Azul');
    expect(r.selection).toEqual({ color: 'Azul', size: 'M' });
    expect(r.notice).toBeUndefined();
  });
});

describe('vitrine: busca da variante pela escolha', () => {
  it('encontra a variante pela combinação de cor e tamanho', () => {
    expect(findVariant(camisa, { color: 'Azul', size: 'G' })?.sku).toBe('C-G-AZ');
  });

  it('não encontra variante inexistente', () => {
    expect(findVariant(camisa, { color: 'Azul', size: 'P' })).toBeUndefined();
  });

  it('encontra a variante pelo volume quando a peça não tem cor', () => {
    expect(findVariant(perfume, { volume: '100 ml' })?.sku).toBe('PF-100');
  });
});
