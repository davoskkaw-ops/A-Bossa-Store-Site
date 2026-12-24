import { beforeEach, describe, expect, it } from 'vitest';
import { buildCartQuote } from '@/components/store/cart-quote';
import { COMMERCIAL_DEFAULTS } from '@/lib/config/brand';
import { getState, resetState } from '@/lib/data/store';
import type { Address } from '@/lib/data/types';
import { formatBRL } from '@/lib/domain/money';
import { opcoesDeParcelas, textoCurtoDaParcela, textoDaParcela } from '@/lib/domain/parcelas';
import { createCheckout } from '@/lib/services/checkout';
import { salvarConfiguracoes, type ConfigLojaInput } from '@/lib/services/configuracoes';

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const customer = { id: 'u-test', name: 'Teste Um', email: 't@t.com' };
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const lines = [{ productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 1 }];
const T0 = new Date('2026-12-23T12:00:00Z');
const TOTAL = 18900 + 1200;
const comprar = (extra: Partial<Parameters<typeof createCheckout>[0]>) =>
  createCheckout({ customer, lines, address, method: 'cartao', idempotencyKey: 'parcela-01', now: T0, env, ...extra });

const config: ConfigLojaInput = {
  pixDescontoPercent: '5', acumula: false, estoqueBaixo: '3', entregaLocal: '12,00', cepDe: '50000000', cepAte: '53999999', freteGratisDe: '',
  parcelasMax: '6', parcelaMinima: '50,00', retirada: false, retiradaInstrucoes: '',
};

beforeEach(() => resetState());

describe('parcelas vigentes', () => {
  it('sem configuração, só à vista', () => {
    expect(COMMERCIAL_DEFAULTS.installments.max).toBe(1);
    expect(opcoesDeParcelas(TOTAL, undefined).map((p) => p.n)).toEqual([1]);
  });

  it('respeita o máximo e a parcela mínima, e a soma é sempre o total', () => {
    const opcoes = opcoesDeParcelas(20100, { max: 6, minCents: 5000 });
    expect(opcoes.map((p) => p.n)).toEqual([1, 2, 3, 4]);
    for (const total of [1, 999, 10001, 47099]) {
      for (const p of opcoesDeParcelas(total, { max: 12, minCents: 0 })) expect(p.primeiraCents + p.demaisCents * (p.n - 1)).toBe(total);
    }
  });

  it('o texto diz quando a primeira parcela é diferente', () => {
    const [, duas, tres] = opcoesDeParcelas(10000, { max: 3, minCents: 0 });
    expect(textoDaParcela(duas)).toBe(`2x de ${formatBRL(5000)}`);
    expect(textoDaParcela(tres)).toBe(`3x: a primeira de ${formatBRL(3334)} e as outras de ${formatBRL(3333)}`);
  });

  it('na lista de escolha o texto é curto e nunca fala da primeira parcela', () => {
    const [vista, duas, tres] = opcoesDeParcelas(10000, { max: 3, minCents: 0 });
    expect(textoCurtoDaParcela(vista)).toBe(textoDaParcela(vista));
    expect(textoCurtoDaParcela(duas)).toBe(`2x de ${formatBRL(5000)}`);
    expect(textoCurtoDaParcela(tres)).toBe(`3x de ${formatBRL(3333)}`);
  });

  it('a cotação mostra parcelas só no cartão', () => {
    getState().settings = { ...getState().settings, installments: { max: 3, minCents: 0 } };
    const cotar = (m: 'pix' | 'cartao') => buildCartQuote(getState(), lines, '50050000', '', m, T0);
    expect(cotar('cartao').parcelas?.map((p) => p.n)).toEqual([1, 2, 3]);
    expect(cotar('pix').parcelas).toBeUndefined();
  });
});

describe('parcelas no pedido', () => {
  it('guarda a escolha sem mudar o total', async () => {
    getState().settings = { ...getState().settings, installments: { max: 3, minCents: 5000 } };
    const r = await comprar({ installments: 3 });
    expect(r.ok && r.totals.totalCents).toBe(TOTAL);
    expect(getState().orders.at(-1)!.payment.installments).toBe(3);
  });

  it('recusa no servidor o que não está vigente e não cria pedido', async () => {
    const antes = getState().orders.length;
    for (const n of [2, 0, 1.5, 99]) expect((await comprar({ installments: n })).ok).toBe(false);
    expect(getState().orders).toHaveLength(antes);
  });

  it('Pix nunca leva parcelas', async () => {
    getState().settings = { ...getState().settings, installments: { max: 3, minCents: 0 } };
    await comprar({ method: 'pix', installments: 3 });
    expect(getState().orders.at(-1)!.payment.installments).toBeUndefined();
  });
});

describe('configurações da compra', () => {
  it('grava com as demais regras e mantém o que o formulário não conhece', () => {
    const s = getState();
    s.settings = { ...s.settings, marginByCategory: { camisa: 40 }, campoFuturo: 1 } as typeof s.settings;
    expect(salvarConfiguracoes(s, config, 'Gestão', T0).ok).toBe(true);
    expect(s.settings).toMatchObject({ pixDiscountPercent: 5, installments: { max: 6, minCents: 5000 }, marginByCategory: { camisa: 40 }, campoFuturo: 1 });
    expect(s.audit.at(-1)!.area).toBe('config');
  });

  it('com qualquer erro não grava nada e aponta todos os campos', () => {
    const s = getState();
    const antes = structuredClone({ settings: s.settings, audit: s.audit });
    const r = salvarConfiguracoes(s, { ...config, parcelasMax: '13', parcelaMinima: 'x', pixDescontoPercent: '150' }, 'Gestão', T0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.erros ?? {}).sort()).toEqual(['parcelaMinima', 'parcelasMax', 'pixDescontoPercent']);
    expect(salvarConfiguracoes(s, { ...config, parcelasMax: '0' }, 'Gestão', T0).ok).toBe(false);
    expect({ settings: s.settings, audit: s.audit }).toEqual(antes);
  });
});
