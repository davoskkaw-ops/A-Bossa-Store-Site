import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { opcoesDaPeca } from '@/lib/domain/atendimento';
import { atualizarProtocolo, registrarSaidaDaTroca, solicitarTroca, virarDevolucao } from '@/lib/services/atendimento';
import { registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const DEPOIS = new Date('2026-12-24T13:00:00.000Z');
const ATOR = 'Gestão demonstração';
const VOLTA = 'CAM-LIN-ARE-M';
const SAI = 'CAM-LIN-ARE-G';

let o: Order;
const variacao = (sku: string) => getState().products.flatMap((p) => p.variants).find((v) => v.sku === sku)!;
const estoque = (sku: string) => variacao(sku).stock;
const protocolo = () => getState().exchanges.at(-1)!;
const pedir = (kind: 'troca' | 'devolucao' = 'troca', qty = 2) => {
  expect(solicitarTroca(getState(), o.customerId, o.id, { kind, sku: VOLTA, qty, motivo: 'Quero o tamanho G' }, AGORA).ok).toBe(true);
  expect(atualizarProtocolo(getState(), protocolo().id, { status: 'aprovada', texto: '' }, ATOR, AGORA).ok).toBe(true);
};
const concluir = (voltaram: number, saida?: { sku: string; qty: number }) =>
  atualizarProtocolo(getState(), protocolo().id, { status: 'concluida', texto: '', voltaram, saida }, ATOR, DEPOIS);
const foto = () => JSON.stringify([getState().products, getState().exchanges, getState().orders, getState().stockMovements, getState().audit, getState().orderEmails]);

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  o = s.orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'entregue', stockConsumed: true, reconciliationNeeded: false, refunds: undefined, packages: undefined, pickup: undefined });
  o.payment.status = 'aprovado';
  o.items = [{ ...o.items[0], productId: 'p-camisa-linho', variantId: VOLTA, sku: VOLTA, name: 'Camisa de linho', optionsLabel: 'Areia · M', qty: 3 }];
});

describe('T1: a troca concluída baixa a peça que sai', () => {
  it('repõe o que voltou e baixa a opção enviada, uma vez, com motivo, pedido e responsável', () => {
    pedir();
    const [voltaAntes, saiAntes] = [estoque(VOLTA), estoque(SAI)];
    expect(concluir(1, { sku: SAI, qty: 2 }).ok).toBe(true);
    expect(estoque(VOLTA)).toBe(voltaAntes + 1);
    expect(estoque(SAI)).toBe(saiAntes - 2);
    const { protocolo: codigo, sent } = protocolo();
    expect(sent).toEqual({ sku: SAI, label: 'Areia · G', qty: 2, by: ATOR, at: DEPOIS.toISOString() });
    expect(getState().stockMovements).toEqual([
      expect.objectContaining({ sku: VOLTA, delta: 1, tipo: 'devolucao', pedidoId: o.id }),
      expect.objectContaining({ sku: SAI, delta: -2, tipo: 'saida', motivo: `Troca ${codigo}`, pedidoId: o.id, ator: ATOR, criadoEm: DEPOIS.toISOString() }),
    ]);
    expect(getState().audit.some((a) => a.area === 'estoque' && a.text === `${SAI}: saída -2 (${saiAntes} → ${saiAntes - 2}). Motivo: Troca ${codigo}. Responsável: ${ATOR}.`)).toBe(true);
    expect(o.events.map((e) => e.text)).toContain(`Troca ${codigo}: a peça nova é Camisa de linho, Areia · G, 2 unidades.`);
  });

  it('concluir de novo (clique duplo, outra aba) não baixa outra vez', () => {
    pedir();
    const antes = estoque(SAI);
    expect(concluir(0, { sku: SAI, qty: 1 }).ok).toBe(true);
    expect(concluir(0, { sku: SAI, qty: 1 }).ok).toBe(false);
    expect(registrarSaidaDaTroca(getState(), protocolo().id, { sku: SAI, qty: 1 }, ATOR, DEPOIS).ok).toBe(false);
    expect(estoque(SAI)).toBe(antes - 1);
  });

  it('sem estoque da opção, recusa com frase clara e não grava nada', () => {
    pedir();
    variacao(SAI).stock = 3;
    variacao(SAI).reserved = 2;
    const antes = foto();
    expect(concluir(2, { sku: SAI, qty: 2 })).toMatchObject({ ok: false, erros: { saida: expect.stringContaining('resta 1 unidade') } });
    variacao(SAI).reserved = 3;
    const semNada = foto();
    expect(concluir(2, { sku: SAI, qty: 1 })).toMatchObject({ ok: false, erros: { saida: expect.stringContaining('está esgotada') } });
    expect(foto()).toBe(semNada);
    expect(antes).not.toBe(semNada);
    expect(protocolo()).toMatchObject({ status: 'aprovada' });
    expect(protocolo().restocked).toBeUndefined();
  });

  it('a mesma opção pode sair com a unidade que acabou de voltar', () => {
    pedir('troca', 1);
    variacao(VOLTA).stock = 0;
    expect(concluir(0, { sku: VOLTA, qty: 1 }).ok).toBe(false);
    expect(concluir(1, { sku: VOLTA, qty: 1 }).ok).toBe(true);
    expect(estoque(VOLTA)).toBe(0);
  });

  it('só opção da mesma peça, em quantidade inteira até a do protocolo', () => {
    pedir();
    const antes = foto();
    for (const sku of ['', 'BOL-COU-CAR', 'NAO-EXISTE']) expect(concluir(0, { sku, qty: 1 })).toMatchObject({ ok: false, erros: { saida: expect.any(String) } });
    for (const qty of [0, -1, 3, 1.5, NaN]) expect(concluir(0, { sku: SAI, qty })).toMatchObject({ ok: false, erros: { saidaQty: expect.stringContaining('de 1 a 2') } });
    expect(foto()).toBe(antes);
  });

  it('sem escolha, vale o padrão: a mesma opção e a quantidade do protocolo', () => {
    pedir();
    const antes = estoque(VOLTA);
    expect(concluir(0).ok).toBe(true);
    expect(protocolo().sent).toMatchObject({ sku: VOLTA, qty: 2 });
    expect(estoque(VOLTA)).toBe(antes - 2);
  });

  it('devolução não baixa nada', () => {
    pedir('devolucao');
    registrarReembolso(getState(), o.id, { valorCents: protocolo().refundCents!, motivo: 'Devolução', chave: 'r' }, ATOR, DEPOIS);
    const antes = estoque(SAI);
    expect(concluir(2, { sku: SAI, qty: 2 }).ok).toBe(true);
    expect(estoque(SAI)).toBe(antes);
    expect(protocolo().sent).toBeUndefined();
    expect(getState().stockMovements.map((m) => m.tipo)).toEqual(['devolucao']);
    expect(registrarSaidaDaTroca(getState(), protocolo().id, { sku: SAI, qty: 1 }, ATOR, DEPOIS).ok).toBe(false);
  });
});

