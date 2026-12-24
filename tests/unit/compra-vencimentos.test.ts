import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { read } from '@/lib/data/repository';
import { getState, resetState } from '@/lib/data/store';
import type { Address } from '@/lib/data/types';
import { createCheckout } from '@/lib/services/checkout';

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const T0 = new Date('2026-12-23T12:00:00Z');
const SKU = 'CAM-LIN-MAR-M';

const reservado = () => read((s) => s.products.flatMap((p) => p.variants).find((v) => v.sku === SKU)!.reserved);
const situacao = (id: string) => read((s) => s.orders.find((o) => o.id === id)!.payment.status);

beforeEach(() => {
  resetState();
  vi.useFakeTimers({ now: T0, toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('prazos vencidos aplicados pela leitura', () => {
  it('qualquer leitura libera a reserva depois de 15 minutos e encerra o Pix depois de 30, sem ninguém abrir o pedido', async () => {
    const r = await createCheckout({
      customer: { id: 'u-test', name: 'Teste', email: 't@t.com' },
      lines: [{ productId: 'p-camisa-linho', variantId: SKU, qty: 1 }],
      address, method: 'pix', idempotencyKey: 'varrer-01', now: T0, env,
    });
    if (!r.ok) throw new Error('checkout deveria passar');
    expect(await reservado()).toBe(1);
    vi.setSystemTime(T0.getTime() + 16 * 60_000);
    expect(await reservado()).toBe(0);
    expect(await situacao(r.orderId)).toBe('pendente');
    vi.setSystemTime(T0.getTime() + 31 * 60_000);
    expect(await situacao(r.orderId)).toBe('expirado');
    expect(await reservado()).toBe(0);
  });

  it('varre no máximo a cada 30 segundos', async () => {
    await read(() => null);
    const pedido = getState().orders.find((o) => o.payment.method === 'pix')!;
    pedido.payment = { ...pedido.payment, status: 'pendente', expiresAt: new Date(T0.getTime() - 1000).toISOString() };
    vi.setSystemTime(T0.getTime() + 29_000);
    expect(await situacao(pedido.id)).toBe('pendente');
    vi.setSystemTime(T0.getTime() + 30_000);
    expect(await situacao(pedido.id)).toBe('expirado');
  });
});
