import { beforeEach, describe, expect, it } from 'vitest';
import { listarClientes } from '@/components/admin/clientes';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { movimentoDoPedido, resumoConciliacao, valorDaVendaCents } from '@/lib/domain/finance';
import { resumoPeriodo, serieDiaria } from '@/lib/services/admin-catalog';

// Um lugar só diz quanto a loja recebeu pelo pedido: vendas, ticket, lucro, série, recebido e total do cliente vêm dele.
const HOJE = new Date('2026-12-24T15:00:00.000Z');
let o: Order; // R$ 189,00 e R$ 12,00 de frete; custo de R$ 72,00.

beforeEach(() => {
  resetState();
  const s = getState();
  o = structuredClone(s.orders.find((x) => x.number === 1042)!);
  o.createdAt = '2026-12-23T15:00:00.000Z';
  s.orders = [o];
});

const tudo = () => {
  const s = getState();
  const r = resumoPeriodo(s, HOJE, 7);
  return {
    vendas: r.vendasCents,
    ticket: r.ticketMedioCents,
    lucro: r.lucroCents,
    serie: serieDiaria(s, HOJE, 7).reduce((soma, p) => soma + p.vendasCents, 0),
    movimento: movimentoDoPedido(o).vendaCents,
    recebido: resumoConciliacao(s.orders).recebidoCents,
    cliente: listarClientes(s).find((c) => c.id === o.customerId)!.pagoCents,
  };
};
const iguais = (valor: number, lucro: number) => ({ vendas: valor, ticket: valor, lucro, serie: valor, movimento: valor, recebido: valor, cliente: valor });

describe('valor de venda do pedido', () => {
  it('é o total do pedido, igual em todas as telas', () => {
    expect(valorDaVendaCents(o)).toBe(20100);
    expect(tudo()).toEqual(iguais(20100, 11700));
  });

  it('recebido a menos ou a mais entra inteiro nas vendas e no lucro', () => {
    o.totalCents = 20000;
    expect(tudo()).toEqual(iguais(20000, 11600));
    o.totalCents = 20300;
    expect(tudo()).toEqual(iguais(20300, 11900));
  });

  it('estorno antes do envio zera a venda e o lucro também com valor diferente', () => {
    o.totalCents = 20000;
    o.payment.status = 'estornado';
    o.fulfillment = 'cancelado';
    expect(resumoPeriodo(getState(), HOJE, 7, 10)).toMatchObject({ vendasCents: 0, lucroCents: 0 });
  });
});
