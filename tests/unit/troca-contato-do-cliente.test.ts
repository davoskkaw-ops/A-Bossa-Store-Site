import { expect, it } from 'vitest';
import { telefone } from '@/components/admin/format';

it('T6: telefone escrito como a pessoa lê, celular ou fixo; outro formato fica como está', () => {
  expect(telefone('81999990000')).toBe('(81) 99999-0000');
  expect(telefone('8133330000')).toBe('(81) 3333-0000');
  expect(telefone('123')).toBe('123');
});
