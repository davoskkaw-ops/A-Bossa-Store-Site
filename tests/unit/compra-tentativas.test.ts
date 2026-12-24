import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Address } from '@/lib/data/types';
import { sameLines } from '@/lib/domain/cart';
import { usosDoCupomPorCliente } from '@/lib/domain/pricing';
import { buildCartQuote } from '@/components/store/cart-quote';
import { createCheckout } from '@/lib/services/checkout';
import { cancelarPedido } from '@/lib/services/fulfillment';
import { applyPaymentEvent, expireOverduePix } from '@/lib/services/payments';

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const customer = { id: 'u-test', name: 'Teste Um', email: 't@t.com' };
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const SKU = 'CAM-LIN-MAR-M';
const lines = [{ productId: 'p-camisa-linho', variantId: SKU, qty: 1 }];
const T0 = new Date('2026-12-23T12:00:00Z');
const min = (m: number) => new Date(T0.getTime() + m * 60_000);

const variante = () => getState().products.flatMap((p) => p.variants).find((v) => v.sku === SKU)!;
const pedido = (id: string) => getState().orders.find((o) => o.id === id)!;
const doCliente = () => getState().orders.filter((o) => o.customerId === customer.id);

async function comprar(key: string, now: Date, extra: Partial<Parameters<typeof createCheckout>[0]> = {}) {
  const r = await createCheckout({ customer, lines, address, method: 'pix', idempotencyKey: key, now, env, ...extra });
  if (!r.ok) throw new Error(r.errors.join(' '));
  return r;
}

beforeEach(() => {
  resetState();
  // Cópia própria: estes testes mudam preço e estoque direto no catálogo.
  getState().products = structuredClone(getState().products);
});

describe('uma compra é um pedido só', () => {
  it('confirmar a mesma sacola com um Pix aberto devolve o pedido aberto e não reserva de novo', async () => {
    const a = await comprar('chave-0001', T0);
    const proximo = getState().nextOrderNumber;
    const b = await comprar('chave-0002', min(5));
    expect(b.orderId).toBe(a.orderId);
    expect(b.jaAberto).toBe(true);
    expect(b.pix?.copyPaste).toBe(a.pix?.copyPaste);
    expect(doCliente()).toHaveLength(1);
    expect(getState().nextOrderNumber).toBe(proximo);
    expect(variante().reserved).toBe(1);
  });

  it('confirmações simultâneas com chaves diferentes criam um pedido só', async () => {
    const [a, b] = await Promise.all([comprar('chave-0001', T0), comprar('chave-0002', T0)]);
    expect(a.orderId).toBe(b.orderId);
    expect(doCliente()).toHaveLength(1);
    expect(variante().reserved).toBe(1);
  });

  it('sacola diferente ou outra pessoa criam outro pedido', async () => {
    const a = await comprar('chave-0001', T0);
    const b = await comprar('chave-0002', min(1), { lines: [{ ...lines[0], qty: 2 }] });
    const c = await comprar('chave-0003', min(1), { customer: { ...customer, id: 'u-outra' } });
    expect(new Set([a.orderId, b.orderId, c.orderId]).size).toBe(3);
    expect(variante().reserved).toBe(4);
  });

  it('trocar a forma de pagamento abre outra tentativa no mesmo pedido, sem reservar duas vezes', async () => {
    const a = await comprar('chave-0001', T0);
    const b = await comprar('chave-0002', min(5), { method: 'cartao' });
    expect(b.orderId).toBe(a.orderId);
    expect(b.orderNumber).toBe(a.orderNumber);
    expect(b.jaAberto).toBeUndefined();
    const o = pedido(a.orderId);
    expect(o.payment).toMatchObject({ method: 'cartao', status: 'pendente', idempotencyKey: 'chave-0002' });
    expect(o.payment.pixCopyPaste).toBeUndefined();
    expect(o.previousPayments).toHaveLength(1);
    expect(o.previousPayments![0]).toMatchObject({ method: 'pix', idempotencyKey: 'chave-0001' });
    expect(variante().reserved).toBe(1);
  });

  it('cartão em processamento não recebe uma segunda cobrança', async () => {
    const a = await comprar('chave-0001', T0, { method: 'cartao' });
    const b = await comprar('chave-0002', min(1), { method: 'pix' });
    expect(b.orderId).toBe(a.orderId);
    expect(pedido(a.orderId).payment.idempotencyKey).toBe('chave-0001');
  });

  it('a última unidade pode trocar de forma de pagamento: a reserva é da própria compra', async () => {
    variante().stock = 1;
    const a = await comprar('chave-0001', T0);
    const b = await comprar('chave-0002', min(5), { method: 'cartao' });
    expect(b.orderId).toBe(a.orderId);
    expect(variante()).toMatchObject({ stock: 1, reserved: 1 });
  });
});

