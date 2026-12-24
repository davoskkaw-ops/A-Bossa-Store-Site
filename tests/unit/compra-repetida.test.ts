import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Address } from '@/lib/data/types';
import { createCheckout, type CheckoutInput } from '@/lib/services/checkout';
import { applyPaymentEvent } from '@/lib/services/payments';

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const SKU = 'CAM-LIN-MAR-M';
const T0 = new Date('2026-12-23T12:00:00Z');
const min = (m: number) => new Date(T0.getTime() + m * 60_000);
const peca = () => getState().products.flatMap((p) => p.variants).find((v) => v.sku === SKU)!;
const pedidos = () => getState().orders.length;

let cliente: { id: string; name: string; email: string };
const comprar = (key: string, now: Date, extra: Partial<CheckoutInput> = {}) =>
  createCheckout({
    customer: cliente, lines: [{ productId: 'p-camisa-linho', variantId: SKU, qty: 1 }], address, method: 'pix',
    idempotencyKey: key, now, env: { NODE_ENV: 'test' } as NodeJS.ProcessEnv, ...extra,
  });
let paga: { orderId: string; orderNumber: number };

beforeEach(async () => {
  resetState();
  getState().products = structuredClone(getState().products);
  peca().stock = 10;
  const u = getState().users.find((x) => x.roles.includes('cliente'))!;
  cliente = { id: u.id, name: u.name, email: u.email };
  const r = await comprar('janela-a', T0);
  if (!r.ok) throw new Error(r.errors.join());
  paga = { orderId: r.orderId, orderNumber: r.orderNumber };
  await applyPaymentEvent({ eventId: 'pago', orderId: r.orderId, status: 'aprovado', amountCents: r.totals.totalCents }, min(2));
});

describe('P6: a mesma sacola que acabou de ser paga', () => {
  it('não vira outro pedido sem uma confirmação própria', async () => {
    const [antes, reservado] = [pedidos(), peca().reserved];
    const r = await comprar('janela-b', min(3));
    expect(r).toMatchObject({ ok: false, jaComprada: paga });
    expect(pedidos()).toBe(antes);
    expect(peca().reserved).toBe(reservado);
  });

  it('com a confirmação própria, cria o segundo pedido', async () => {
    const r = await comprar('janela-b', min(3), { confirmarRepetida: true });
    expect(r).toMatchObject({ ok: true, duplicate: false, orderNumber: paga.orderNumber + 1 });
  });

  it('a mesma chave da compra paga continua levando ao pedido dela', async () => {
    expect(await comprar('janela-a', min(3))).toMatchObject({ ok: true, duplicate: true, orderId: paga.orderId });
  });

  it('outra sacola, outra pessoa ou outro dia seguem direto', async () => {
    expect((await comprar('outra-sacola', min(3), { lines: [{ productId: 'p-camisa-linho', variantId: SKU, qty: 2 }] })).ok).toBe(true);
    expect((await comprar('outra-pessoa', min(4), { customer: { id: 'u-outra', name: 'Outra', email: 'o@t.com' } })).ok).toBe(true);
    expect((await comprar('outro-dia', min(25 * 60))).ok).toBe(true);
  });

  it('o segundo pedido ainda aberto é retomado, sem nova pergunta', async () => {
    const segundo = await comprar('janela-b', min(3), { confirmarRepetida: true });
    if (!segundo.ok) throw new Error(segundo.errors.join());
    expect(await comprar('janela-c', min(4))).toMatchObject({ ok: true, orderId: segundo.orderId, jaAberto: true });
  });
});
