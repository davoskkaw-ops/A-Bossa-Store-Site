import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/pagamentos/webhook/route';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { expedicaoRetida } from '@/lib/domain/contestacao';
import { signBody } from '@/lib/payments/webhook-signature';
import { createCheckout } from '@/lib/services/checkout';
import { abrirContestacao, encerrarContestacao } from '@/lib/services/contestacao';
import { cancelarPedido, iniciarSeparacao } from '@/lib/services/fulfillment';

const SEGREDO = 'segredo-de-teste-com-tamanho-suficiente';
const SKU = 'CAM-LIN-MAR-M';
const address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const texto = (t: string) => t.replace(/\s/g, ' ');

let o: Order;
let evento = 0;
const peca = () => getState().products.flatMap((p) => p.variants).find((v) => v.sku === SKU)!;
const avisos = () => getState().audit.filter((a) => a.area === 'integracoes').map((a) => texto(a.text));
const avisar = async (status: string | undefined, extra: Record<string, unknown> = {}, id = `ev-${++evento}`) => {
  const body = JSON.stringify({ id, type: 'payment', data: { id: 'mp-1', status, external_reference: o.id, transaction_amount: o.totalCents / 100, ...extra } });
  const r = await POST(new Request('http://loja/api/pagamentos/webhook', { method: 'POST', body, headers: { 'x-signature': signBody(body, SEGREDO) } }));
  return { http: r.status, json: (await r.json()) as Record<string, unknown> };
};

beforeEach(async () => {
  resetState();
  getState().products = structuredClone(getState().products);
  vi.stubEnv('MERCADO_PAGO_WEBHOOK_SECRET', SEGREDO);
  vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN', '');
  const r = await createCheckout({
    customer: { id: 'u-test', name: 'Teste', email: 't@t.com' }, lines: [{ productId: 'p-camisa-linho', variantId: SKU, qty: 1 }],
    address, method: 'pix', idempotencyKey: 'avisos-1', now: new Date(), env: { NODE_ENV: 'test' } as NodeJS.ProcessEnv,
  });
  if (!r.ok) throw new Error(r.errors.join());
  o = getState().orders.find((x) => x.id === r.orderId)!;
});
afterEach(() => vi.unstubAllEnvs());

describe('P5: contestação avisada pelo provedor', () => {
  it('abre a contestação com o valor avisado, retém a expedição e avisa a gestão, uma vez só', async () => {
    await avisar('approved');
    expect((await avisar('charged_back', { transaction_amount: 150 }, 'cb-1')).http).toBe(200);
    expect((await avisar('charged_back', { transaction_amount: 150 }, 'cb-1')).json).toMatchObject({ duplicate: true });
    expect((await avisar('charged_back', { transaction_amount: 150 }, 'cb-2')).http).toBe(200);
    expect(o.disputes).toHaveLength(1);
    expect(o.disputes![0]).toMatchObject({ amountCents: 15000, openedBy: 'pagamento', providerRef: 'mp-1' });
    expect(expedicaoRetida(o)).toBe(true);
    expect(iniciarSeparacao(getState(), o.id, 'Expedição', new Date()).ok).toBe(false);
    expect(avisos()[0]).toBe(`Pedido #${o.number}: o provedor avisou uma contestação de R$ 150,00. Expedição retida.`);
    expect(o.events.filter((e) => /contestação/.test(e.text)).every((e) => e.soGestao)).toBe(true);
    // A gestão encerra pelo mesmo caminho da contestação registrada à mão.
    const d = o.disputes![0];
    expect(encerrarContestacao(getState(), o.id, { id: d.id, resultado: 'ganhou', observacao: 'Comprovante aceito' }, 'Gestão', new Date()).ok).toBe(true);
    await avisar('charged_back', { transaction_amount: 150 }, 'cb-3');
    expect(o.disputes).toHaveLength(1);
  });

  it('com a contestação já registrada à mão, não abre outra', async () => {
    await avisar('approved');
    const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife' }).format(new Date());
    expect(abrirContestacao(getState(), o.id, { valorCents: 1000, motivo: 'Não reconhece', avisadaEm: dia, chave: 'manual' }, 'Gestão', new Date()).ok).toBe(true);
    await avisar('charged_back');
    expect(o.disputes!.map((d) => d.id)).toEqual(['manual']);
    expect(avisos()).toHaveLength(1);
  });

  it('pagamento que o painel não tem como aprovado: só avisa', async () => {
    await avisar('charged_back');
    expect(o.disputes).toBeUndefined();
    expect(o.payment.status).toBe('pendente');
    expect(avisos()[0]).toContain('Aguardando pagamento');
  });
});

describe('P5: cobrança cancelada pelo provedor', () => {
  it('encerra a cobrança em aberto e solta a peça', async () => {
    expect((await avisar('cancelled')).http).toBe(200);
    expect(o).toMatchObject({ payment: { status: 'expirado' }, fulfillment: 'cancelado' });
    expect(o.cancelledAt).toBeUndefined();
    expect(peca().reserved).toBe(0);
    expect(o.events.at(-1)!.text).toBe('Cobrança cancelada pelo provedor de pagamento.');
  });

  it('não mexe em pedido já pago', async () => {
    await avisar('approved');
    expect((await avisar('cancelled')).http).toBe(200);
    expect(o).toMatchObject({ payment: { status: 'aprovado' }, fulfillment: 'a_separar' });
  });

  it('confirma o encerramento que tinha falhado', async () => {
    cancelarPedido(getState(), o.id, 'Desisti da compra', 'Gestão', new Date());
    expect(o.chargeToClose).toBeDefined();
    await avisar('cancelled');
    expect(o.chargeToClose).toBeUndefined();
    expect(o.events.at(-1)!.text).toBe('Cobrança encerrada.');
  });
});

describe('P5: situação que o painel não conhece', () => {
  it.each([
    ['in_mediation', 'em mediação'],
    ['nova_situacao', 'nova_situacao'],
    [undefined, 'não informada'],
  ])('%s vira aviso para a gestão, com o pedido, e responde 200', async (status, nome) => {
    expect((await avisar(status, {}, 'x-1')).http).toBe(200);
    expect((await avisar(status, {}, 'x-1')).http).toBe(200);
    expect(avisos()).toEqual([`Pedido #${o.number}: o provedor avisou a situação "${nome}", que o painel não trata. Confira o pagamento no provedor.`]);
    expect(o.payment.status).toBe('pendente');
  });

  it('nome estranho não leva texto livre do aviso para a tela', async () => {
    await avisar('cartao 4111 1111 1111 1111 <b>');
    expect(avisos()[0]).toContain('"não reconhecida"');
  });

  it.each(['pending', 'in_process', 'authorized'])('%s é andamento normal: nada a registrar', async (status) => {
    expect((await avisar(status)).json).toMatchObject({ ignored: true });
    expect(avisos()).toEqual([]);
  });
});
