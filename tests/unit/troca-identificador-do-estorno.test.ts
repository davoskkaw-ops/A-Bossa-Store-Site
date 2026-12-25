import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/pagamentos/webhook/route';
import { toOrderView } from '@/components/store/data';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { conciliarPedidos } from '@/lib/domain/finance';
import { fetchMercadoPagoPayment } from '@/lib/integrations/mercado-pago-webhook';
import { applyPaymentEvent } from '@/lib/services/payments';
import { informarIdentificadorDoEstorno, registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const ATOR = 'Gestão demonstração';
const SEGREDO = 'segredo-de-teste';
let o: Order;
const devolver = (valorCents: number, identificador?: string, chave = `d-${valorCents}`) =>
  registrarReembolso(getState(), o.id, { valorCents, motivo: 'Cliente desistiu', chave, identificador }, ATOR, AGORA);
const informar = (id: string) => informarIdentificadorDoEstorno(getState(), o.id, id, ATOR, AGORA);
const paraConferir = () => conciliarPedidos([o]).some((d) => d.tipo === 'estorno_sem_referencia');
const avisar = (data: Record<string, unknown>) => {
  const corpo = JSON.stringify({ id: 'ev-1', type: 'payment', data: { id: o.payment.providerRef, status: 'refunded', external_reference: o.id, transaction_amount: o.totalCents / 100, ...data } });
  return POST(new Request('http://localhost/api/pagamentos/webhook', { method: 'POST', body: corpo, headers: { 'x-signature': `sha256=${createHmac('sha256', SEGREDO).update(corpo).digest('hex')}` } }));
};

beforeEach(() => {
  resetState();
  vi.stubEnv('MERCADO_PAGO_WEBHOOK_SECRET', SEGREDO);
  vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN', '');
  const s = getState();
  s.products = structuredClone(s.products);
  o = s.orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'a_separar', stockConsumed: true, reconciliationNeeded: false, refunds: undefined, estornoRef: undefined });
  o.payment.status = 'aprovado';
});

describe('T5: identificador que vem do provedor', () => {
  it('o aviso de estorno grava o identificador que trouxe, e o pedido sai da conferência', async () => {
    expect((await avisar({ refunds: [{ id: 111 }, { id: 987654 }] })).status).toBe(200);
    expect(o).toMatchObject({ estornoRef: '987654', refunds: [{ providerRef: '987654' }] });
    expect(paraConferir()).toBe(false);
  });

  it('na simulação sem identificador, o provedor simulado devolve um reconhecível como de teste', async () => {
    await avisar({});
    expect(o.estornoRef).toMatch(/^sim-estorno-[0-9a-f]{6}$/);
  });

  it('com o provedor de verdade, o identificador vem da consulta, e a falta dele não é inventada', async () => {
    const resposta = (extra: object) => (async () => new Response(JSON.stringify({ id: 'p1', status: 'refunded', transaction_amount: 10, currency_id: 'BRL', ...extra }))) as unknown as typeof fetch;
    expect((await fetchMercadoPagoPayment('p1', 't', resposta({ refunds: [{ id: 42 }] }))).refundId).toBe('42');
    expect((await fetchMercadoPagoPayment('p1', 't', resposta({}))).refundId).toBeUndefined();
    await applyPaymentEvent({ eventId: 'e', orderId: o.id, status: 'estornado' }, AGORA);
    expect(o.estornoRef).toBeUndefined();
    expect(paraConferir()).toBe(true);
  });

  it('estorno já registrado à mão: o aviso completa o identificador que faltava e não troca o que existe', async () => {
    devolver(o.totalCents);
    await applyPaymentEvent({ eventId: 'e1', orderId: o.id, status: 'estornado', refundRef: 'ref-1' }, AGORA);
    expect(o.estornoRef).toBe('ref-1');
    expect(o.refunds).toHaveLength(1);
    await applyPaymentEvent({ eventId: 'e2', orderId: o.id, status: 'estornado', refundRef: 'ref-2' }, AGORA);
    expect(o.estornoRef).toBe('ref-1');
  });
});

describe('T5: identificador informado pela gestão', () => {
  it('no formulário de Estorno, também na devolução de uma parte', () => {
    expect(devolver(5000, ' est-1 ').ok).toBe(true);
    expect(o.refunds![0].providerRef).toBe('est-1');
    expect(o.estornoRef).toBeUndefined();
    expect(devolver(o.totalCents - 5000, 'est-2').ok).toBe(true);
    expect(o.estornoRef).toBe('est-2');
    expect(paraConferir()).toBe(false);
  });

  it('é opcional; escrito errado, nada é registrado e o erro fica no campo', () => {
    expect(devolver(5000, 'com espaço')).toMatchObject({ ok: false, erros: { identificador: expect.any(String) } });
    expect(o.refunds).toBeUndefined();
    expect(devolver(o.totalCents, '').ok).toBe(true);
    expect(paraConferir()).toBe(true);
  });

  it('depois do estorno, informa uma vez, com quem e quando, só no histórico da gestão', () => {
    expect(informar('est-9').ok).toBe(false);
    devolver(o.totalCents);
    expect(informar('')).toMatchObject({ ok: false, erros: { identificador: expect.any(String) } });
    expect(informar('est-9').ok).toBe(true);
    expect(o.estornoRef).toBe('est-9');
    expect(paraConferir()).toBe(false);
    expect(o.events.at(-1)).toMatchObject({ actor: ATOR, at: AGORA.toISOString(), soGestao: true });
    expect(informar('outro').ok).toBe(false);
    expect(o.estornoRef).toBe('est-9');
  });

  it('o cliente não recebe o identificador', () => {
    devolver(o.totalCents, 'est-secreto');
    expect(JSON.stringify(toOrderView(o))).not.toContain('est-secreto');
  });
});