describe('tentar de novo', () => {
  async function vencido() {
    const a = await comprar('chave-0001', T0);
    await expireOverduePix(min(31));
    expect(pedido(a.orderId).payment.status).toBe('expirado');
    return a;
  }

  it('abre nova tentativa no mesmo número, com identificador próprio e nova reserva', async () => {
    const a = await vencido();
    const b = await comprar('chave-0002', min(40), { pedidoId: a.orderId, lines: [] });
    expect(b.orderNumber).toBe(a.orderNumber);
    const o = pedido(a.orderId);
    expect(o.payment.status).toBe('pendente');
    expect(o.payment.providerRef).not.toBe(o.previousPayments![0].providerRef);
    expect(o.fulfillment).toBe('a_separar');
    expect(variante().reserved).toBe(1);
    expect(doCliente()).toHaveLength(1);
  });

  it('repetir o mesmo clique reaproveita a tentativa', async () => {
    const a = await vencido();
    const [b, c] = await Promise.all([
      comprar('chave-0002', min(40), { pedidoId: a.orderId }),
      comprar('chave-0002', min(40), { pedidoId: a.orderId }),
    ]);
    expect(b.orderId).toBe(c.orderId);
    expect(pedido(a.orderId).previousPayments).toHaveLength(1);
    expect(variante().reserved).toBe(1);
  });

  it('a mesma sacola confirmada depois do vencimento continua no mesmo pedido por um dia', async () => {
    const a = await vencido();
    expect((await comprar('chave-0002', min(60))).orderId).toBe(a.orderId);
    await expireOverduePix(min(120));
    expect((await comprar('chave-0003', min(60 * 25))).orderId).not.toBe(a.orderId);
  });

  it('usa o preço de agora e recusa quando o estoque acabou, sem perder o pedido', async () => {
    const a = await vencido();
    getState().products.find((p) => p.id === 'p-camisa-linho')!.priceCents = 20000;
    const velho = await createCheckout({ customer, lines: [], pedidoId: a.orderId, address, method: 'pix', idempotencyKey: 'chave-0002', expectedTotalCents: a.totals.totalCents, now: min(40), env });
    expect(velho.ok).toBe(false);
    if (!velho.ok) expect(velho.totalChanged?.totalCents).toBe(20000 + 1200);

    variante().stock = 0;
    const semEstoque = await createCheckout({ customer, lines: [], pedidoId: a.orderId, address, method: 'pix', idempotencyKey: 'chave-0003', now: min(40), env });
    expect(semEstoque.ok).toBe(false);
    if (!semEstoque.ok) expect(semEstoque.shortages).toHaveLength(1);
    expect(pedido(a.orderId).payment.idempotencyKey).toBe('chave-0001');
    expect(pedido(a.orderId).previousPayments).toBeUndefined();
    expect(variante().reserved).toBe(0);

    variante().stock = 5;
    await comprar('chave-0004', min(41), { pedidoId: a.orderId });
    expect(pedido(a.orderId).totalCents).toBe(20000 + 1200);
    expect(pedido(a.orderId).previousPayments![0].totalCents).toBe(18900 + 1200);
  });

  it('não retoma pedido de outra pessoa, cancelado ou já pago', async () => {
    const a = await vencido();
    const alheio = await createCheckout({ customer: { ...customer, id: 'u-outra' }, lines, pedidoId: a.orderId, address, method: 'pix', idempotencyKey: 'chave-0002', now: min(40), env });
    expect(alheio.ok).toBe(false);

    const b = await comprar('chave-0003', min(40), { pedidoId: a.orderId });
    await applyPaymentEvent({ eventId: 'e1', orderId: b.orderId, status: 'aprovado' }, min(41));
    const pago = await comprar('chave-0004', min(42), { pedidoId: a.orderId });
    expect(pago.paymentStatus).toBe('aprovado');
    expect(pedido(a.orderId).previousPayments).toHaveLength(1);

    const c = await comprar('chave-0005', min(43), { confirmarRepetida: true });
    cancelarPedido(getState(), c.orderId, 'Desisti da compra', 'cliente', min(44));
    const cancelado = await createCheckout({ customer, lines, pedidoId: c.orderId, address, method: 'pix', idempotencyKey: 'chave-0006', now: min(45), env });
    expect(cancelado.ok).toBe(false);
    expect((await comprar('chave-0007', min(46), { confirmarRepetida: true })).orderId).not.toBe(c.orderId);
  });

  it('o cupom com limite por pessoa vale na nova tentativa e conta um uso só', async () => {
    getState().coupons.push({ code: 'BOSSA10', percent: 10, minSubtotalCents: 0, expiresAt: min(60 * 24).toISOString(), active: true, perCustomerLimit: 1 });
    const a = await comprar('chave-0001', T0, { couponCode: 'BOSSA10' });
    const b = await comprar('chave-0002', min(5), { couponCode: 'bossa10', method: 'cartao' });
    expect(b.orderId).toBe(a.orderId);
    expect(b.totals.totalCents).toBe(a.totals.totalCents);
    expect(usosDoCupomPorCliente(getState().orders, 'BOSSA10', customer.id)).toBe(1);
    const outro = await createCheckout({ customer, lines: [{ ...lines[0], qty: 2 }], address, method: 'pix', couponCode: 'BOSSA10', idempotencyKey: 'chave-0003', now: min(6), env });
    expect(outro.ok).toBe(false);
  });
});

