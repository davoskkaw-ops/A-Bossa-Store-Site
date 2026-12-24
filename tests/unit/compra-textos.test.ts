// Textos que a pessoa lê ao longo da compra: histórico do pedido.
import { describe, expect, it } from 'vitest';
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
