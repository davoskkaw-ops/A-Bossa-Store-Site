import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/pagamentos/webhook/route';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { signBody } from '@/lib/payments/webhook-signature';
import { createCheckout } from '@/lib/services/checkout';

const SEGREDO = 'segredo-de-teste-com-tamanho-suficiente';
const address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
/** Código de situação, nome técnico ou número de centavos: nada disso é texto de tela. */
const CRU = /json|approved|refunded|rejected|cancelled|charged_back|undefined|null|evt|\b\d{4,}\b/i;
/** O nome da situação aparece como na tela ("Pagamento aprovado"), e não como o código a guarda. */
const SITUACAO_CRUA = /"(aprovado|pendente|estornado|recusado|expirado)"/;

let o: Order;
const receber = async (body: string) =>
  (await POST(new Request('http://loja/api/pagamentos/webhook', { method: 'POST', body, headers: { 'x-signature': signBody(body, SEGREDO) } }))).status;
const aviso = (data: Record<string, unknown>, id = `evt-${Math.random()}`) => JSON.stringify({ id, type: 'payment', data: { id: 'pag-7', external_reference: o.id, ...data } });
const registros = () => getState().audit.filter((a) => a.area === 'integracoes').map((a) => a.text);

beforeEach(async () => {
  resetState();
  vi.stubEnv('MERCADO_PAGO_WEBHOOK_SECRET', SEGREDO);
  vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN', '');
  const r = await createCheckout({
    customer: { id: 'u-test', name: 'Teste', email: 't@t.com' }, lines: [{ productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 1 }],
    address, method: 'pix', idempotencyKey: 'legivel-1', now: new Date(), env: { NODE_ENV: 'test' } as NodeJS.ProcessEnv,
  });
  if (!r.ok) throw new Error(r.errors.join());
  o = getState().orders.find((x) => x.id === r.orderId)!;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('P12: o que o pagamento grava é texto de tela', () => {
  it('avisos que não puderam ser lidos ou ligados a um pedido', async () => {
    expect(await receber('{quebrado')).toBe(400);
    expect(await receber(aviso({ external_reference: 'nao-existe', status: 'approved' }))).toBe(404);
    vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN', 'token-inventado');
    vi.stubGlobal('fetch', async () => Response.json({ id: 'pag-7', status: 'approved', transaction_amount: 201, currency_id: 'USD', external_reference: o.id }));
    expect(await receber(aviso({ status: 'approved' }))).toBe(422);
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    expect(await receber(aviso({ status: 'approved' }))).toBe(502);
    expect(registros()).toEqual([
      'Um aviso de pagamento chegou ilegível ou incompleto e não foi aplicado.',
      'O provedor avisou o pagamento pag-7, mas nenhum pedido da loja corresponde a ele. Confira no painel do provedor.',
      'O pagamento pag-7 não foi feito em reais e não foi aplicado ao pedido. Confira no painel do provedor.',
      'Não foi possível consultar o pagamento pag-7 no provedor. Ele vai avisar de novo.',
    ]);
  });

  it('histórico e auditoria do pedido, em todas as situações do provedor', async () => {
    const cents = o.totalCents / 100;
    for (const [status, valor] of [['approved', 100], ['approved', 5], ['in_process', cents], ['refunded', cents], ['approved', cents], ['charged_back', cents], ['cancelled', cents], ['rejected', cents]] as const) {
      await receber(aviso({ id: `pag-${status}-${valor}`, status, transaction_amount: valor }));
    }
    const textos = [...o.events.map((e) => e.text), ...getState().audit.filter((a) => a.text.includes(`#${o.number}`) || a.area === 'integracoes').map((a) => a.text.replace(`#${o.number}`, ''))];
    expect(textos.length).toBeGreaterThan(5);
    for (const t of textos) {
      expect(t).not.toMatch(CRU);
      expect(t).not.toMatch(SITUACAO_CRUA);
    }
  });
});
