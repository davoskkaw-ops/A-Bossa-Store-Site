import { describe, expect, it } from 'vitest';
import { nextExpression } from '@/lib/domain/bento';

describe('Bento: expressões por evento (BEN-18)', () => {
  it('sucesso (pedido concluído) deixa entusiasmado; item adicionado segue feliz', () => {
    expect(nextExpression('neutro', { type: 'order_confirmed' })).toBe('entusiasmado');
    expect(nextExpression('neutro', { type: 'item_added' })).toBe('feliz');
  });
});
