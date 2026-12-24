import { describe, expect, it } from 'vitest';
import { andamentoDoPago } from '@/app/(loja)/conta/situacao';

describe('P9: frase do pedido pago conforme a etapa', () => {
  const ENTREGA = ['a_separar', 'em_separacao', 'embalado', 'enviado', 'entregue'] as const;

  it('só promete a separação a quem ainda espera por ela', () => {
    for (const retirada of [undefined, 'Rua X, das 9h às 17h']) {
      const frases = ENTREGA.map((fulfillment) => andamentoDoPago({ emConciliacao: false, fulfillment, retirada }));
      expect(frases.filter((f) => /segue para a separação/.test(f))).toEqual([frases[0]]);
      expect(new Set(frases).size).toBe(ENTREGA.length);
    }
  });

  it('pagamento que chegou depois do prazo não promete a separação', () => {
    expect(andamentoDoPago({ fulfillment: 'a_separar', emConciliacao: true })).toContain('a loja está conferindo o pedido');
  });

  it('a retirada fala em retirar, e a entrega em enviar', () => {
    expect(andamentoDoPago({ emConciliacao: false, fulfillment: 'enviado', retirada: 'Rua X' })).toBe('O pedido já está disponível para retirada.');
    expect(andamentoDoPago({ emConciliacao: false, fulfillment: 'entregue', retirada: 'Rua X' })).toBe('O pedido já foi retirado.');
    expect(andamentoDoPago({ emConciliacao: false, fulfillment: 'enviado' })).toBe('O pedido já foi enviado.');
    expect(andamentoDoPago({ emConciliacao: false, fulfillment: 'entregue' })).toBe('O pedido já foi entregue.');
  });
});
