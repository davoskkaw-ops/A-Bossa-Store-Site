import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/pagamentos/webhook/route';
import { getState, resetState } from '@/lib/data/store';
import { signBody } from '@/lib/payments/webhook-signature';
import { createCheckout } from '@/lib/services/checkout';
import type { Order } from '@/lib/data/types';

const SECRET = 'segredo-de-teste-com-tamanho-suficiente';
const URL_WEBHOOK = 'http://localhost/api/pagamentos/webhook';
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };

beforeEach(() => {
  resetState();
  vi.stubEnv('MERCADO_PAGO_WEBHOOK_SECRET', SECRET);
  vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function criarPedido(key: string): Promise<Order> {
  const r = await createCheckout({
    customer: { id: 'u-test', name: 'Teste', email: 't@t.com' },
    lines: [{ productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 1 }],
    address,
    method: 'pix',
    idempotencyKey: key,
    now: new Date(),
    env,
  });
  if (!r.ok) throw new Error('checkout deveria passar');
  return getState().orders.find((o) => o.id === r.orderId)!;
}

function aviso(body: string, signature?: string): Request {
  const headers: Record<string, string> = {};
  if (signature !== undefined) headers['x-signature'] = signature;
  return new Request(URL_WEBHOOK, { method: 'POST', body, headers });
}

function statusDoPedido(id: string) {
  return getState().orders.find((o) => o.id === id)!.payment.status;
}

describe('webhook de pagamento: assinatura', () => {
  it('sem assinatura responde 401 e não muda o pedido', async () => {
    const pedido = await criarPedido('wh-sem-assinatura');
    const body = JSON.stringify({ id: 'evt-1', type: 'payment', data: { id: 'pay-1', status: 'approved', external_reference: pedido.id } });
    const res = await POST(aviso(body));
    expect(res.status).toBe(401);
    expect(statusDoPedido(pedido.id)).toBe('pendente');
  });

  it('assinatura inválida responde 401', async () => {
    const pedido = await criarPedido('wh-assinatura-errada');
    const body = JSON.stringify({ id: 'evt-2', type: 'payment', data: { id: 'pay-2', status: 'approved', external_reference: pedido.id } });
    const res = await POST(aviso(body, signBody(body, 'outro-segredo-qualquer-com-tamanho')));
    expect(res.status).toBe(401);
    expect(statusDoPedido(pedido.id)).toBe('pendente');
  });

  it('assinatura de corpo alterado também é recusada', async () => {
    const pedido = await criarPedido('wh-corpo-alterado');
    const original = JSON.stringify({ id: 'evt-3', type: 'payment', data: { id: 'pay-3', status: 'rejected', external_reference: pedido.id } });
    const adulterado = original.replace('rejected', 'approved');
    const res = await POST(aviso(adulterado, signBody(original, SECRET)));
    expect(res.status).toBe(401);
    expect(statusDoPedido(pedido.id)).toBe('pendente');
  });
});

describe('webhook de pagamento: evento repetido', () => {
  it('aprova uma vez; o mesmo evento de novo responde 200 sem efeito', async () => {
    const pedido = await criarPedido('wh-repetido');
    const body = JSON.stringify({ id: 'evt-10', type: 'payment', data: { id: 'pay-10', status: 'approved', external_reference: pedido.id, transaction_amount: 201 } });
    const assinatura = signBody(body, SECRET);

    const primeiro = await POST(aviso(body, assinatura));
    expect(primeiro.status).toBe(200);
    expect(statusDoPedido(pedido.id)).toBe('aprovado');
    const eventosAposPrimeiro = getState().orders.find((o) => o.id === pedido.id)!.events.length;
    const estoqueAposPrimeiro = getState().products.flatMap((p) => p.variants).find((v) => v.sku === 'CAM-LIN-MAR-M')!.stock;

    const segundo = await POST(aviso(body, assinatura));
    expect(segundo.status).toBe(200);
    const json = (await segundo.json()) as { duplicate?: boolean };
    expect(json.duplicate).toBe(true);
    expect(getState().orders.find((o) => o.id === pedido.id)!.events.length).toBe(eventosAposPrimeiro);
    expect(getState().products.flatMap((p) => p.variants).find((v) => v.sku === 'CAM-LIN-MAR-M')!.stock).toBe(estoqueAposPrimeiro);
  });

  it('status que não muda o pedido (em análise) responde 200 e é ignorado', async () => {
    const pedido = await criarPedido('wh-em-analise');
    const body = JSON.stringify({ id: 'evt-11', type: 'payment', data: { id: 'pay-11', status: 'in_process', external_reference: pedido.id } });
    const res = await POST(aviso(body, signBody(body, SECRET)));
    expect(res.status).toBe(200);
    expect(statusDoPedido(pedido.id)).toBe('pendente');
  });
});

describe('webhook de pagamento: modo Mercado Pago', () => {
  it('consulta a API e usa o status consultado, não o do corpo', async () => {
    const pedido = await criarPedido('wh-api');
    vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN', 'APP_USR-token-de-teste');
    const chamadas: string[] = [];
    vi.stubGlobal(
      'fetch',
      async (url: string) => {
        chamadas.push(url);
        return new Response(
          JSON.stringify({ id: 'pay-20', status: 'approved', transaction_amount: 201, currency_id: 'BRL', external_reference: pedido.id }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    );
    // O corpo diz "rejected", mas a API diz "approved": vale a API.
    const body = JSON.stringify({ id: 'evt-20', type: 'payment', data: { id: 'pay-20', status: 'rejected', external_reference: pedido.id, transaction_amount: 1 } });
    const res = await POST(aviso(body, signBody(body, SECRET)));
    expect(res.status).toBe(200);
    expect(chamadas).toEqual(['https://api.mercadopago.com/v1/payments/pay-20']);
    expect(statusDoPedido(pedido.id)).toBe('aprovado');
  });

  it('se a consulta falhar, responde 502 para o provedor tentar de novo', async () => {
    const pedido = await criarPedido('wh-api-falha');
    vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN', 'APP_USR-token-de-teste');
    vi.stubGlobal('fetch', async () => new Response('erro', { status: 500 }));
    const body = JSON.stringify({ id: 'evt-21', type: 'payment', data: { id: 'pay-21', status: 'approved', external_reference: pedido.id } });
    const res = await POST(aviso(body, signBody(body, SECRET)));
    expect(res.status).toBe(502);
    expect(statusDoPedido(pedido.id)).toBe('pendente');
  });
});
