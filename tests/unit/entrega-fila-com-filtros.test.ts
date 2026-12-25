import { beforeEach, describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { Order, StoreState } from '@/lib/data/types';
import { voltaDaExpedicao } from '@/lib/domain/volta-expedicao';
import { filaExpedicao, filtrarFila } from '@/lib/services/fulfillment';

let s: StoreState;
beforeEach(() => {
  s = structuredClone(createSeedState());
  const base = s.orders.find((o) => o.number === 1042)!;
  s.orders = Array.from({ length: 23 }, (_, i): Order => ({
    ...structuredClone(base),
    id: `ord-${2000 + i}`,
    number: 2000 + i,
    customerName: i === 4 ? 'Júlia Conceição' : 'Ana Lima',
    fulfillment: i < 12 ? 'a_separar' : i < 20 ? 'em_separacao' : 'embalado',
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString(),
  }));
});
const numeros = (r: { itens: Order[] }) => r.itens.map((o) => o.number);

describe('fila da expedição: busca, situação e páginas', () => {
  it('dez por página, do mais antigo para o mais novo, e a página que não existe cai na última', () => {
    const p1 = filtrarFila(s.orders);
    expect(p1).toMatchObject({ total: 23, naFila: 23, pagina: 1, paginas: 3 });
    expect(numeros(p1)).toEqual(filaExpedicao(s.orders).slice(0, 10).map((o) => o.number));
    expect(numeros(filtrarFila(s.orders, { pagina: 3 }))).toEqual([2020, 2021, 2022]);
    expect(filtrarFila(s.orders, { pagina: 99 }).pagina).toBe(3);
    expect(filtrarFila(s.orders, { pagina: Number('abc') }).pagina).toBe(1);
  });

  it.each([
    ['número', '2004', [2004]],
    ['número com #', '#2004', [2004]],
    ['cliente sem acento', 'julia conceicao', [2004]],
    ['palavras em qualquer ordem', 'conceicao marfim julia linho', [2004]],
    ['código da variação', 'cam-lin-mar-m 2004', [2004]],
    ['sem resultado', 'relógio', []],
  ])('busca por %s', (_nome, q, esperado) => {
    expect(numeros(filtrarFila(s.orders, { q }))).toEqual(esperado);
  });

  it('a situação filtra junto com a busca, e o total da fila continua à vista', () => {
    expect(filtrarFila(s.orders, { situacao: 'em_separacao' })).toMatchObject({ total: 8, naFila: 23, paginas: 1 });
    expect(filtrarFila(s.orders, { situacao: 'embalado', q: 'julia' })).toMatchObject({ total: 0, naFila: 23 });
    s.orders[4].disputes = [{ id: 'd1', openedAt: s.orders[4].createdAt, openedBy: 'Gestão', reason: 'x', amountCents: 100 } as never];
    expect(numeros(filtrarFila(s.orders, { situacao: 'retida' }))).toEqual([2004]);
  });

  it('o que não está na fila não aparece nem pela busca', () => {
    s.orders[0].payment.status = 'pendente';
    s.orders[1].reconciliationNeeded = true;
    s.orders[2].fulfillment = 'enviado';
    expect(filtrarFila(s.orders, { q: '2000' }).total + filtrarFila(s.orders, { q: '2001' }).total + filtrarFila(s.orders, { q: '2002' }).total).toBe(0);
    expect(filtrarFila([], { q: 'ana' })).toMatchObject({ total: 0, naFila: 0, pagina: 1, paginas: 1 });
  });
});

describe('volta para a mesma página da fila', () => {
  it('aceita só o endereço da própria fila, com os filtros', () => {
    expect(voltaDaExpedicao('/admin/expedicao?q=ana&situacao=embalado&pagina=2')).toBe('/admin/expedicao?q=ana&situacao=embalado&pagina=2');
    expect(voltaDaExpedicao('/admin/expedicao')).toBe('/admin/expedicao');
  });

  it.each([
    undefined, '', 'https://exemplo.test/admin/expedicao', '//exemplo.test/admin/expedicao', '/\\exemplo.test', 'javascript:alert(1)',
    '/admin/expedicao/../../sair', '/admin/expedicao/../clientes', '/admin/expedicao.exemplo.test', '/admin/expedicao@exemplo.test', '/admin/clientes?volta=/admin/expedicao',
    ' /admin/expedicao', ['/admin/expedicao?pagina=2', 'https://exemplo.test'],
  ])('fora disso, volta ao começo da fila: %s', (raw) => {
    expect(voltaDaExpedicao(raw as string)).toBe('/admin/expedicao');
  });
});
