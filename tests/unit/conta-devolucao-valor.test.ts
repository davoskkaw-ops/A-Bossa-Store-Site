// Devolução só fica concluída quando o dinheiro registrado no pedido, depois da abertura, cobre o valor prometido.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { faltaDevolver } from '@/lib/domain/atendimento';
import { atualizarProtocolo, solicitarTroca } from '@/lib/services/atendimento';
import { registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const INICIO = new Date('2026-12-24T12:00:00.000Z').getTime();
const minuto = (n: number) => new Date(INICIO + n * 60_000);
const SKU = 'CAM-LIN-MAR-M';
let o: Order;
const doPedido = () => getState().exchanges.filter((t) => t.orderId === o.id);
const pedir = (n: number, kind = 'devolucao') => {
  expect(solicitarTroca(getState(), o.customerId, o.id, { kind, sku: SKU, qty: 1, motivo: `Não serviu ${n}` }, minuto(n)).ok).toBe(true);
  const t = doPedido().at(-1)!;
  expect(atualizarProtocolo(getState(), t.id, { status: 'aprovada', texto: '' }, 'Gestão', minuto(n)).ok).toBe(true);
  return t;
};
const concluir = (id: string, n: number) => atualizarProtocolo(getState(), id, { status: 'concluida', texto: '', voltaram: 0 }, 'Gestão', minuto(n));
const devolver = (valorCents: number, n: number) =>
  expect(registrarReembolso(getState(), o.id, { valorCents, motivo: 'Devolução da peça', chave: `r-${n}` }, 'Gestão', minuto(n)).ok).toBe(true);

beforeEach(() => {
  resetState();
  o = getState().orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'entregue', refunds: undefined, disputes: undefined, subtotalCents: 56700, discountCents: 5670, shippingCents: 1200, totalCents: 52230 });
  o.payment.status = 'aprovado';
  o.items = [{ ...o.items[0], productId: 'p-camisa-linho', variantId: SKU, sku: SKU, unitPriceCents: 18900, qty: 3 }];
});

describe('concluir devolução', () => {
  it('valor menor que o prometido não conclui, e a recusa diz quanto falta', () => {
    const t = pedir(0);
    expect(t.refundCents).toBe(17010);
    devolver(1000, 5);
    const r = concluir(t.id, 6);
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.erro.replace(/\u00a0/g, ' ')).toBe('Ainda falta devolver R$ 160,10 dos R$ 170,10 desta devolução. Registre em Ações, no pedido #1042, antes de concluir.');
    expect(t.status).toBe('aprovada');
  });

  it('várias devoluções parciais somam: conclui quando cobrem o valor', () => {
    const t = pedir(0);
    devolver(1000, 5);
    devolver(16009, 6);
    expect(concluir(t.id, 7).ok).toBe(false);
    devolver(1, 8);
    expect(concluir(t.id, 9).ok).toBe(true);
  });

  it('dinheiro devolvido antes da abertura não conta', () => {
    devolver(17010, 0);
    const t = pedir(5);
    expect(faltaDevolver(o, t, doPedido())).toBe(17010);
    expect(concluir(t.id, 6).ok).toBe(false);
  });

  it('a mesma devolução de dinheiro não conclui dois protocolos', () => {
    const a = pedir(0);
    const b = pedir(1);
    devolver(17010, 5);
    expect(concluir(a.id, 6).ok).toBe(true);
    expect(faltaDevolver(o, b, doPedido())).toBe(17010);
    expect(concluir(b.id, 7).ok).toBe(false);
    devolver(17010, 8);
    expect(concluir(b.id, 9).ok).toBe(true);
  });

  it('concluir primeiro o mais novo não deixa o mais antigo usar o dinheiro dele', () => {
    const a = pedir(0);
    devolver(10000, 2);
    const b = pedir(3);
    devolver(17010, 5);
    expect(concluir(b.id, 6).ok).toBe(true);
    expect(faltaDevolver(o, a, doPedido())).toBe(7010);
    devolver(7010, 7);
    expect(concluir(a.id, 8).ok).toBe(true);
  });

  it('o dinheiro usado pelo mais antigo, devolvido antes do segundo, não atrapalha o segundo', () => {
    const a = pedir(0);
    devolver(17010, 1);
    const b = pedir(2);
    devolver(17010, 3);
    expect(concluir(a.id, 4).ok).toBe(true);
    expect(faltaDevolver(o, b, doPedido())).toBe(0);
    expect(concluir(b.id, 5).ok).toBe(true);
  });

  it('devolver o pedido inteiro cobre qualquer protocolo dele', () => {
    const a = pedir(0);
    const b = pedir(1);
    devolver(52230, 5);
    expect(o.payment.status).toBe('estornado');
    expect(concluir(a.id, 6).ok && concluir(b.id, 6).ok).toBe(true);
  });

  it('troca sem devolução de dinheiro não exige valor', () => {
    const t = pedir(0, 'troca');
    expect(faltaDevolver(o, t, doPedido())).toBe(0);
    expect(concluir(t.id, 1).ok).toBe(true);
  });
});