describe('T1: troca concluída antes do registro da saída', () => {
  beforeEach(() => {
    pedir();
    Object.assign(protocolo(), { status: 'concluida', restocked: { qty: 1, by: ATOR, at: AGORA.toISOString() } });
  });

  it('aceita o registro tardio uma vez só, pela mesma regra', () => {
    const antes = estoque(SAI);
    expect(registrarSaidaDaTroca(getState(), protocolo().id, { sku: SAI, qty: 1 }, ATOR, DEPOIS).ok).toBe(true);
    expect(registrarSaidaDaTroca(getState(), protocolo().id, { sku: SAI, qty: 1 }, ATOR, DEPOIS)).toMatchObject({ ok: false, erro: expect.stringContaining('já está registrada') });
    expect(estoque(SAI)).toBe(antes - 1);
    expect(protocolo().sent).toMatchObject({ sku: SAI, qty: 1, by: ATOR, at: DEPOIS.toISOString() });
    expect(getState().stockMovements).toHaveLength(1);
  });

  it('sem estoque recusa, e troca ainda aberta não usa este caminho', () => {
    variacao(SAI).stock = 0;
    expect(registrarSaidaDaTroca(getState(), protocolo().id, { sku: SAI, qty: 1 }, ATOR, DEPOIS)).toMatchObject({ ok: false, erros: { saida: expect.any(String) } });
    protocolo().status = 'aprovada';
    expect(registrarSaidaDaTroca(getState(), protocolo().id, { sku: VOLTA, qty: 1 }, ATOR, DEPOIS).ok).toBe(false);
  });
});

describe('T1: sem estoque, a troca pode virar devolução do valor', () => {
  it('calcula o valor, exige o dinheiro registrado e conclui sem baixar peça', () => {
    pedir('troca', 1);
    const antes = estoque(SAI);
    expect(virarDevolucao(getState(), protocolo().id, ATOR, DEPOIS).ok).toBe(true);
    expect(protocolo()).toMatchObject({ kind: 'devolucao', status: 'aprovada' });
    expect(protocolo().refundCents).toBeGreaterThan(0);
    expect(o.events.at(-1)).toMatchObject({ actor: ATOR, at: DEPOIS.toISOString() });
    expect(virarDevolucao(getState(), protocolo().id, ATOR, DEPOIS).ok).toBe(false);
    expect(concluir(1)).toMatchObject({ ok: false, erro: expect.stringContaining('registre em Ações') });
    registrarReembolso(getState(), o.id, { valorCents: protocolo().refundCents!, motivo: 'Sem estoque para trocar', chave: 'r' }, ATOR, DEPOIS);
    expect(concluir(1).ok).toBe(true);
    expect(estoque(SAI)).toBe(antes);
  });

  it('protocolo encerrado ou pedido já devolvido por inteiro não vira devolução', () => {
    pedir('troca', 1);
    registrarReembolso(getState(), o.id, { valorCents: o.totalCents, motivo: 'Tudo', chave: 'r' }, ATOR, DEPOIS);
    expect(virarDevolucao(getState(), protocolo().id, ATOR, DEPOIS).ok).toBe(false);
    protocolo().status = 'recusada';
    expect(virarDevolucao(getState(), protocolo().id, ATOR, DEPOIS).ok).toBe(false);
  });
});

it('as opções da peça mostram o disponível, sem as unidades reservadas', () => {
  variacao(SAI).stock = 2;
  variacao(SAI).reserved = 1;
  const opcoes = opcoesDaPeca(getState().products, 'p-camisa-linho');
  expect(opcoes.find((x) => x.sku === SAI)).toEqual({ sku: SAI, rotulo: 'Areia · G', disponivel: 1 });
  expect(opcoesDaPeca(getState().products, 'nao-existe')).toEqual([]);
});
