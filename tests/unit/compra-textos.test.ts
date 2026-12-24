// Textos que a pessoa lê ao longo da compra: histórico do pedido e avisos de preço.
import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import { avisoDePreco, priceChanges } from '@/lib/domain/cart';
import { eventosParaCliente } from '@/lib/domain/historico-cliente';
import { availableOf } from '@/lib/domain/stock';
import { planejarCompraNovamente } from '@/lib/services/atendimento';

const AT = '2026-07-01T12:00:00.000Z';

describe('histórico do pedido para quem comprou', () => {
  it('o Pix aparece como "Código Pix gerado.", sem falar de simulação, e o registro da gestão não muda', () => {
    const eventos = [
      { at: AT, text: 'Pix gerado em modo de simulação.' },
      { at: AT, text: 'Pix gerado.' },
    ];
    expect(eventosParaCliente(eventos, {}).map((e) => e.text)).toEqual(['Código Pix gerado.', 'Código Pix gerado.']);
    expect(eventos[0].text).toBe('Pix gerado em modo de simulação.');
  });
});

describe('aviso de preço alterado na sacola', () => {
  const linha = { productId: 'p-camisa-linho', variantId: 'v', qty: 2, unitPriceCents: 15900 };

  it('diz o preço de antes e o de agora, na lateral e na página', () => {
    const [mudanca] = priceChanges([linha], () => 18900);
    expect(avisoDePreco(mudanca).replaceAll('\u00a0', ' ')).toBe('Preço alterado: era R$ 159,00, agora R$ 189,00.');
  });

  it('sem mudança, ou sem o preço de antes guardado, não há aviso', () => {
    expect(priceChanges([linha], () => 15900)).toEqual([]);
    expect(priceChanges([{ ...linha, unitPriceCents: undefined }], () => 18900)).toEqual([]);
  });
});

describe('comprar novamente com preço diferente', () => {
  it('diz os dois valores em reais', () => {
    const state = createSeedState();
    const camisa = state.products.find((p) => p.id === 'p-camisa-linho')!;
    const variante = camisa.variants.find((v) => availableOf(v) > 0)!;
    camisa.priceCents = 17900;
    const item = { productId: camisa.id, variantId: variante.sku, sku: variante.sku, name: camisa.name, optionsLabel: '', unitPriceCents: 18900, qty: 1 };
    const { avisos } = planejarCompraNovamente(state, { items: [item] });
    expect(avisos.map((a) => a.detalhe.replaceAll('\u00a0', ' '))).toEqual(['O preço mudou de R$ 189,00 para R$ 179,00.']);
  });
});
