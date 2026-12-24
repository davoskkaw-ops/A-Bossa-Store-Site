// "Comprar novamente" com estoque menor que o do pedido: a frase concorda com a quantidade que resta.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import { planejarCompraNovamente } from '@/lib/services/atendimento';

vi.mock('server-only', () => ({}));

const SKU = 'CAM-LIN-MAR-M';
const detalheCom = (restam: number, pedidas: number) => {
  const state = getState();
  const variante = state.products.find((p) => p.id === 'p-camisa-linho')!.variants.find((v) => v.sku === SKU)!;
  Object.assign(variante, { stock: restam, reserved: 0 });
  const base = state.orders.find((o) => o.number === 1042)!.items[0];
  const { avisos, linhas } = planejarCompraNovamente(state, { items: [{ ...base, productId: 'p-camisa-linho', variantId: SKU, sku: SKU, qty: pedidas }] });
  return { frase: avisos.find((a) => a.motivo === 'parcial')?.detalhe, qty: linhas[0]?.qty };
};

beforeEach(() => resetState());

describe('quantidade reduzida ao comprar novamente', () => {
  it('uma unidade restante fica no singular', () => {
    expect(detalheCom(1, 3)).toEqual({ frase: 'Resta 1 unidade das 3 do pedido.', qty: 1 });
  });

  it('mais de uma unidade restante fica no plural', () => {
    expect(detalheCom(2, 3)).toEqual({ frase: 'Restam 2 unidades das 3 do pedido.', qty: 2 });
  });

  it('com estoque para tudo, não há aviso de quantidade', () => {
    expect(detalheCom(3, 3)).toEqual({ frase: undefined, qty: 3 });
  });
});
