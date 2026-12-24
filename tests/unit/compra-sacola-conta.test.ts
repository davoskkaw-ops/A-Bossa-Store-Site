// Sacola guardada na conta: união sem somar, conta certa e esvaziamento depois do pagamento.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { Order, StoreState } from '@/lib/data/types';
import { linhasValidas, mergeLines } from '@/lib/domain/cart';
import { esvaziarSacolaPaga, guardarSacola } from '@/lib/services/sacola';

const camisa = { productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 2 };
const bolsa = { productId: 'p-bolsa-couro', variantId: 'BOL-COU-CAF', qty: 1 };

const sessao = vi.hoisted(() => ({ id: null as string | null }));
vi.mock('@/lib/auth/session', () => ({ getSessionUser: async () => (sessao.id ? { id: sessao.id } : null) }));

let state: StoreState;
const cliente = () => state.users.find((u) => u.roles.includes('cliente'))!;
const outra = () => state.users.filter((u) => u.roles.includes('cliente'))[1]!;

beforeEach(() => {
  state = createSeedState();
  (globalThis as unknown as { __bossaStoreState?: StoreState }).__bossaStoreState = state;
  sessao.id = null;
});

describe('união da sacola do navegador com a da conta', () => {
  it('a mesma variante vira uma linha só, com a maior quantidade, nunca a soma', () => {
    expect(mergeLines([{ ...camisa, qty: 1 }], [camisa])).toEqual([camisa]);
    expect(mergeLines([{ ...camisa, qty: 3 }], [camisa])).toEqual([{ ...camisa, qty: 3 }]);
  });

  it('repetir a união não muda nada', () => {
    const uma = mergeLines([camisa], [bolsa]);
    expect(uma).toEqual([bolsa, camisa]);
    expect(mergeLines([camisa], uma)).toEqual(uma);
  });

  it('mantém o preço visto primeiro, para a mudança de preço ser avisada', () => {
    expect(mergeLines([{ ...camisa, unitPriceCents: 17900 }], [{ ...camisa, unitPriceCents: 18900 }])[0]!.unitPriceCents).toBe(18900);
  });

  it('descarta linha fora do formato e junta repetidas', () => {
    expect(linhasValidas([camisa, { ...camisa, qty: 1 }, { ...bolsa, qty: 0 }, { ...bolsa, qty: 1.5 }, { ...bolsa, qty: 99 }, null, 'x', { productId: 1 }])).toEqual([camisa]);
    expect(linhasValidas({ length: 3 })).toEqual([]);
  });
});

describe('sacola guardada na conta', () => {
  it('grava, une e recusa peça que não existe', () => {
    guardarSacola(state, cliente(), [camisa], false);
    expect(guardarSacola(state, cliente(), [{ ...camisa, qty: 1 }, bolsa, { productId: 'p-camisa-linho', variantId: 'INVENTADA', qty: 1 }], true)).toEqual([camisa, bolsa]);
    expect(guardarSacola(state, cliente(), [bolsa], false)).toEqual([bolsa]);
  });

  it('compra paga esvazia a sacola da conta só quando é a mesma', () => {
    const pedido = { customerId: cliente().id, items: [{ ...camisa, sku: camisa.variantId }] } as unknown as Order;
    cliente().cart = [camisa, bolsa];
    esvaziarSacolaPaga(state, pedido);
    expect(cliente().cart).toEqual([camisa, bolsa]);
    cliente().cart = [camisa];
    esvaziarSacolaPaga(state, pedido);
    expect(cliente().cart).toEqual([]);
  });
});

describe('/api/sacola', () => {
  const put = async (corpo: unknown) => {
    const { PUT } = await import('@/app/api/sacola/route');
    return PUT(new Request('http://loja/api/sacola', { method: 'PUT', body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) }));
  };

  it('sem sessão não lê nem grava', async () => {
    const { GET } = await import('@/app/api/sacola/route');
    expect(await (await GET()).json()).toEqual({ conta: null, linhas: [] });
    expect((await put({ conta: cliente().id, linhas: [camisa] })).status).toBe(401);
    expect(cliente().cart).toBeUndefined();
  });

  it('não grava a sacola de uma pessoa na conta de outra', async () => {
    sessao.id = outra().id;
    expect((await put({ conta: cliente().id, linhas: [camisa] })).status).toBe(409);
    expect(outra().cart).toBeUndefined();
  });

  it('recusa corpo ilegível ou grande demais', async () => {
    sessao.id = cliente().id;
    expect((await put('{')).status).toBe(400);
    expect((await put('null')).status).toBe(409);
    expect((await put(' '.repeat(30_000))).status).toBe(413);
  });

  it('a conta conectada lê o que gravou', async () => {
    sessao.id = cliente().id;
    expect((await put({ conta: sessao.id, linhas: [camisa] })).status).toBe(200);
    const { GET } = await import('@/app/api/sacola/route');
    const r = await GET();
    expect(r.headers.get('Cache-Control')).toContain('no-store');
    expect(await r.json()).toEqual({ conta: sessao.id, linhas: [camisa] });
  });
});
