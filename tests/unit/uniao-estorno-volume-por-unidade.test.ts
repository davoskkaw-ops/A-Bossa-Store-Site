// União de T2 e T4 (estorno encerra o pedido) com X3 (volume por unidade): a mesma peça em dois volumes, um deles enviado.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { resumoPeriodo } from '@/lib/services/admin-catalog';
import { itensQueNaoSairam } from '@/lib/domain/packing';
import { registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const HOJE = new Date('2026-12-24T15:00:00.000Z');
const ANTEONTEM = '2026-12-22T15:00:00.000Z';
const CAMISA = 'CAM-LIN-MAR-M';

let o: Order; // 3 camisas de R$ 100,00, com custo de R$ 30,00 e despesa de R$ 5,00 cada. Sem frete.
const estoque = () => getState().products.flatMap((p) => p.variants).find((v) => v.sku === CAMISA)!.stock;
const volume = (numero: number, qty: number, shippedAt?: string) => ({ id: `vol-${numero}`, numero, skus: [CAMISA], qtys: { [CAMISA]: qty }, checkedSkus: [], photos: [], released: !!shippedAt, shippedAt });

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  o = s.orders.find((x) => x.number === 1042)!;
  s.orders = [o];
  o.items = [{ ...o.items[0], sku: CAMISA, variantId: CAMISA, qty: 3, unitPriceCents: 10000, unitCostCents: 3000, unitExpenseCents: 500 }];
  Object.assign(o, { createdAt: ANTEONTEM, subtotalCents: 30000, discountCents: 0, shippingCents: 0, totalCents: 30000, fulfillment: 'em_separacao', stockConsumed: true, reconciliationNeeded: false, refunds: undefined });
  o.payment.status = 'aprovado';
  o.packages = [volume(1, 1, ANTEONTEM), volume(2, 2)];
});

describe('estorno com a mesma peça em dois volumes e um deles já enviado', () => {
  it('voltam ao estoque as unidades do volume que ficou, e só o custo da que saiu continua no resultado', () => {
    const antes = estoque();
    registrarReembolso(getState(), o.id, { valorCents: 30000, motivo: 'Cliente desistiu', chave: 'd' }, 'Gestão', HOJE);
    expect(o).toMatchObject({ fulfillment: 'cancelado', stockConsumed: false });
    expect(estoque()).toBe(antes + 2);
    expect(resumoPeriodo(getState(), HOJE, 7, 0).lucroCents).toBe(-3500);
  });

  it('as unidades que ficaram são contadas por linha, também na divisão antiga', () => {
    expect(itensQueNaoSairam(o).map((i) => i.qty)).toEqual([2]);
    o.packages![1].shippedAt = ANTEONTEM;
    expect(itensQueNaoSairam(o)).toEqual([]);
    o.packages = [{ ...volume(1, 0, ANTEONTEM), qtys: undefined }];
    expect(itensQueNaoSairam(o)).toEqual([]);
  });
});
