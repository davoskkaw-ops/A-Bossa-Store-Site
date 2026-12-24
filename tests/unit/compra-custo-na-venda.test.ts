import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toOrderView } from '@/components/store/data';
import { getState, resetState } from '@/lib/data/store';
import type { Address } from '@/lib/data/types';
import { createCheckout } from '@/lib/services/checkout';

vi.mock('server-only', () => ({}));

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const T0 = new Date('2026-12-23T12:00:00Z');
const peca = () => getState().products.find((p) => p.id === 'p-camisa-linho')!;
const comprar = async (key: string, extra: { pedidoId?: string; now?: Date; method?: 'pix' | 'cartao' } = {}) => {
  const r = await createCheckout({
    customer: { id: 'u-test', name: 'Teste', email: 't@t.com' }, lines: [{ productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 1 }],
    address, method: 'pix', idempotencyKey: key, now: T0, env: { NODE_ENV: 'test' } as NodeJS.ProcessEnv, ...extra,
  });
  if (!r.ok) throw new Error(r.errors.join());
  return getState().orders.find((o) => o.id === r.orderId)!;
};

beforeEach(() => {
  resetState();
  getState().products = structuredClone(getState().products);
});

describe('P11: custo e despesa da unidade no dia da venda', () => {
  it('o pedido guarda os valores da peça, e mudar a peça depois não muda o pedido', async () => {
    Object.assign(peca(), { costCents: 7000, unitExpenseCents: 350 });
    const o = await comprar('custo-1');
    expect(o.items[0]).toMatchObject({ unitCostCents: 7000, unitExpenseCents: 350 });
    Object.assign(peca(), { costCents: 9900, unitExpenseCents: 500 });
    expect(o.items[0]).toMatchObject({ unitCostCents: 7000, unitExpenseCents: 350 });
  });

  it('peça sem custo informado: o pedido não inventa zero', async () => {
    Object.assign(peca(), { costCents: undefined, unitExpenseCents: undefined });
    const o = await comprar('custo-2');
    expect(o.items[0].unitCostCents).toBeUndefined();
    expect(o.items[0].unitExpenseCents).toBeUndefined();
  });

  it('a nova tentativa cobra outra vez e guarda o custo daquele momento', async () => {
    Object.assign(peca(), { costCents: 7000 });
    const o = await comprar('custo-3');
    Object.assign(peca(), { costCents: 9900 });
    await comprar('custo-4', { pedidoId: o.id, method: 'cartao', now: new Date(T0.getTime() + 60_000) });
    expect(o.items[0].unitCostCents).toBe(9900);
    expect(o.previousPayments![0].items[0].unitCostCents).toBe(7000);
  });

  it('o custo não chega ao que o cliente recebe', async () => {
    Object.assign(peca(), { costCents: 7000, unitExpenseCents: 350 });
    expect(JSON.stringify(toOrderView(await comprar('custo-5'), getState().products))).not.toMatch(/7000|cost|expense/i);
  });
});
