import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { diasDoPeriodo, janelaDosPedidos } from '@/components/admin/periodo';
import { movimentoDoPedido, regraLucroTexto } from '@/lib/domain/finance';
import { inicioDoPeriodo, resumoPeriodo, serieDiaria } from '@/lib/services/admin-catalog';
import { abrirContestacao, encerrarContestacao } from '@/lib/services/contestacao';
import { filtrarPedidos } from '@/lib/services/fulfillment';
import { registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const HOJE = new Date('2026-12-24T15:00:00.000Z');
const ANTEONTEM = '2026-12-22T15:00:00.000Z';
const ATOR = 'Gestão demonstração';

let o: Order; // Camisa de linho: R$ 189,00 com R$ 12,00 de frete; custo de R$ 72,00.
const devolver = (valorCents: number, chave = `d-${valorCents}`) => registrarReembolso(getState(), o.id, { valorCents, motivo: 'Etiqueta manchada', chave }, ATOR, HOJE);
const resumo = (dias = 7) => resumoPeriodo(getState(), HOJE, dias, 0);
const hoje = diasDoPeriodo('hoje');

/** Teste de aceite da página 16: o que o indicador diz é a soma do que ele abre. */
function indicadorBateComALista(dias: number) {
  const lista = filtrarPedidos(getState().orders, { pagamento: 'vendas', ...janelaDosPedidos(dias, HOJE), porPagina: 999 });
  const desde = inicioDoPeriodo(HOJE, dias);
  const soma = lista.itens.reduce((acc, x) => { const m = movimentoDoPedido(x, desde); return acc + m.vendaCents - m.devolvidoCents; }, 0);
  expect(resumo(dias).vendasCents).toBe(soma);
  expect(lista.movimentoCents).toBe(soma);
}

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  o = s.orders.find((x) => x.number === 1042)!;
  s.orders = [o];
  Object.assign(o, { createdAt: ANTEONTEM, fulfillment: 'entregue', stockConsumed: true, refunds: undefined, disputes: undefined });
  o.payment.status = 'aprovado';
});

describe('P3: devolução parcial sai das vendas, do ticket e do lucro', () => {
  it('no total do período', () => {
    expect(resumo()).toMatchObject({ vendasCents: 20100, ticketMedioCents: 20100, lucroCents: 11700, pagos: 1 });
    indicadorBateComALista(7);
    devolver(5000);
    expect(resumo()).toMatchObject({ vendasCents: 15100, ticketMedioCents: 15100, lucroCents: 6700, pagos: 1 });
    indicadorBateComALista(7);
  });

  it('no dia em que foi registrada, e não no dia da compra', () => {
    devolver(5000);
    const porDia = Object.fromEntries(serieDiaria(getState(), HOJE, 7).map((p) => [p.dia, p.vendasCents]));
    expect(porDia['2026-12-22']).toBe(20100);
    expect(porDia['2026-12-24']).toBe(-5000);
    expect(serieDiaria(getState(), HOJE, 7).reduce((acc, p) => acc + p.vendasCents, 0)).toBe(resumo().vendasCents);
    // "Hoje": a compra é de outro dia, mas a devolução é de hoje, e a lista abre o pedido que explica o número.
    expect(resumo(hoje)).toMatchObject({ vendasCents: -5000, pagos: 0, ticketMedioCents: null, lucroCents: -5000 });
    indicadorBateComALista(hoje);
  });

  it('devolução de pedido antigo não distorce o ticket dos pedidos do período', () => {
    const outro = structuredClone(o);
    Object.assign(outro, { id: 'ord-novo', number: 2000, createdAt: HOJE.toISOString() });
    getState().orders.push(outro);
    devolver(20000);
    expect(resumo(hoje)).toMatchObject({ vendasCents: 100, pagos: 1, ticketMedioCents: 20100 });
    indicadorBateComALista(hoje);
  });

  it('contestação perdida desconta igual', () => {
    abrirContestacao(getState(), o.id, { valorCents: 5000, motivo: 'Não reconhece', avisadaEm: '2026-12-24', chave: 'c' }, ATOR, HOJE);
    expect(resumo().vendasCents).toBe(20100);
    encerrarContestacao(getState(), o.id, { id: 'c', resultado: 'perdeu', observacao: 'Provedor decidiu' }, ATOR, HOJE);
    expect(resumo()).toMatchObject({ vendasCents: 15100, lucroCents: 6700 });
    indicadorBateComALista(7);
  });
});

describe('P3: estorno por inteiro', () => {
  it('peça que não saiu: o pedido sai inteiro da conta, sem prejuízo inventado', () => {
    o.fulfillment = 'a_separar';
    devolver(5000);
    devolver(15100);
    expect(o.payment.status).toBe('estornado');
    expect(resumo()).toMatchObject({ vendasCents: 0, lucroCents: 0, pagos: 0, ticketMedioCents: null, lucroIncompleto: false });
    indicadorBateComALista(7);
    const porDia = Object.fromEntries(serieDiaria(getState(), HOJE, 7).map((p) => [p.dia, p.vendasCents]));
    expect(porDia['2026-12-22']).toBe(20100);
    expect(porDia['2026-12-24']).toBe(-20100);
  });

  it('peça já entregue: o custo continua descontado, e o frete devolvido não entra no lucro', () => {
    devolver(20100);
    expect(o.payment.status).toBe('estornado');
    expect(resumo()).toMatchObject({ vendasCents: 0, lucroCents: -7200 });
  });

  it('pedido estornado sem registro por valor (anterior a ele) conta zero', () => {
    o.payment.status = 'estornado';
    o.fulfillment = 'cancelado';
    expect(resumo()).toMatchObject({ vendasCents: 0, lucroCents: 0 });
    indicadorBateComALista(7);
  });
});

it('P3: pedido não pago fica fora da lista de vendas, e a regra na tela fala das devoluções', () => {
  o.payment.status = 'pendente';
  expect(filtrarPedidos(getState().orders, { pagamento: 'vendas' }).total).toBe(0);
  expect(resumo().vendasCents).toBe(0);
  expect(regraLucroTexto(4)).toMatch(/devoluções.*no dia/i);
});
