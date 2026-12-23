import { describe, expect, it } from 'vitest';
import { baseElegivelCupom, cuponsElegiveisParaCliente, couponDiscountFor, usosDoCupomPorCliente, validateCoupon, computeTotals } from '@/lib/domain/pricing';
import { suggestPrice, estimatedProfitCents, resumoLancamentos, conciliarPedidos } from '@/lib/domain/finance';
import { reserveStock } from '@/lib/domain/stock';
import { createSeedState } from '@/lib/data/seed';
import type { Coupon, FinanceEntry, Order } from '@/lib/data/types';

const AGORA = new Date('2026-06-10T12:00:00-03:00');
const settings = { pixDiscountPercent: 0, discountsAccumulate: false };
const base: Coupon = { code: 'TESTE', percent: 10, minSubtotalCents: 0, expiresAt: '2026-12-31T23:59:59-03:00', active: true };

describe('promoções: período, limite por pessoa e categorias (P-36, P-37, P-39)', () => {
  it('recusa cupom que ainda não começou e aceita depois do início', () => {
    const c = { ...base, startsAt: '2026-07-01T00:00:00-03:00' };
    expect(validateCoupon(c, 10000, AGORA)).toBe('Este cupom ainda não está válido.');
    expect(validateCoupon(c, 10000, new Date('2026-07-02T00:00:00-03:00'))).toBeNull();
  });

  it('bloqueia quando o cliente já usou o limite por pessoa', () => {
    const c = { ...base, perCustomerLimit: 1 };
    expect(validateCoupon(c, 10000, AGORA, { usosDoCliente: 0 })).toBeNull();
    expect(validateCoupon(c, 10000, AGORA, { usosDoCliente: 1 })).toBe('Você já usou este cupom o número máximo de vezes.');
  });

  it('desconto por categoria incide só sobre os itens elegíveis', () => {
    const c = { ...base, categories: ['camisa'] };
    const itens = [
      { category: 'camisa', totalCents: 18900 },
      { category: 'bolsa', totalCents: 24900 },
    ];
    expect(baseElegivelCupom(c, 43800, itens)).toBe(18900);
    expect(couponDiscountFor(c, 43800, itens)).toBe(1890);
    expect(validateCoupon(c, 43800, AGORA, { itens: [{ category: 'bolsa', totalCents: 24900 }] })).toBe(
      'Este cupom não vale para os itens da sacola.',
    );
  });

  it('computeTotals usa a base elegível e respeita o limite por cliente', () => {
    const c = { ...base, categories: ['camisa'], perCustomerLimit: 2 };
    const t = computeTotals({
      subtotalCents: 43800,
      shippingCents: 1200,
      method: 'cartao',
      coupon: c,
      couponCode: 'TESTE',
      settings,
      now: AGORA,
      itens: [
        { category: 'camisa', totalCents: 18900 },
        { category: 'bolsa', totalCents: 24900 },
      ],
      usosDoCliente: 0,
    });
    expect(t.couponDiscountCents).toBe(1890);
    expect(t.totalCents).toBe(43800 - 1890 + 1200);
    const bloqueado = computeTotals({ ...{ subtotalCents: 43800, shippingCents: 0, method: 'cartao', coupon: c, couponCode: 'TESTE', settings, now: AGORA, itens: [{ category: 'camisa', totalCents: 18900 }], usosDoCliente: 2 } });
    expect(bloqueado.couponError).toBe('Você já usou este cupom o número máximo de vezes.');
  });

  it('cupons elegíveis para o cliente excluem os já esgotados e os de outro período', () => {
    const state = createSeedState();
    const cliente = 'u-cliente-demo';
    const pedido = { ...state.orders[0], customerId: cliente, couponCode: 'UNICO', payment: { ...state.orders[0].payment, status: 'aprovado' as const } } as Order;
    const cupons: Coupon[] = [
      { ...base, code: 'UNICO', perCustomerLimit: 1 },
      { ...base, code: 'FUTURO', startsAt: '2027-01-01T00:00:00-03:00' },
      { ...base, code: 'ABERTO' },
    ];
    expect(usosDoCupomPorCliente([pedido], 'unico', cliente)).toBe(1);
    const lista = cuponsElegiveisParaCliente(cupons, [pedido], cliente, AGORA).map((c) => c.code);
    expect(lista).toEqual(['ABERTO']);
  });
});

