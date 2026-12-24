import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order, StoreState } from '@/lib/data/types';
import { eventosParaCliente } from '@/lib/domain/historico-cliente';
import { relatorioDaExpedicao } from '@/lib/domain/relatorio-expedicao';
import { salvarProduto, type ProdutoInput } from '@/lib/services/admin-catalog';
import { createCheckout } from '@/lib/services/checkout';
import {
  definirVolumes,
  dispensarProtecao,
  exigirProtecao,
  iniciarSeparacao,
  liberarExpedicao,
  marcarEnviado,
  registrarFoto,
  salvarConferencia,
} from '@/lib/services/fulfillment';
import { applyPaymentEvent } from '@/lib/services/payments';

const ATOR = 'Expedição demonstração';
const GESTAO = 'Gestão demonstração';
const T0 = new Date('2026-12-24T12:00:00.000Z');
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const CAMISA = { productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 1 };
const BOLSA = { productId: 'p-bolsa-couro', variantId: 'BOL-COU-CAF', qty: 1 };
const PERFUME = { productId: 'p-perfume-cafe', variantId: 'PER-CAF-50', qty: 1 };

let s: StoreState;
beforeEach(() => {
  resetState();
  s = getState();
});

const comprar = (key: string, lines: { productId: string; variantId: string; qty: number }[], now = T0) =>
  createCheckout({
    customer: { id: 'u-teste', name: 'Pessoa de teste', email: 'teste@teste.local' },
    lines,
    address: { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' },
    method: 'pix',
    idempotencyKey: key,
    now,
    env,
  });
const doPedido = (key: string) => getState().orders.find((o) => o.payment.idempotencyKey === key)!;

async function emSeparacao(lines: { productId: string; variantId: string; qty: number }[]): Promise<Order> {
  expect((await comprar('protecao', lines)).ok).toBe(true);
  s = getState();
  const o = doPedido('protecao');
  o.payment.status = 'aprovado';
  expect(iniciarSeparacao(s, o.id, ATOR, T0).ok).toBe(true);
  return o;
}
const foto = (o: Order, input: Parameters<typeof registrarFoto>[2]) => registrarFoto(s, o.id, { dataUrl: FOTO, ...input }, ATOR, T0, env);
function ateACaixaAberta(o: Order, skus: string[], volumeId?: string) {
  expect(salvarConferencia(s, o.id, skus, ATOR, T0, volumeId).ok).toBe(true);
  for (const sku of skus) expect(foto(o, { step: 'fotos_produtos', sku, volumeId }).ok).toBe(true);
  expect(foto(o, { step: 'caixa_aberta', tipo: 'geral', volumeId }).ok).toBe(true);
}

describe('a marca da peça', () => {
  it('relógios e perfumes do exemplo vêm marcados, e as outras peças, não', () => {
    const marcadas = s.products.filter((p) => p.needsProtection).map((p) => p.category);
    expect([...new Set(marcadas)].sort()).toEqual(['perfume', 'relogio']);
    expect(marcadas).toHaveLength(s.products.filter((p) => p.category === 'perfume' || p.category === 'relogio').length);
  });

  it('o cadastro guarda e retira a marca', () => {
    const entrada: ProdutoInput = {
      name: 'Vaso de teste', brand: 'Bossa', description: 'Peça de teste.', details: '', care: 'Pano seco.', category: 'cinto',
      department: 'complementos', unisex: true, isNew: false, tags: '', optionKeys: ['size'], priceText: '10,00', costText: '5,00', status: 'rascunho',
      variants: [{ sku: 'VAS-TST-U', color: '', size: 'U', volume: '', stock: 1 }], images: [],
    };
    const r = salvarProduto(s, { ...entrada, needsProtection: true }, GESTAO, T0);
    expect(r).toMatchObject({ ok: true });
    const p = s.products.find((x) => x.name === 'Vaso de teste')!;
    expect(p.needsProtection).toBe(true);
    expect(salvarProduto(s, { ...entrada, id: p.id, needsProtection: false, variants: [{ ...entrada.variants[0], estoqueMostrado: 1 }] }, GESTAO, T0)).toMatchObject({ ok: true });
    expect(s.products.find((x) => x.id === p.id)!.needsProtection).toBeFalsy();
  });
});

describe('o pedido nasce com a exigência da peça', () => {
  it('uma peça marcada basta; sem nenhuma, o pedido nasce sem a exigência', async () => {
    await comprar('com', [CAMISA, PERFUME]);
    await comprar('sem', [CAMISA]);
    expect(doPedido('com').needsProtection).toBe(true);
    expect(doPedido('sem').needsProtection).toBe(false);
  });

  it('a nova tentativa com outra sacola segue as peças dela', async () => {
    await comprar('primeira', [PERFUME]);
    const id = doPedido('primeira').id;
    const { providerRef } = doPedido('primeira').payment;
    await applyPaymentEvent({ eventId: 'e1', providerRef, status: 'recusado' }, T0);
    await comprar('segunda', [CAMISA], new Date(T0.getTime() + 60_000));
    const o = doPedido('segunda');
    expect(o.needsProtection).toBe(false);
    if (o.id === id) expect(o.items.map((i) => i.sku)).toEqual(['CAM-LIN-MAR-M']);
  });

  it('sem a foto da proteção, o lacre e a liberação são recusados', async () => {
    const o = await emSeparacao([PERFUME]);
    ateACaixaAberta(o, ['PER-CAF-50']);
    expect(foto(o, { step: 'caixa_fechada' })).toMatchObject({ ok: false, etapa: 'caixa_aberta' });
    expect(liberarExpedicao(s, o.id, ATOR, T0)).toMatchObject({ ok: false, erro: expect.stringContaining('proteção') });
    expect(foto(o, { step: 'caixa_aberta', tipo: 'protecao' }).ok).toBe(true);
    expect(foto(o, { step: 'caixa_fechada' }).ok).toBe(true);
    expect(liberarExpedicao(s, o.id, ATOR, T0).ok).toBe(true);
  });
});

describe('na separação', () => {
  it('o operador liga a exigência, que passa a travar a liberação, e fica no histórico da equipe', async () => {
    const o = await emSeparacao([CAMISA]);
    ateACaixaAberta(o, ['CAM-LIN-MAR-M']);
    expect(foto(o, { step: 'caixa_fechada' }).ok).toBe(true);
    expect(exigirProtecao(s, o.id, ATOR, T0).ok).toBe(true);
    expect(o).toMatchObject({ needsProtection: true, protectionAddedBy: ATOR });
    expect(exigirProtecao(s, o.id, ATOR, T0).ok).toBe(false);
    expect(liberarExpedicao(s, o.id, ATOR, T0)).toMatchObject({ ok: false, etapa: 'caixa_aberta' });
    expect(relatorioDaExpedicao(o).historico.at(-1)!.text).toContain('proteção na embalagem');
    expect(eventosParaCliente(o.events, {}).some((e) => /proteção/.test(e.text))).toBe(false);
  });

  it('quem ligou por engano desliga com motivo', async () => {
    const o = await emSeparacao([CAMISA]);
    exigirProtecao(s, o.id, ATOR, T0);
    expect(dispensarProtecao(s, o.id, ' ', false, ATOR, T0)).toMatchObject({ ok: false, erros: { motivo: expect.any(String) } });
    expect(dispensarProtecao(s, o.id, 'Marcada por engano', false, ATOR, T0).ok).toBe(true);
    expect(o.needsProtection).toBe(false);
    expect(o.protectionAddedBy).toBeUndefined();
    expect(dispensarProtecao(s, o.id, 'Marcada por engano', false, ATOR, T0).ok).toBe(false);
  });

  it('a exigência da peça só a gestão dispensa, com motivo registrado', async () => {
    const o = await emSeparacao([PERFUME]);
    expect(dispensarProtecao(s, o.id, 'Vai em caixa rígida', false, ATOR, T0)).toMatchObject({ ok: false, erro: expect.stringContaining('gestão') });
    expect(o.needsProtection).toBe(true);
    expect(dispensarProtecao(s, o.id, 'Vai em caixa rígida', true, GESTAO, T0).ok).toBe(true);
    expect(o.needsProtection).toBe(false);
    expect(o.events.at(-1)).toMatchObject({ actor: GESTAO, text: expect.stringContaining('Vai em caixa rígida') });
    expect(s.audit.at(-1)!.text).toContain('Vai em caixa rígida');
  });

  it('fora da separação, ou com um volume já liberado, nada muda', async () => {
    const o = await emSeparacao([CAMISA, BOLSA]);
    expect(definirVolumes(s, o.id, [['CAM-LIN-MAR-M'], ['BOL-COU-CAF']], ATOR, T0).ok).toBe(true);
    ateACaixaAberta(o, ['CAM-LIN-MAR-M'], 'vol-1');
    expect(foto(o, { step: 'caixa_fechada', volumeId: 'vol-1' }).ok).toBe(true);
    expect(liberarExpedicao(s, o.id, ATOR, T0, 'vol-1').ok).toBe(true);
    expect(exigirProtecao(s, o.id, ATOR, T0)).toMatchObject({ ok: false, erro: expect.stringContaining('Reabra') });
    expect(marcarEnviado(s, o.id, { postado: true, entregador: 'João Silva', volumeId: 'vol-1' }, ATOR, T0).ok).toBe(true);
    expect(exigirProtecao(s, o.id, ATOR, T0).ok).toBe(true);
    o.fulfillment = 'enviado';
    expect(dispensarProtecao(s, o.id, 'Tarde demais', true, GESTAO, T0).ok).toBe(false);
    expect(exigirProtecao(s, 'nao-existe', ATOR, T0).ok).toBe(false);
  });
});