it('o pedido guarda o cupom aplicado, mesmo quando o desconto do Pix é maior', async () => {
  getState().settings = { ...getState().settings, pixDiscountPercent: 20 };
  getState().coupons.push({ code: 'BOSSA10', percent: 10, minSubtotalCents: 0, expiresAt: min(60 * 24).toISOString(), active: true });
  const a = await comprar('chave-0001', T0, { couponCode: ' bossa10 ' });
  expect(pedido(a.orderId)).toMatchObject({ couponCode: undefined, requestedCoupon: 'BOSSA10' });
});

describe('aviso de uma tentativa anterior', () => {
  it('recusa ou vencimento da tentativa antiga não derruba a atual', async () => {
    const a = await comprar('chave-0001', T0);
    const ref = pedido(a.orderId).payment.providerRef;
    await comprar('chave-0002', min(5), { method: 'cartao' });
    await applyPaymentEvent({ eventId: 'e1', orderId: a.orderId, providerRef: ref, status: 'expirado' }, min(31));
    const o = pedido(a.orderId);
    expect(o.payment).toMatchObject({ method: 'cartao', status: 'pendente' });
    expect(o.previousPayments![0].status).toBe('expirado');
    expect(variante().reserved).toBe(1);
  });

  it('Pix antigo pago com a atual em aberto: vale o pagamento recebido, em conciliação, sem baixar estoque duas vezes', async () => {
    const a = await comprar('chave-0001', T0);
    const ref = pedido(a.orderId).payment.providerRef;
    const antes = variante().stock;
    getState().products.find((p) => p.id === 'p-camisa-linho')!.priceCents = 20000;
    await comprar('chave-0002', min(5), { method: 'cartao' });
    const aviso = { eventId: 'e1', orderId: a.orderId, providerRef: ref, status: 'aprovado' as const, amountCents: a.totals.totalCents };
    await applyPaymentEvent(aviso, min(6));
    await applyPaymentEvent({ ...aviso, eventId: 'e2' }, min(7));
    const o = pedido(a.orderId);
    expect(o.payment).toMatchObject({ method: 'pix', status: 'aprovado', providerRef: ref });
    expect(o.totalCents).toBe(a.totals.totalCents);
    expect(o.reconciliationNeeded).toBe(true);
    expect(variante()).toMatchObject({ stock: antes - 1, reserved: 0 });
  });

  it('segundo pagamento de um pedido já pago vai para conciliação', async () => {
    const a = await comprar('chave-0001', T0);
    const ref = pedido(a.orderId).payment.providerRef;
    const antes = variante().stock;
    await comprar('chave-0002', min(5), { method: 'cartao' });
    await applyPaymentEvent({ eventId: 'e1', orderId: a.orderId, status: 'aprovado' }, min(6));
    expect(pedido(a.orderId).reconciliationNeeded).toBe(false);
    await applyPaymentEvent({ eventId: 'e2', providerRef: ref, status: 'aprovado', amountCents: a.totals.totalCents }, min(7));
    const o = pedido(a.orderId);
    expect(o.payment.method).toBe('cartao');
    expect(o.reconciliationNeeded).toBe(true);
    expect(o.previousPayments![0].status).toBe('aprovado');
    expect(variante().stock).toBe(antes - 1);
  });
});

