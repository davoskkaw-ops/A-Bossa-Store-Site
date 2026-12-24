// Textos que a pessoa lê ao longo da compra: histórico do pedido e avisos de preço.
import { describe, expect, it } from 'vitest';
import { avisoDePreco, priceChanges } from '@/lib/domain/cart';
import { eventosParaCliente } from '@/lib/domain/historico-cliente';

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
