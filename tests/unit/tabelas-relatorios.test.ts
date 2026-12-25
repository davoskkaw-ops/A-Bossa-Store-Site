import { expect, it, vi } from 'vitest';
import type { PontoSerie } from '@/lib/services/admin-catalog';
import { filtrarDias } from '@/lib/services/listas-da-gestao';

vi.mock('server-only', () => ({}));

const serie: PontoSerie[] = Array.from({ length: 30 }, (_, i) => ({ dia: `2026-12-${String(i + 1).padStart(2, '0')}`, rotulo: '', pedidos: i === 3 ? 1 : 0, vendasCents: i === 9 ? -5000 : 0 }));

it('relatório por dia: do mais novo para o mais antigo, em páginas, e só os dias com pedido, venda ou devolução', () => {
  const todos = filtrarDias(serie, { pagina: 2 });
  expect(todos).toMatchObject({ total: 30, deTotal: 30, paginas: 2 });
  expect(todos.itens.at(-1)!.dia).toBe('2026-12-01');
  // Um dia que só teve devolução também tem movimento.
  expect(filtrarDias(serie, { comMovimento: true }).todas.map((p) => p.dia)).toEqual(['2026-12-10', '2026-12-04']);
  expect(filtrarDias(serie.slice(20), { comMovimento: true })).toMatchObject({ total: 0, deTotal: 10 });
});