describe('preço e lucro com despesas unitárias e margem por categoria (P-45, P-51)', () => {
  it('soma custo e despesas antes de dividir pelo denominador', () => {
    const r = suggestPrice({ costCents: 7200, unitExpenseCents: 800, feesPercent: 10, marginPercent: 30 });
    expect(r).toEqual({ status: 'ok', priceCents: Math.ceil(8000 / 0.6) });
  });

  it('sem margem da categoria o preço fica incompleto', () => {
    expect(suggestPrice({ costCents: 7200, feesPercent: 10, marginPercent: undefined }).status).toBe('incompleto');
  });

  it('lucro desconta despesas unitárias e taxas', () => {
    expect(estimatedProfitCents({ priceCents: 10000, costCents: 4000, feesPercent: 10, unitExpenseCents: 500 })).toBe(10000 - 4000 - 500 - 1000);
  });
});

describe('lançamentos e conciliação (P-49, P-50)', () => {
  it('separa custos fixos, variáveis, entradas, saídas e reservas e calcula o saldo livre', () => {
    const e = (kind: FinanceEntry['kind'], amountCents: number, date: string): FinanceEntry => ({
      id: `${kind}-${amountCents}`,
      kind,
      label: 'x',
      amountCents,
      date,
      actor: 'teste',
      createdAt: `${date}T00:00:00.000Z`,
    });
    const r = resumoLancamentos(
      [e('entrada', 50000, '2026-06-01'), e('custo_fixo', 10000, '2026-06-02'), e('custo_variavel', 3000, '2026-06-03'), e('saida', 2000, '2026-06-04'), e('reserva', 5000, '2026-06-05'), e('entrada', 9999, '2026-05-01')],
      '2026-06-01',
      '2026-06-30',
    );
    expect(r).toMatchObject({ entradasCents: 50000, custosFixosCents: 10000, custosVariaveisCents: 3000, saidasCents: 2000, reservasCents: 5000, saldoLivreCents: 30000, quantidade: 5 });
  });

  it('aponta divergências: estorno sem referência, cancelado com pagamento e conciliação pendente', () => {
    const state = createSeedState();
    const o = { ...state.orders[0] };
    const divergentes: Order[] = [
      { ...o, id: 'x1', payment: { ...o.payment, status: 'estornado' }, estornoRef: undefined },
      { ...o, id: 'x2', fulfillment: 'cancelado', payment: { ...o.payment, status: 'aprovado' } },
      { ...o, id: 'x3', reconciliationNeeded: true },
    ];
    const tipos = conciliarPedidos(divergentes).map((d) => `${d.orderId}:${d.tipo}`);
    expect(tipos).toEqual(expect.arrayContaining(['x1:estorno_sem_referencia', 'x2:cancelado_com_pagamento', 'x3:conciliacao_pendente']));
  });
});

describe('estoque: teste de última unidade (T07a)', () => {
  it('duas compras da última unidade: só a primeira reserva', () => {
    const state = createSeedState();
    const produto = state.products.find((p) => p.variants.length > 0)!;
    const v = produto.variants[0];
    const sobra = v.stock - v.reserved;
    const items = [{ productId: produto.id, variantId: v.sku, qty: sobra }];
    const primeira = reserveStock(state.products, items);
    expect(primeira.ok).toBe(true);
    if (!primeira.ok) return;
    const segunda = reserveStock(primeira.products, [{ productId: produto.id, variantId: v.sku, qty: 1 }]);
    expect(segunda.ok).toBe(false);
  });
});
