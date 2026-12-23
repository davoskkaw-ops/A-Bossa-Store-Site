import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import type { CartLine } from '@/lib/domain/cart';
import { availableOf } from '@/lib/domain/stock';
import { buildCartQuote } from '@/components/store/cart-quote';

const now = new Date('2026-12-23T12:00:00Z');
const CEP_LOCAL = '50000000';
const CEP_FORA = '01310100';

function primeiraDisponivel(state: StoreState) {
  for (const product of state.products) {
    if (product.status !== 'publicado') continue;
    for (const variant of product.variants) {
      if (availableOf(variant) > 0) return { product, variant };
    }
  }
  throw new Error('Seed sem peça disponível para o teste');
}

describe('buildCartQuote: sacola calculada no servidor', () => {
  it('calcula o subtotal pelo preço do servidor e soma o frete local', () => {
    const state = createSeedState();
    const { product, variant } = primeiraDisponivel(state);
    const quote = buildCartQuote(state, [{ productId: product.id, variantId: variant.sku, qty: 2 }], CEP_LOCAL, '', 'cartao', now);

    expect(quote.subtotalCents).toBe(product.priceCents * 2);
    expect(quote.shipping.status).toBe('ok');
    expect(quote.totals).not.toBeNull();
    const frete = quote.shipping.status === 'ok' ? quote.shipping.priceCents : 0;
    expect(quote.totals?.totalCents).toBe(quote.subtotalCents + frete);
    expect(quote.canCheckout).toBe(true);
  });

  it('aceita CEP com pontuação', () => {
    const state = createSeedState();
    const { product, variant } = primeiraDisponivel(state);
    const quote = buildCartQuote(state, [{ productId: product.id, variantId: variant.sku, qty: 1 }], '50.000-000', '', 'pix', now);
    expect(quote.shipping.status).toBe('ok');
  });

  it('sem CEP não mostra total e não libera a compra', () => {
    const state = createSeedState();
    const { product, variant } = primeiraDisponivel(state);
    const quote = buildCartQuote(state, [{ productId: product.id, variantId: variant.sku, qty: 1 }], '', '', 'pix', now);
    expect(quote.shipping.status).toBe('sem_cep');
    expect(quote.totals).toBeNull();
    expect(quote.canCheckout).toBe(false);
  });

  it('fora da área de entrega o frete fica indisponível e nunca vira frete zero', () => {
    const state = createSeedState();
    const { product, variant } = primeiraDisponivel(state);
    const quote = buildCartQuote(state, [{ productId: product.id, variantId: variant.sku, qty: 1 }], CEP_FORA, '', 'pix', now);
    expect(quote.shipping.status).toBe('indisponivel');
    expect(quote.totals).toBeNull();
    expect(quote.canCheckout).toBe(false);
  });

  it('quantidade acima do estoque bloqueia a compra', () => {
    const state = createSeedState();
    const { product, variant } = primeiraDisponivel(state);
    const qty = availableOf(variant) + 1;
    const quote = buildCartQuote(state, [{ productId: product.id, variantId: variant.sku, qty }], CEP_LOCAL, '', 'cartao', now);
    expect(quote.items[0]?.status).toBe('estoque_insuficiente');
    expect(quote.canCheckout).toBe(false);
  });

  it('item que não está publicado aparece como indisponível e não soma no subtotal', () => {
    const state = createSeedState();
    const lines: CartLine[] = [{ productId: 'produto-inexistente', variantId: 'sku-inexistente', qty: 1 }];
    const quote = buildCartQuote(state, lines, CEP_LOCAL, '', 'cartao', now);
    expect(quote.items[0]?.status).toBe('indisponivel');
    expect(quote.subtotalCents).toBe(0);
    expect(quote.canCheckout).toBe(false);
  });
});