describe('sacola com Pix aberto', () => {
  const cotar = (now: Date, extra: { lines?: typeof lines; pedidoId?: string; cliente?: string } = {}) =>
    buildCartQuote(getState(), extra.lines ?? lines, '50050000', '', 'pix', now, extra.cliente ?? customer.id, extra.pedidoId);

  it('avisa o Pix aberto e trata a reserva da própria compra como disponível', async () => {
    variante().stock = 1;
    const a = await comprar('chave-0001', T0);
    const q = cotar(min(5));
    expect(q.pixAberto).toMatchObject({ id: a.orderId, number: a.orderNumber, totalCents: a.totals.totalCents, situacao: 'pix', mesmaSacola: true });
    expect(q.canCheckout).toBe(true);
    expect(cotar(min(5), { cliente: 'u-outra' })).toMatchObject({ pixAberto: undefined, canCheckout: false });
    expect(cotar(min(5), { lines: [{ ...lines[0], qty: 2 }] })).toMatchObject({ canCheckout: false, pixAberto: { mesmaSacola: false } });
  });

  it('avisa também o cartão em processamento e o pagamento em conferência', async () => {
    const a = await comprar('chave-0001', T0, { method: 'cartao' });
    expect(cotar(min(5)).pixAberto).toMatchObject({ id: a.orderId, situacao: 'cartao', mesmaSacola: true, expiresAt: undefined });
    expect(cotar(min(5), { lines: [{ ...lines[0], qty: 2 }] }).pixAberto).toMatchObject({ id: a.orderId, situacao: 'cartao', mesmaSacola: false });
    await applyPaymentEvent({ eventId: 'e1', orderId: a.orderId, providerRef: 'mp-1', status: 'aprovado', amountCents: 100 }, min(6));
    expect(cotar(min(90)).pixAberto).toMatchObject({ id: a.orderId, situacao: 'conferencia', mesmaSacola: true });
    pedido(a.orderId).received!.decision = { result: 'aceito', by: 'Gestão', at: min(91).toISOString(), reason: 'Conferido' };
    pedido(a.orderId).payment.status = 'aprovado';
    expect(cotar(min(92)).pixAberto).toBeUndefined();
  });

  it('sem Pix no prazo não há aviso; retomando um pedido, valem os itens dele', async () => {
    const a = await comprar('chave-0001', T0);
    expect(cotar(min(31)).pixAberto).toBeUndefined();
    await expireOverduePix(min(31));
    const q = cotar(min(32), { lines: [{ ...lines[0], qty: 3 }], pedidoId: a.orderId });
    expect(q.items).toHaveLength(1);
    expect(q.items[0].qty).toBe(1);
  });
});

it('sameLines compara variantes e quantidades, sem depender da ordem', () => {
  const a = { productId: 'p', variantId: 'A', qty: 1 };
  const b = { productId: 'p', variantId: 'B', qty: 2 };
  expect(sameLines([a, b], [b, a])).toBe(true);
  expect(sameLines([a, a], [{ ...a, qty: 2 }])).toBe(true);
  expect(sameLines([a], [a, b])).toBe(false);
  expect(sameLines([a], [{ ...a, qty: 2 }])).toBe(false);
});
