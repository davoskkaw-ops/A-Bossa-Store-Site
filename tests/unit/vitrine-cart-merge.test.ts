import { describe, expect, it } from 'vitest';
import { acceptCurrentPrices, addLine, mergeLines, priceChanges } from '@/lib/domain/cart';

const stock = (available: Record<string, number>) => (productId: string, variantId: string) =>
  available[`${productId}:${variantId}`] ?? 0;

describe('sacola: união da sacola local com a da conta', () => {
  it('soma quantidades da mesma variante sem duplicar linhas', () => {
    const local = [{ productId: 'a', variantId: 'A-M', qty: 2 }];
    const saved = [{ productId: 'a', variantId: 'A-M', qty: 1 }];
    expect(mergeLines(local, saved, stock({ 'a:A-M': 10 }))).toEqual([{ productId: 'a', variantId: 'A-M', qty: 3 }]);
  });

  it('respeita o teto de estoque ao somar', () => {
    const local = [{ productId: 'a', variantId: 'A-M', qty: 5 }];
    const saved = [{ productId: 'a', variantId: 'A-M', qty: 3 }];
    expect(mergeLines(local, saved, stock({ 'a:A-M': 4 }))).toEqual([{ productId: 'a', variantId: 'A-M', qty: 4 }]);
  });

  it('mantém linhas da conta e acrescenta as novas da sacola local', () => {
    const local = [{ productId: 'b', variantId: 'B-P', qty: 1 }];
    const saved = [{ productId: 'a', variantId: 'A-M', qty: 1 }];
    const out = mergeLines(local, saved, stock({ 'a:A-M': 2, 'b:B-P': 2 }));
    expect(out).toEqual([
      { productId: 'a', variantId: 'A-M', qty: 1 },
      { productId: 'b', variantId: 'B-P', qty: 1 },
    ]);
  });

  it('descarta item sem estoque', () => {
    const local = [{ productId: 'c', variantId: 'C-G', qty: 1 }];
    expect(mergeLines(local, [], stock({}))).toEqual([]);
  });
});

describe('sacola: preço alterado desde que a peça entrou', () => {
  const precos: Record<string, number> = { a: 19000, b: 25000 };
  const atual = (productId: string) => precos[productId];

  it('registra o preço visto ao adicionar e não muda linhas antigas', () => {
    const out = addLine([], 'a', 'A-M', 1, 3, 18900);
    expect(out[0].unitPriceCents).toBe(18900);
    expect(addLine([{ productId: 'a', variantId: 'A-M', qty: 1 }], 'a', 'A-M', 1, 3, 99)[0].unitPriceCents).toBeUndefined();
  });

  it('aponta só as linhas cujo preço mudou', () => {
    const lines = [
      { productId: 'a', variantId: 'A-M', qty: 1, unitPriceCents: 18900 },
      { productId: 'b', variantId: 'B-P', qty: 1, unitPriceCents: 25000 },
      { productId: 'c', variantId: 'C-G', qty: 1 },
    ];
    expect(priceChanges(lines, atual)).toEqual([{ productId: 'a', variantId: 'A-M', fromCents: 18900, toCents: 19000 }]);
  });

  it('aceitar os preços atuais zera a diferença', () => {
    const lines = [{ productId: 'a', variantId: 'A-M', qty: 1, unitPriceCents: 18900 }];
    const aceitas = acceptCurrentPrices(lines, atual);
    expect(aceitas[0].unitPriceCents).toBe(19000);
    expect(priceChanges(aceitas, atual)).toEqual([]);
  });
});
