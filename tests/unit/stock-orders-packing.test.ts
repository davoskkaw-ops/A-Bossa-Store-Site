import { describe, expect, it } from 'vitest';
import { reserveStock, releaseReservation, consumeStock, availableOf } from '@/lib/domain/stock';
import { canStartFulfillment, canTransitionFulfillment, canCancel } from '@/lib/domain/orders';
import { canMarkShipped, canReleasePacking, evaluatePacking } from '@/lib/domain/packing';
import { suggestPrice, estimatedProfitCents } from '@/lib/domain/finance';
import { SEED_PRODUCTS } from '@/lib/data/seed';
import type { Order } from '@/lib/data/types';

const items = [{ productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 1 }];

describe('estoque com reserva', () => {
  it('reserva sem mudança parcial quando um item não cabe', () => {
    const mixed = [
      ...items,
      { productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-GG', qty: 1 }, // estoque zero
    ];
    const r = reserveStock(SEED_PRODUCTS, mixed);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.shortages.map((s) => s.variantId)).toEqual(['CAM-LIN-MAR-GG']);
  });
  it('reserva, libera e baixa definitivamente', () => {
    const r = reserveStock(SEED_PRODUCTS, items);
    if (!r.ok) throw new Error('deveria caber');
    const v = (ps: typeof SEED_PRODUCTS) => ps.find((p) => p.id === 'p-camisa-linho')!.variants.find((x) => x.sku === 'CAM-LIN-MAR-M')!;
    expect(availableOf(v(r.products))).toBe(v(SEED_PRODUCTS).stock - 1);
    const released = releaseReservation(r.products, items);
    expect(v(released).reserved).toBe(0);
    const consumed = consumeStock(r.products, items, true);
    expect(v(consumed).stock).toBe(v(SEED_PRODUCTS).stock - 1);
    expect(v(consumed).reserved).toBe(0);
  });
});

describe('máquina de expedição', () => {
  it('não permite pular etapas', () => {
    expect(canTransitionFulfillment('a_separar', 'enviado')).toBe(false);
    expect(canTransitionFulfillment('a_separar', 'em_separacao')).toBe(true);
  });
  it('separação exige pagamento aprovado e sem conciliação', () => {
    expect(canStartFulfillment({ payment: { status: 'pendente' } as Order['payment'], reconciliationNeeded: false }).ok).toBe(false);
    expect(canStartFulfillment({ payment: { status: 'aprovado' } as Order['payment'], reconciliationNeeded: true }).ok).toBe(false);
    expect(canStartFulfillment({ payment: { status: 'aprovado' } as Order['payment'], reconciliationNeeded: false }).ok).toBe(true);
  });
  it('cancelar não é permitido depois do envio', () => {
    expect(canCancel({ fulfillment: 'enviado' })).toBe(false);
    expect(canCancel({ fulfillment: 'em_separacao' })).toBe(true);
  });
});

describe('registro de expedição (guia, página 18)', () => {
  const order = {
    items: [{ sku: 'CAM-LIN-MAR-M' }, { sku: 'BOL-COU-CAR' }],
    needsProtection: false,
    fulfillment: 'em_separacao',
    payment: { status: 'aprovado' },
    reconciliationNeeded: false,
    trackingCode: undefined as string | undefined,
    packing: { checkedSkus: [] as string[], photos: [] as { step: string; sku?: string; label: string; id: string; takenAt: string }[], released: false },
  } as unknown as Order;

  it('lista tudo o que falta antes da liberação', () => {
    const check = evaluatePacking(order);
    expect(check.complete).toBe(false);
    expect(check.missing.length).toBeGreaterThan(4);
  });
  it('libera somente com conferência, fotos e lacre', () => {
    const complete = {
      ...order,
      trackingCode: 'BR123456789',
      packing: {
        checkedSkus: ['CAM-LIN-MAR-M', 'BOL-COU-CAR'],
        released: false,
        photos: [
          { id: '1', step: 'fotos_produtos', sku: 'CAM-LIN-MAR-M', label: 'produto', takenAt: 'x' },
          { id: '2', step: 'fotos_produtos', sku: 'BOL-COU-CAR', label: 'produto', takenAt: 'x' },
          { id: '3', step: 'caixa_aberta', label: 'geral', takenAt: 'x' },
          { id: '4', step: 'caixa_fechada', label: 'lacre', takenAt: 'x' },
        ],
      },
    } as unknown as Order;
    expect(canReleasePacking(complete).ok).toBe(true);
    expect(canReleasePacking(order).ok).toBe(false);
  });
  it('marcar como enviado exige liberação e código de rastreio', () => {
    expect(canMarkShipped({ ...order, fulfillment: 'embalado', packing: { ...order.packing, released: true }, trackingCode: undefined }).ok).toBe(false);
    expect(canMarkShipped({ ...order, fulfillment: 'embalado', packing: { ...order.packing, released: true }, trackingCode: 'BR123' }).ok).toBe(true);
  });
});

describe('preço e margem (guia, página 17)', () => {
  it('preço = custo / (1 - taxas - margem)', () => {
    const s = suggestPrice({ costCents: 7200, feesPercent: 10, marginPercent: 30 });
    expect(s).toEqual({ status: 'ok', priceCents: 12000 });
  });
  it('bloqueia denominador inválido e sinaliza custo faltando', () => {
    expect(suggestPrice({ costCents: 100, feesPercent: 50, marginPercent: 50 }).status).toBe('invalido');
    expect(suggestPrice({ costCents: undefined, feesPercent: 10, marginPercent: 30 }).status).toBe('incompleto');
    expect(estimatedProfitCents({ priceCents: 10000, costCents: undefined, feesPercent: 0 })).toBeNull();
    expect(estimatedProfitCents({ priceCents: 10000, costCents: 4000, feesPercent: 10 })).toBe(5000);
  });
});
