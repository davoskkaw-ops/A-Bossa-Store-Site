import { expect, it } from 'vitest';
import type { Product } from '@/lib/data/types';
import { createSeedState } from '@/lib/data/seed';
import { linhasFinanceiro, sugestaoNoCsv } from '@/lib/services/admin-catalog';

const peca = (costCents: number | undefined): Product => ({ ...createSeedState().products[0], costCents });
const naPlanilha = (custo: number | undefined, margem: number | undefined, taxas = 0) => sugestaoNoCsv(linhasFinanceiro([peca(custo)], taxas, margem)[0]);

it('a planilha do Financeiro diz o que falta para sugerir o preço: custo, margem ou os dois', () => {
  expect(naPlanilha(7200, 50)).toBe('144,00');
  expect(naPlanilha(undefined, 50)).toBe('sem custo');
  expect(naPlanilha(7200, undefined)).toBe('sem margem-alvo');
  expect(naPlanilha(undefined, undefined)).toBe('sem custo e sem margem-alvo');
  expect(naPlanilha(7200, 60, 40)).toBe('bloqueado');
});
