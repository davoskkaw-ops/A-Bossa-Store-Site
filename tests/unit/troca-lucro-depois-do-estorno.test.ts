import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Exchange, Order } from '@/lib/data/types';
import { regraLucroTexto } from '@/lib/domain/finance';
import { resumoPeriodo } from '@/lib/services/admin-catalog';
import { atualizarProtocolo, registrarSaidaDaTroca } from '@/lib/services/atendimento';
import { registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const HOJE = new Date('2026-12-24T15:00:00.000Z');
const ANTEONTEM = '2026-12-22T15:00:00.000Z';
const ATOR = 'Gestão demonstração';
const CAMISA = 'CAM-LIN-MAR-M';
const BOLSA = 'BOL-COU-CAR';

let o: Order; // 2 camisas de R$ 100,00 (custo 30,00 + despesa 5,00) e 1 bolsa de R$ 200,00 (custo 80,00). Frete de R$ 12,00.
const lucro = (dias = 7, taxas = 0) => resumoPeriodo(getState(), HOJE, dias, taxas).lucroCents;
const devolver = (valorCents: number) => registrarReembolso(getState(), o.id, { valorCents, motivo: 'Cliente desistiu', chave: `d-${valorCents}` }, ATOR, HOJE);
const volume = (numero: number, skus: string[], shippedAt?: string) => ({ id: `vol-${numero}`, numero, skus, checkedSkus: [], photos: [], released: !!shippedAt, shippedAt });
const protocolo = (extra: Partial<Exchange>): string => {
  const t = { id: 'x', orderId: o.id, userId: o.customerId, protocolo: 'P-1', sku: CAMISA, qty: 2, motivo: 'm', status: 'aprovada', kind: 'troca', createdAt: ANTEONTEM, updatedAt: ANTEONTEM, ...extra } as Exchange;
  getState().exchanges.push(t);
  return t.id;
};
const VENDA = 2 * (10000 - 3500) + (20000 - 8000);

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  o = s.orders.find((x) => x.number === 1042)!;
  s.orders = [o];
  o.items = [
    { ...o.items[0], sku: CAMISA, variantId: CAMISA, qty: 2, unitPriceCents: 10000, unitCostCents: 3000, unitExpenseCents: 500 },
    { ...o.items[0], productId: 'p-bolsa-couro', sku: BOLSA, variantId: BOLSA, name: 'Bolsa de couro', qty: 1, unitPriceCents: 20000, unitCostCents: 8000, unitExpenseCents: undefined },
  ];
  Object.assign(o, { createdAt: ANTEONTEM, subtotalCents: 40000, discountCents: 0, shippingCents: 1200, totalCents: 41200, fulfillment: 'entregue', stockConsumed: true, reconciliationNeeded: false, refunds: undefined, packages: undefined });
  o.payment.status = 'aprovado';
});

describe('T4: estorno com parte dos volumes enviada', () => {
  it('só volta ao lucro o custo do que ficou na loja', () => {
    o.fulfillment = 'em_separacao';
    o.packages = [volume(1, [CAMISA], ANTEONTEM), volume(2, [BOLSA])];
    expect(lucro()).toBe(VENDA);
    devolver(41200);
    expect(lucro()).toBe(-2 * 3500);
    // A venda é de outro dia: hoje sai o valor das peças e volta o custo da bolsa.
    expect(lucro(1)).toBe(-40000 + 8000);
  });

  it('nada enviado: o pedido sai inteiro da conta, com as taxas', () => {
    o.fulfillment = 'em_separacao';
    o.packages = [volume(1, [CAMISA]), volume(2, [BOLSA])];
    devolver(41200);
    expect(lucro(7, 10)).toBe(0);
  });

  it('tudo entregue e nada de volta: o custo continua todo descontado', () => {
    devolver(41200);
    expect(lucro()).toBe(-2 * 3500 - 8000);
  });
});

describe('T4: o custo volta com a peça, no dia em que ela volta', () => {
  it('devolução: só as unidades que voltaram em condição de venda', () => {
    const id = protocolo({ kind: 'devolucao', refundCents: 20000 });
    devolver(20000);
    expect(lucro()).toBe(VENDA - 20000);
    expect(atualizarProtocolo(getState(), id, { status: 'concluida', texto: '', voltaram: 1 }, ATOR, HOJE).ok).toBe(true);
    expect(lucro()).toBe(VENDA - 20000 + 3500);
    expect(lucro(1)).toBe(-20000 + 3500);
  });

  it('troca: volta uma e sai outra, o lucro fica igual', () => {
    const id = protocolo({ qty: 1 });
    atualizarProtocolo(getState(), id, { status: 'concluida', texto: '', voltaram: 1, saida: { sku: 'CAM-LIN-MAR-G', qty: 1 } }, ATOR, HOJE);
    expect(lucro()).toBe(VENDA);
  });

  it('troca por defeito: a peça nova sai e a antiga não volta a ser vendida, então o custo dela sai do lucro', () => {
    const id = protocolo({ qty: 1 });
    atualizarProtocolo(getState(), id, { status: 'concluida', texto: '', voltaram: 0 }, ATOR, HOJE);
    expect(lucro()).toBe(VENDA - 3500);
  });

  it('troca antiga: o registro tardio da saída também acerta o custo, uma vez', () => {
    const id = protocolo({ qty: 1, status: 'concluida', restocked: { qty: 0, by: ATOR, at: ANTEONTEM } });
    registrarSaidaDaTroca(getState(), id, { sku: CAMISA, qty: 1 }, ATOR, HOJE);
    registrarSaidaDaTroca(getState(), id, { sku: CAMISA, qty: 1 }, ATOR, HOJE);
    expect(lucro()).toBe(VENDA - 3500);
  });
});

it('T4: a regra mostrada diz quando o custo volta', () => {
  expect(regraLucroTexto(4)).toMatch(/custo de uma peça só volta ao lucro quando ela volta ao estoque/i);
});
