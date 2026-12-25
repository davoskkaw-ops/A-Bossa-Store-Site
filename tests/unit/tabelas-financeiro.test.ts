import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { FinanceEntry } from '@/lib/data/types';
import type { Divergencia } from '@/lib/domain/finance';
import { linhasFinanceiro, type LinhaFinanceiro } from '@/lib/services/admin-catalog';
import { filtrarDivergencias, filtrarLancamentos, filtrarPrecos } from '@/lib/services/listas-da-gestao';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T15:00:00.000Z');
const lancamento = (n: number, extra: Partial<FinanceEntry> = {}): FinanceEntry => ({
  id: `fin-${n}`, kind: 'saida', label: `Conta ${n}`, amountCents: 1000 + n, date: '2026-12-24', actor: 'Gestão', createdAt: `2026-12-24T12:${String(n).padStart(2, '0')}:00.000Z`, ...extra,
});

describe('lançamentos do Financeiro', () => {
  const lista = [
    ...Array.from({ length: 23 }, (_, i) => lancamento(i)),
    lancamento(40, { kind: 'custo_fixo', label: 'Aluguel do galpão', date: '2026-12-18' }),
    lancamento(41, { kind: 'custo_fixo', label: 'Aluguel do galpão', date: '2026-12-17' }),
    lancamento(42, { kind: 'reserva', label: 'Reserva de janeiro', date: '2027-01-05' }),
  ];

  it('do mais novo para o mais antigo, em páginas que não repetem nem perdem linha', () => {
    const paginas = [1, 2].map((pagina) => filtrarLancamentos(lista, { pagina, agora: AGORA }));
    expect(paginas[0]).toMatchObject({ total: 26, deTotal: 26, pagina: 1, paginas: 2 });
    expect(paginas[0].itens.map((e) => e.id).slice(0, 2)).toEqual(['fin-42', 'fin-22']);
    expect(new Set(paginas.flatMap((p) => p.itens.map((e) => e.id))).size).toBe(26);
    expect(filtrarLancamentos(lista, { pagina: 99, agora: AGORA }).pagina).toBe(2);
    expect(filtrarLancamentos(lista, { pagina: NaN, agora: AGORA }).pagina).toBe(1);
  });

  it('combina descrição, tipo e período, com ou sem acento', () => {
    const ids = (f: object) => filtrarLancamentos(lista, { agora: AGORA, ...f }).itens.map((e) => e.id);
    expect(ids({ q: 'galpao ALUGUEL' })).toEqual(['fin-40', 'fin-41']);
    expect(ids({ q: 'aluguel', dias: 7 })).toEqual(['fin-40']);
    expect(ids({ tipo: 'reserva' })).toEqual(['fin-42']);
    // Um lançamento marcado para o mês que vem não é de "hoje" nem dos últimos dias.
    expect(ids({ tipo: 'reserva', dias: 30 })).toEqual([]);
    expect(filtrarLancamentos(lista, { q: 'nada disso', agora: AGORA })).toMatchObject({ total: 0, deTotal: 26, pagina: 1, paginas: 1 });
  });

  it('lista vazia', () => {
    expect(filtrarLancamentos([], { agora: AGORA })).toMatchObject({ itens: [], total: 0, deTotal: 0, paginas: 1 });
  });
});

describe('preço e margem', () => {
  let linhas: LinhaFinanceiro[];
  beforeEach(() => {
    const [a, b, c] = createSeedState().products;
    linhas = linhasFinanceiro([{ ...a, name: 'Camisa de algodão', costCents: 100 }, { ...b, name: 'Calça', costCents: undefined }, { ...c, name: 'Bolsa', costCents: 100 }], 0, undefined, { [a.category]: 50 });
  });

  it('acha por nome e pelo que falta', () => {
    const nomes = (f: object) => filtrarPrecos(linhas, f).itens.map((l) => l.nome);
    expect(nomes({})).toHaveLength(3);
    expect(nomes({ q: 'algodao' })).toEqual(['Camisa de algodão']);
    expect(nomes({ dados: 'sem_custo' })).toEqual(['Calça']);
    expect(nomes({ dados: 'completo' })).toContain('Camisa de algodão');
    expect([...nomes({ dados: 'completo' }), ...nomes({ dados: 'sem_custo' }), ...nomes({ dados: 'sem_margem' })].sort()).toEqual(['Bolsa', 'Calça', 'Camisa de algodão']);
  });

  it('a planilha leva todas as linhas do filtro, e não só a página', () => {
    const muitas = Array.from({ length: 25 }, (_, i) => ({ ...linhas[0], id: `p${i}` }));
    const r = filtrarPrecos(muitas, { pagina: 2 });
    expect(r.itens).toHaveLength(10);
    expect(r.todas).toHaveLength(25);
  });
});

describe('conciliação', () => {
  const divergencias: Divergencia[] = Array.from({ length: 23 }, (_, i) => ({ orderId: `ord-${i}`, number: 1040 + i, tipo: i % 2 ? 'contestacao_aberta' : 'conciliacao_pendente', texto: i % 2 ? 'Cobrança em contestação' : 'Pagamento a conferir no pedido' }));

  it('acha pelo número do pedido, com ou sem #, e pelo motivo', () => {
    expect(filtrarDivergencias(divergencias, { q: '#1042' }).itens.map((d) => d.number)).toEqual([1042]);
    expect(filtrarDivergencias(divergencias, { q: 'cobranca' }).total).toBe(11);
    expect(filtrarDivergencias(divergencias, { motivo: 'conciliacao_pendente' }).total).toBe(12);
    expect(filtrarDivergencias(divergencias, { q: '1042', motivo: 'contestacao_aberta' }).total).toBe(0);
    expect(filtrarDivergencias(divergencias, { pagina: 2 })).toMatchObject({ pagina: 2, paginas: 2, total: 23, deTotal: 23 });
  });
});
