import { beforeEach, describe, expect, it, vi } from 'vitest';
import { situacaoDoPedido } from '@/app/(loja)/conta/situacao';
import { buildCartQuote } from '@/components/store/cart-quote';
import { ENDERECO_VAZIO, lerDadosDraft } from '@/components/store/checkout-draft';
import { toOrderView } from '@/components/store/data';
import { COMMERCIAL_DEFAULTS } from '@/lib/config/brand';
import { getState, resetState } from '@/lib/data/store';
import type { Address, Order } from '@/lib/data/types';
import { rotuloDaExpedicao } from '@/lib/domain/orders';
import { instrucoesDeRetirada } from '@/lib/domain/retirada';
import { createCheckout } from '@/lib/services/checkout';
import { salvarConfiguracoes, type ConfigLojaInput } from '@/lib/services/configuracoes';
import {
  definirVolumes,
  iniciarSeparacao,
  liberarExpedicao,
  marcarDisponivelParaRetirada,
  marcarEntregue,
  marcarEnviado,
  registrarFoto,
  reabrirSeparacao,
  salvarConferencia,
  salvarRastreio,
} from '@/lib/services/fulfillment';
import { applyPaymentEvent } from '@/lib/services/payments';
import { registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const address: Address = { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' };
const customer = { id: 'u-test', name: 'Teste Um', email: 't@t.com' };
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const SKU = 'CAM-LIN-MAR-M';
const lines = [{ productId: 'p-camisa-linho', variantId: SKU, qty: 1 }];
const T0 = new Date('2026-12-23T12:00:00Z');
const min = (m: number) => new Date(T0.getTime() + m * 60_000);
const TEXTO = 'Retirada com hora marcada. O endereço é o do comprovante de teste.';
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const ATOR = 'Expedição demonstração';

const ligar = () => {
  getState().settings = { ...getState().settings, pickup: { enabled: true, instructions: TEXTO } };
};
const comprar = (chave: string, extra: Partial<Parameters<typeof createCheckout>[0]> = {}) =>
  createCheckout({ customer, lines, address, retirada: true, method: 'pix', idempotencyKey: chave, now: T0, env, ...extra });
const cotar = (retirada: boolean, cep = '') => buildCartQuote(getState(), lines, cep, '', 'pix', T0, customer.id, undefined, retirada);
const estoque = () => getState().products.flatMap((p) => p.variants).find((v) => v.sku === SKU)!.stock;

async function pedidoPago(): Promise<Order> {
  ligar();
  const r = await comprar('retirada-01');
  if (!r.ok) throw new Error(r.errors.join(' '));
  await applyPaymentEvent({ eventId: 'ev-pago', orderId: r.orderId, status: 'aprovado' }, min(1));
  return getState().orders.find((o) => o.id === r.orderId)!;
}

/** Conferência, fotos e lacre completos, sem código de rastreio. */
function separar(o: Order) {
  const s = getState();
  expect(iniciarSeparacao(s, o.id, ATOR, T0).ok).toBe(true);
  expect(salvarConferencia(s, o.id, [SKU], ATOR, T0).ok).toBe(true);
  expect(registrarFoto(s, o.id, { step: 'fotos_produtos', sku: SKU, dataUrl: FOTO }, ATOR, T0, env).ok).toBe(true);
  expect(registrarFoto(s, o.id, { step: 'caixa_aberta', tipo: 'geral', dataUrl: FOTO }, ATOR, T0, env).ok).toBe(true);
  expect(liberarExpedicao(s, o.id, ATOR, T0).ok).toBe(false);
  expect(registrarFoto(s, o.id, { step: 'caixa_fechada', dataUrl: FOTO }, ATOR, T0, env).ok).toBe(true);
  expect(liberarExpedicao(s, o.id, ATOR, T0)).toMatchObject({ ok: true });
}

beforeEach(() => {
  resetState();
  getState().products = structuredClone(getState().products);
});

describe('A3-12: modalidade desligada por padrão', () => {
  it('sem ligar, a retirada não é cotada nem aceita', async () => {
    expect(COMMERCIAL_DEFAULTS.pickup.enabled).toBe(false);
    expect(instrucoesDeRetirada(getState().settings)).toBeNull();
    expect(cotar(true).canCheckout).toBe(false);
    const antes = getState().orders.length;
    expect((await comprar('retirada-01')).ok).toBe(false);
    expect(getState().orders).toHaveLength(antes);
  });

  it('ligada sem instruções continua fora da compra', () => {
    getState().settings = { ...getState().settings, pickup: { enabled: true, instructions: '   ' } };
    expect(instrucoesDeRetirada(getState().settings)).toBeNull();
    expect(cotar(true).canCheckout).toBe(false);
  });
});

describe('A3-12: configuração', () => {
  const config: ConfigLojaInput = {
    pixDescontoPercent: '5', acumula: false, estoqueBaixo: '3', entregaLocal: '12,00', cepDe: '50000000', cepAte: '53999999', freteGratisDe: '',
    parcelasMax: '1', parcelaMinima: '', retirada: true, retiradaInstrucoes: TEXTO,
  };
  const salvar = (extra: Partial<ConfigLojaInput>) => salvarConfiguracoes(getState(), { ...config, ...extra }, 'Gestão', T0);

  it('só liga com instruções, e nada muda quando há erro', () => {
    const r = salvar({ retiradaInstrucoes: ' ' });
    expect(r).toMatchObject({ ok: false, erros: { retiradaInstrucoes: expect.any(String) } });
    expect(getState().settings.pickup?.enabled ?? false).toBe(false);
    expect(salvar({ retiradaInstrucoes: 'x'.repeat(401) }).ok).toBe(false);
  });

  it('liga, desliga e guarda o texto', () => {
    expect(salvar({}).ok).toBe(true);
    expect(instrucoesDeRetirada(getState().settings)).toBe(TEXTO);
    expect(salvar({ retirada: false }).ok).toBe(true);
    expect(instrucoesDeRetirada(getState().settings)).toBeNull();
    expect(getState().settings.pickup?.instructions).toBe(TEXTO);
  });
});

describe('A3-12: compra com retirada', () => {
  it('não pede CEP nem cobra frete', () => {
    ligar();
    const q = cotar(true);
    expect(q.shipping).toMatchObject({ status: 'ok', label: 'Retirada combinada', priceCents: 0 });
    expect(q.totals?.totalCents).toBe(18900);
    expect(q.canCheckout).toBe(true);
    expect(cotar(false, '50050000').totals?.totalCents).toBe(20100);
  });

  it('o pedido guarda as instruções do momento da compra e nenhum endereço', async () => {
    const o = await pedidoPago();
    expect(o).toMatchObject({ shippingCents: 0, totalCents: 18900, shippingLabel: 'Retirada combinada', pickup: { instructions: TEXTO } });
    expect(JSON.stringify(o)).not.toContain('Rua X');
    getState().settings = { ...getState().settings, pickup: { enabled: false, instructions: 'Outro texto' } };
    expect(toOrderView(o).retirada).toBe(TEXTO);
  });

  it('trocar entre entrega e retirada segue no mesmo pedido, com o valor certo', async () => {
    ligar();
    const a = await comprar('troca-0001', { retirada: false });
    const b = await comprar('troca-0002');
    if (!a.ok || !b.ok) throw new Error('compra recusada');
    expect(b.orderId).toBe(a.orderId);
    expect(b.jaAberto).toBeUndefined();
    const o = getState().orders.find((x) => x.id === a.orderId)!;
    expect(o).toMatchObject({ totalCents: 18900, shippingCents: 0, pickup: { instructions: TEXTO } });
    expect((await comprar('troca-0003')) as object).toMatchObject({ jaAberto: true });
    const c = await comprar('troca-0004', { retirada: false });
    expect(c.ok && c.orderId).toBe(a.orderId);
    expect(o.pickup).toBeUndefined();
    expect(o).toMatchObject({ totalCents: 20100, address: { street: 'Rua X' } });
  });

  it('se a tentativa paga é a anterior, volta também a forma de receber cobrada nela', async () => {
    ligar();
    const a = await comprar('troca-0001', { retirada: false });
    if (!a.ok) throw new Error('compra recusada');
    const o = getState().orders.find((x) => x.id === a.orderId)!;
    const ref = o.payment.providerRef;
    await comprar('troca-0002');
    await applyPaymentEvent({ eventId: 'ev-antigo', providerRef: ref, status: 'aprovado' }, min(2));
    expect(o).toMatchObject({ totalCents: 20100, shippingLabel: 'Entrega local no Recife', address: { street: 'Rua X' } });
    expect(o.pickup).toBeUndefined();
  });
});

describe('A3-12: da separação ao recebimento', () => {
  it('libera sem código de rastreio e registra disponibilidade e recebimento', async () => {
    const o = await pedidoPago();
    const s = getState();
    expect(marcarDisponivelParaRetirada(s, o.id, ATOR, T0).ok).toBe(false);
    separar(o);
    expect(o.fulfillment).toBe('embalado');
    expect(marcarEntregue(s, o.id, ATOR, T0).ok).toBe(false);
    expect(marcarDisponivelParaRetirada(s, o.id, ATOR, min(10)).ok).toBe(true);
    expect(rotuloDaExpedicao(o.fulfillment, !!o.pickup)).toBe('Disponível para retirada');
    expect(marcarDisponivelParaRetirada(s, o.id, ATOR, min(11)).ok).toBe(false);
    expect(marcarEntregue(s, o.id, ATOR, min(20)).ok).toBe(true);
    expect(rotuloDaExpedicao(o.fulfillment, !!o.pickup)).toBe('Retirado');
    const eventos = toOrderView(o).events.map((e) => e.text);
    expect(eventos.slice(-2)).toEqual(['Pedido disponível para retirada.', 'Pedido retirado.']);
    expect(o.events.at(-1)).toMatchObject({ actor: ATOR, at: min(20).toISOString() });
  });

  it('não aceita postagem, rastreio nem divisão em volumes', async () => {
    const o = await pedidoPago();
    const s = getState();
    iniciarSeparacao(s, o.id, ATOR, T0);
    expect(salvarRastreio(s, o.id, 'AA123456789BR', ATOR, T0).ok).toBe(false);
    expect(definirVolumes(s, o.id, [[SKU], [SKU]], ATOR, T0)).toMatchObject({ ok: false, erro: expect.stringMatching(/retirada/i) });
    o.fulfillment = 'embalado';
    o.packing.released = true;
    expect(marcarEnviado(s, o.id, { trackingCode: 'AA123456789BR', postado: true }, ATOR, T0).ok).toBe(false);
    expect(o.fulfillment).toBe('embalado');
    expect(reabrirSeparacao(s, o.id, 'Conferir de novo', ATOR, T0).ok).toBe(true);
  });

  it('pedido de entrega não vira retirada e continua exigindo o rastreio', () => {
    const o = getState().orders.find((x) => x.number === 1042)!;
    Object.assign(o, { fulfillment: 'embalado', reconciliationNeeded: false });
    o.packing.released = true;
    expect(marcarDisponivelParaRetirada(getState(), o.id, ATOR, T0).ok).toBe(false);
    expect(rotuloDaExpedicao('enviado', false)).toBe('Enviado');
  });

  it('peça disponível e não retirada volta ao estoque quando todo o valor é devolvido', async () => {
    const o = await pedidoPago();
    separar(o);
    marcarDisponivelParaRetirada(getState(), o.id, ATOR, T0);
    const antes = estoque();
    registrarReembolso(getState(), o.id, { valorCents: o.totalCents, motivo: 'Cliente desistiu', chave: 'dev-1' }, 'Gestão', T0);
    expect(o).toMatchObject({ fulfillment: 'cancelado', payment: { status: 'estornado' } });
    expect(estoque()).toBe(antes + 1);
  });

  it('a conta mostra as etapas da retirada', async () => {
    const o = await pedidoPago();
    const s = (f: Order['fulfillment']) => situacaoDoPedido({ ...toOrderView(o), fulfillment: f }, T0);
    expect(s('a_separar').nomes).toEqual(['Confirmado', 'Em preparação', 'Disponível para retirada', 'Retirado']);
    expect(s('enviado')).toMatchObject({ etapas: 3, entrega: { texto: 'Disponível para retirada' }, destaque: { texto: 'Disponível para retirada' } });
    expect(s('entregue')).toMatchObject({ etapas: 4, entrega: { texto: 'Retirado' } });
  });
});

describe('A3-12: rascunho do checkout', () => {
  const guardado = JSON.stringify({ dono: 'u1', step: 3, name: 'Ana Souza', phone: '(81) 98888-7777', choice: 'novo', novo: ENDERECO_VAZIO, retirada: true });

  it('a retirada escolhida volta sem pedir endereço, enquanto a loja oferece', () => {
    expect(lerDadosDraft(guardado, 'u1', [], true)).toMatchObject({ step: 3, retirada: true });
    expect(lerDadosDraft(guardado, 'u1', [], false)).toMatchObject({ step: 2, retirada: false });
  });
});
