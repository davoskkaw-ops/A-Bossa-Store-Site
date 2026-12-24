import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order, Product } from '@/lib/data/types';
import { custosDoItem, regraLucroTexto } from '@/lib/domain/finance';
import { resumoPeriodo } from '@/lib/services/admin-catalog';

// Lucro da Visão geral e dos Relatórios: cumpre a regra escrita na tela, com o custo e a despesa do dia da venda.
const HOJE = new Date('2026-12-24T15:00:00.000Z');
let o: Order; // Camisa de linho, 1 unidade: R$ 189,00; custo de R$ 72,00.
let p: Product;
const lucro = (taxas = 0) => resumoPeriodo(getState(), HOJE, 7, taxas).lucroCents;

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  p = s.products.find((x) => x.id === 'p-camisa-linho')!;
  p.costCents = 5000;
  p.unitExpenseCents = undefined;
  o = structuredClone(s.orders.find((x) => x.number === 1042)!);
  o.createdAt = '2026-12-23T15:00:00.000Z';
  s.orders = [o];
});

describe('lucro do período', () => {
  it('desconta a despesa unitária de cada unidade vendida', () => {
    expect(lucro()).toBe(13900);
    p.unitExpenseCents = 2000;
    expect(lucro()).toBe(11900);
    o.items[0].qty = 3;
    expect(lucro()).toBe(3 * 11900);
  });

  it('cumpre a regra da tela: preço − custo − despesas − taxas − descontos, sem frete', () => {
    p.unitExpenseCents = 2000;
    Object.assign(o, { discountCents: 1000, shippingCents: 9900, totalCents: 18900 - 1000 + 9900 });
    expect(lucro(10)).toBe(18900 - 5000 - 2000 - 1890 - 1000);
  });

  it('mudar o custo ou a despesa da peça depois da venda não muda o pedido que guardou os dois', () => {
    Object.assign(o.items[0], { unitCostCents: 5000, unitExpenseCents: 2000 });
    p.costCents = 9000;
    p.unitExpenseCents = 4000;
    expect(lucro()).toBe(11900);
  });

  it('pedido antigo, sem os campos, usa os valores atuais da peça', () => {
    p.costCents = 9000;
    p.unitExpenseCents = 2000;
    expect(lucro()).toBe(7900);
  });

  it('peça sem despesa no dia da venda não herda a despesa cadastrada depois', () => {
    o.items[0].unitCostCents = 5000;
    p.unitExpenseCents = 2000;
    expect(lucro()).toBe(13900);
  });

  it('peça sem custo deixa o lucro incompleto; o custo guardado no pedido completa', () => {
    p.costCents = undefined;
    expect(resumoPeriodo(getState(), HOJE, 7)).toMatchObject({ lucroIncompleto: true, produtosSemCusto: [p.name], lucroCents: 0 });
    o.items[0].unitCostCents = 5000;
    expect(resumoPeriodo(getState(), HOJE, 7)).toMatchObject({ lucroIncompleto: false, lucroCents: 13900 });
  });

  it('pedido estornado antes do envio sai inteiro da conta, com despesa e tudo', () => {
    p.unitExpenseCents = 2000;
    o.payment.status = 'estornado';
    o.fulfillment = 'cancelado';
    expect(lucro(10)).toBe(0);
  });
});

it('custos do item: peça fora do catálogo sem custo guardado fica sem custo', () => {
  expect(custosDoItem(o.items[0], undefined)).toEqual({ costCents: undefined, unitExpenseCents: 0 });
});

it('a regra mostrada diz de quando são o custo e a despesa', () => {
  expect(regraLucroTexto(4)).toMatch(/custo e despesas são os do dia da venda/i);
});
