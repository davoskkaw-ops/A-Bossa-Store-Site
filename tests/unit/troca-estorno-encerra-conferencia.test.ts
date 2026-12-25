import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { recusaDaAcao } from '@/lib/domain/orders';
import { itensQueNaoSairam } from '@/lib/domain/reembolso';
import { resolverConciliacao } from '@/lib/services/fulfillment';
import { applyPaymentEvent } from '@/lib/services/payments';
import { concluirConferenciaDoEstornado, registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const ATOR = 'Gestão demonstração';
const SKU_A = 'CAM-LIN-MAR-M';
const SKU_B = 'BOL-COU-CAR';

let o: Order;
const estoque = (sku: string) => getState().products.flatMap((p) => p.variants).find((v) => v.sku === sku)!.stock;
const devolver = (valorCents: number, chave = 'dev') => registrarReembolso(getState(), o.id, { valorCents, motivo: 'Cliente desistiu', chave }, ATOR, AGORA);
const volume = (numero: number, skus: string[], shippedAt?: string) => ({ id: `vol-${numero}`, numero, skus, checkedSkus: [], photos: [], released: !!shippedAt, shippedAt });

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  o = s.orders.find((x) => x.number === 1042)!;
  o.items = [...o.items, { ...o.items[0], productId: 'p-bolsa-couro', sku: SKU_B, name: 'Bolsa de couro' }];
  Object.assign(o, { fulfillment: 'a_separar', stockConsumed: true, reconciliationNeeded: true, refunds: undefined, packages: undefined, previousPayments: undefined });
  o.payment.status = 'aprovado';
});

describe('T2: devolver tudo encerra a conferência do pagamento', () => {
  it('pela gestão, no formulário de Estorno', () => {
    expect(devolver(o.totalCents).ok).toBe(true);
    expect(o).toMatchObject({ reconciliationNeeded: false, fulfillment: 'cancelado' });
    expect(resolverConciliacao(getState(), o.id, 'liberar', 'Liberar', ATOR, AGORA).ok).toBe(false);
  });

  it('pelo aviso do provedor', async () => {
    await applyPaymentEvent({ eventId: 'ev-1', orderId: o.id, status: 'estornado' }, AGORA);
    expect(o.reconciliationNeeded).toBe(false);
  });

  it('pedido já entregue também sai da conferência, sem voltar a ser cancelado', () => {
    o.fulfillment = 'entregue';
    devolver(o.totalCents);
    expect(o).toMatchObject({ reconciliationNeeded: false, fulfillment: 'entregue' });
  });

  it('devolver uma parte não muda a conferência', () => {
    devolver(5000);
    expect(o.reconciliationNeeded).toBe(true);
  });

  it('nenhum passo da expedição responde que o pagamento ainda não foi aprovado', () => {
    o.fulfillment = 'em_separacao';
    o.packages = [volume(1, [SKU_A], AGORA.toISOString()), volume(2, [SKU_B])];
    devolver(o.totalCents);
    for (const acao of ['iniciar', 'registrar', 'dividir', 'rastreio', 'liberar', 'enviar', 'reabrir'] as const) {
      expect(recusaDaAcao(o, acao)).toBe('O pedido está cancelado: não há expedição a fazer.');
    }
  });
});

describe('T2: estorno com parte dos volumes já enviada', () => {
  beforeEach(() => {
    o.fulfillment = 'em_separacao';
    o.packages = [volume(1, [SKU_A], AGORA.toISOString()), volume(2, [SKU_B])];
  });

  it('volta ao estoque só o que não saiu, uma vez, e o pedido encerra', () => {
    const antes = [estoque(SKU_A), estoque(SKU_B)];
    devolver(o.totalCents);
    expect([estoque(SKU_A), estoque(SKU_B)]).toEqual([antes[0], antes[1] + 1]);
    expect(o).toMatchObject({ reconciliationNeeded: false, fulfillment: 'cancelado', stockConsumed: false });
    expect(o.events.map((e) => e.text)).toContain('Pagamento estornado depois do envio de parte do pedido. O restante não será enviado.');
  });

  it('sem volumes, nada saiu; com volumes, só fica o que não foi enviado', () => {
    expect(itensQueNaoSairam(o).map((i) => i.sku)).toEqual([SKU_B]);
    o.packages = undefined;
    expect(itensQueNaoSairam(o).map((i) => i.sku)).toEqual([SKU_A, SKU_B]);
  });
});

describe('T2: outro pagamento ainda preso ao pedido estornado', () => {
  beforeEach(() => {
    o.previousPayments = [{ method: 'pix', status: 'aprovado', providerRef: 'sim-outro', idempotencyKey: 'k', endedAt: AGORA.toISOString(), items: o.items, subtotalCents: 0, discountCents: 0, shippingCents: 0, totalCents: o.totalCents }];
  });

  it('a conferência continua, porque há dinheiro do cliente a devolver', () => {
    devolver(o.totalCents);
    expect(o.reconciliationNeeded).toBe(true);
  });

  it('a gestão conclui dizendo o que fez, uma vez, e isso fica só no histórico da gestão', () => {
    devolver(o.totalCents);
    expect(concluirConferenciaDoEstornado(getState(), o.id, ' ', ATOR, AGORA)).toMatchObject({ ok: false, erros: { motivo: expect.any(String) } });
    expect(concluirConferenciaDoEstornado(getState(), o.id, 'Segundo Pix devolvido no provedor', ATOR, AGORA).ok).toBe(true);
    expect(o.reconciliationNeeded).toBe(false);
    expect(o.events.at(-1)).toMatchObject({ actor: ATOR, soGestao: true });
    expect(concluirConferenciaDoEstornado(getState(), o.id, 'De novo', ATOR, AGORA).ok).toBe(false);
  });

  it('pedido com pagamento aprovado não se encerra por aqui', () => {
    expect(concluirConferenciaDoEstornado(getState(), o.id, 'Encerrar', ATOR, AGORA).ok).toBe(false);
    expect(o.reconciliationNeeded).toBe(true);
  });
});
