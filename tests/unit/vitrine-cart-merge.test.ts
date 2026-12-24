import { describe, expect, it } from 'vitest';
import { acceptCurrentPrices, addLine, priceChanges } from '@/lib/domain/cart';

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
