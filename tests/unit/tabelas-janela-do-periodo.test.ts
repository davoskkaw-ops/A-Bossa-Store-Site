import { beforeEach, describe, expect, it, vi } from 'vitest';
import { diasDoPeriodo, janelaDosPedidos, PERIODOS } from '@/components/admin/periodo';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { inicioDoPeriodo, resumoPeriodo, serieDiaria } from '@/lib/services/admin-catalog';
import { filtrarPedidos } from '@/lib/services/fulfillment';

vi.mock('server-only', () => ({}));

// O caso do conferente: 31/12 às 10h36 no Recife, com compras em 24/12 à tarde (sete dias corridos, mas o oitavo dia de calendário).
const AGORA = new Date('2026-12-31T13:36:00.000Z');
let base: Order;

function comPedidosEm(...datas: string[]) {
  getState().orders = datas.map((createdAt, i) => ({ ...structuredClone(base), id: `ord-t${i}`, number: 3000 + i, createdAt }));
}

beforeEach(() => {
  resetState();
  base = getState().orders.find((o) => o.payment.status === 'aprovado')!;
  Object.assign(base, { refunds: undefined, disputes: undefined, received: undefined });
});

/** O indicador, a série do gráfico (a mesma da tabela e do CSV) e a lista de Pedidos contam a mesma coisa. */
function tudoBate(dias: number) {
  const s = getState();
  const resumo = resumoPeriodo(s, AGORA, dias);
  const serie = serieDiaria(s, AGORA, dias);
  const janela = janelaDosPedidos(dias, AGORA);
  const lista = filtrarPedidos(s.orders, { ...janela, porPagina: 999 });
  const vendas = filtrarPedidos(s.orders, { ...janela, pagamento: 'vendas', porPagina: 999 });
  expect(serie.reduce((soma, p) => soma + p.pedidos, 0)).toBe(resumo.pedidos);
  expect(serie.reduce((soma, p) => soma + p.vendasCents, 0)).toBe(resumo.vendasCents);
  expect(lista.total).toBe(resumo.pedidos);
  expect(vendas.movimentoCents).toBe(resumo.vendasCents);
  return resumo.pedidos;
}

describe('janela dos períodos do painel', () => {
  it('"Últimos 7 dias" são hoje e os seis dias anteriores, no horário do Recife', () => {
    comPedidosEm('2026-12-24T17:00:00.000Z', '2026-12-25T02:59:59.999Z', '2026-12-25T03:00:00.000Z', '2026-12-31T13:00:00.000Z');
    expect(new Date(inicioDoPeriodo(AGORA, 7)).toISOString()).toBe('2026-12-25T03:00:00.000Z');
    expect(tudoBate(7)).toBe(2);
  });

  it('todos os períodos usam a mesma janela no indicador, na série e na lista', () => {
    const dia = 86_400_000;
    comPedidosEm(...Array.from({ length: 100 }, (_, i) => new Date(AGORA.getTime() - i * dia).toISOString()));
    for (const p of PERIODOS) expect(tudoBate(diasDoPeriodo(p))).toBe(p === 'hoje' ? 1 : Number(p));
  });

  it('perto da meia-noite o dia é o do Recife, e não o de Londres', () => {
    const quaseMeiaNoite = new Date('2026-12-31T02:30:00.000Z'); // 30/12, 23h30 no Recife
    expect(new Date(inicioDoPeriodo(quaseMeiaNoite, 1)).toISOString()).toBe('2026-12-30T03:00:00.000Z');
    const meiaNoiteEmPonto = new Date('2026-12-31T03:00:00.000Z');
    expect(new Date(inicioDoPeriodo(meiaNoiteEmPonto, 7)).toISOString()).toBe('2026-12-25T03:00:00.000Z');
    expect(janelaDosPedidos(1, meiaNoiteEmPonto).dias).toBe(0);
  });
});
