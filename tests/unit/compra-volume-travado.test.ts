import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Address, Order } from '@/lib/data/types';
import { RETIDA } from '@/lib/domain/orders';
import { canMarkVolumeShipped } from '@/lib/domain/packing';
import { createCheckout } from '@/lib/services/checkout';
import { abrirContestacao, liberarApesarDaContestacao } from '@/lib/services/contestacao';
import { marcarEnviado } from '@/lib/services/fulfillment';
import { applyPaymentEvent } from '@/lib/services/payments';
import { registrarReembolso } from '@/lib/services/reembolso';

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const T0 = new Date('2026-12-23T12:00:00Z');
const min = (m: number) => new Date(T0.getTime() + m * 60_000);
const SKUS = ['CAM-LIN-MAR-M', 'CAM-LIN-MAR-P'];
const ESTORNADO = ['O pedido não está em separação nem embalado.', 'O pedido está cancelado: não há expedição a fazer.'];
const CONCILIACAO = 'O pagamento está em conciliação. Conclua a conciliação antes da expedição.';

let o: Order;
const enviar = (volumeId: string, m: number) => marcarEnviado(getState(), o.id, { trackingCode: `AA1234567${m}`, postado: true, volumeId }, 'Expedição', min(m));
const emails = () => (getState().orderEmails ?? []).filter((e) => e.orderId === o.id && e.kind === 'envio').length;

/** Dois volumes liberados, o primeiro já postado. */
beforeEach(async () => {
  resetState();
  getState().products = structuredClone(getState().products);
  const u = getState().users.find((x) => x.roles.includes('cliente'))!;
  const r = await createCheckout({
    customer: { id: u.id, name: u.name, email: u.email },
    lines: SKUS.map((variantId) => ({ productId: 'p-camisa-linho', variantId, qty: 1 })),
    address, method: 'pix', idempotencyKey: 'volumes-1', now: T0, env: { NODE_ENV: 'test' } as NodeJS.ProcessEnv,
  });
  if (!r.ok) throw new Error(r.errors.join());
  o = getState().orders.find((x) => x.id === r.orderId)!;
  await applyPaymentEvent({ eventId: 'pago', orderId: o.id, status: 'aprovado', amountCents: o.totalCents }, min(1));
  o.fulfillment = 'embalado';
  o.carrier = 'Transportadora de teste';
  o.packages = SKUS.map((sku, i) => ({ id: `vol-${i + 1}`, numero: i + 1, skus: [sku], checkedSkus: [sku], photos: [], released: true }));
  expect(enviar('vol-1', 2).ok).toBe(true);
});

const recusado = (motivo: string, aoEnviar = motivo) => {
  const antes = emails();
  expect(canMarkVolumeShipped(o, o.packages![1], 'BR12345678')).toEqual({ ok: false, reason: motivo });
  expect(enviar('vol-2', 5)).toMatchObject({ ok: false, erro: aoEnviar });
  expect(o.packages![1].shippedAt).toBeUndefined();
  expect(emails()).toBe(antes);
};

describe('P4: o segundo volume só sai com pagamento aprovado e sem retenção', () => {
  it('estorno total avisado pelo provedor', async () => {
    await applyPaymentEvent({ eventId: 'estorno', orderId: o.id, status: 'estornado', amountCents: o.totalCents }, min(3));
    recusado(ESTORNADO[0], ESTORNADO[1]);
  });
  it('estorno total registrado no painel', () => {
    expect(registrarReembolso(getState(), o.id, { chave: 'k', valorCents: o.totalCents, motivo: 'Desistência' }, 'Gestão', min(3)).ok).toBe(true);
    recusado(ESTORNADO[0], ESTORNADO[1]);
  });
  it('pagamento em conciliação', () => {
    o.reconciliationNeeded = true;
    recusado(CONCILIACAO);
  });
  it('contestação que retém o pedido, até a gestão liberar', () => {
    const c = abrirContestacao(getState(), o.id, { valorCents: 1000, motivo: 'Não reconhece a compra', avisadaEm: '2026-12-23', chave: 'c1' }, 'Gestão', min(3));
    expect(c.ok).toBe(true);
    recusado(RETIDA);
    expect(liberarApesarDaContestacao(getState(), o.id, 'Conferido com o banco', 'Gestão', min(4)).ok).toBe(true);
    expect(enviar('vol-2', 6).ok).toBe(true);
    expect(o.fulfillment).toBe('enviado');
  });
});
