import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { listarAvisos } from '@/lib/services/reposicao';

function comAviso(): StoreState {
  const s = structuredClone(createSeedState());
  s.restockRequests = [{ id: 'r1', productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-GG', email: 'ana@exemplo.com', authorization: '', createdAt: '2026-12-24T12:00:00.000Z' }];
  return s;
}
const total = (q: string) => listarAvisos(comAviso(), { q, situacao: 'todas' }).contagens.todas;

describe('busca dos avisos de reposição', () => {
  it.each(['camisa marfim', 'GG camisa', 'marfim, linho', 'camisa de linho marfim gg', 'CAMÍSA', 'marf', ''])('"%s" acha a opção', (q) => expect(total(q)).toBe(1));
  it.each(['camisa preta', 'marfim M', 'blazer'])('"%s" não acha', (q) => expect(total(q)).toBe(0));
});
