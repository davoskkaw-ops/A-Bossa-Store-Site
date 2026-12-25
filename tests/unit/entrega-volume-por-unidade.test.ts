import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order, StoreState } from '@/lib/data/types';
import { etapaPendenteRegistro, pacotesDoPedido } from '@/lib/domain/packing';
import { relatorioDaExpedicao } from '@/lib/domain/relatorio-expedicao';
import {
  definirVolumes,
  liberarExpedicao,
  marcarEnviado,
  registrarFoto,
  resolverConciliacao,
  salvarConferencia,
  type UnidadesDaPeca,
} from '@/lib/services/fulfillment';

const ATOR = 'Expedição demonstração';
const T0 = new Date('2026-12-24T12:00:00.000Z');
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const CAMISA = 'CAM-LIN-MAR-M';
const BOLSA = 'BOL-COU-CAF';

let s: StoreState;
let o: Order;
beforeEach(() => {
  resetState();
  s = getState();
  o = s.orders.find((x) => x.number === 1042)!;
  o.items = [{ ...o.items[0], qty: 3 }];
});

const dividir = (...grupos: UnidadesDaPeca[][]) => definirVolumes(s, o.id, grupos, ATOR, T0);
const conferir = (itens: UnidadesDaPeca[], volumeId?: string) => salvarConferencia(s, o.id, itens, ATOR, T0, volumeId);
const un = (qty: number, sku = CAMISA) => ({ sku, qty });
function fotos(volumeId?: string, sku = CAMISA) {
  const passos = [{ step: 'fotos_produtos', sku }, { step: 'caixa_aberta', tipo: 'geral' }, { step: 'caixa_fechada' }] as const;
  return passos.map((p) => registrarFoto(s, o.id, { ...p, volumeId, dataUrl: FOTO }, ATOR, T0).ok);
}
function sair(volumeId: string) {
  expect(liberarExpedicao(s, o.id, ATOR, T0, volumeId).ok).toBe(true);
  expect(marcarEnviado(s, o.id, { postado: true, entregador: 'João Silva', volumeId }, ATOR, T0).ok).toBe(true);
}

describe('dividir por unidade', () => {
  it('três unidades da mesma peça vão em duas caixas', () => {
    expect(dividir([un(1)], [un(2)])).toMatchObject({ ok: true });
    expect(pacotesDoPedido(o).map((v) => v.unidades)).toEqual([{ [CAMISA]: 1 }, { [CAMISA]: 2 }]);
  });

  it.each([
    ['falta unidade', [[un(1)], [un(1)]], 'Falta'],
    ['sobra unidade', [[un(2)], [un(2)]], 'mais unidades'],
    ['quantidade quebrada', [[un(1.5)], [un(1.5)]], 'inteira'],
    ['quantidade zero', [[un(3)], [un(0)]], 'inteira'],
    ['quantidade negativa', [[un(4)], [un(-1)]], 'inteira'],
    ['quantidade que não é número', [[un(1)], [{ sku: CAMISA, qty: '2' as unknown as number }]], 'inteira'],
    ['caixa vazia', [[un(3)], []], 'pelo menos um item'],
    ['peça de fora', [[un(3)], [un(1, BOLSA)]], 'fora deste pedido'],
  ])('recusa: %s', (_nome, grupos, texto) => {
    expect(dividir(...grupos)).toMatchObject({ ok: false, erro: expect.stringContaining(texto) });
    expect(o.packages).toBeUndefined();
  });

  it('depois de contar uma unidade, o pedido não se divide mais', () => {
    expect(conferir([un(1)]).ok).toBe(true);
    expect(dividir([un(1)], [un(2)])).toMatchObject({ ok: false, erro: expect.stringContaining('Já há conferência') });
  });

  it('pedido dividido do jeito antigo, sem quantidade por caixa, continua valendo', () => {
    o.items = [...o.items, { ...o.items[0], sku: BOLSA, variantId: BOLSA, qty: 1 }];
    const vazio = { checkedSkus: [], photos: [], released: false };
    o.packages = [{ id: 'vol-1', numero: 1, skus: [CAMISA], ...vazio }, { id: 'vol-2', numero: 2, skus: [BOLSA], ...vazio }];
    expect(pacotesDoPedido(o).map((v) => v.unidades)).toEqual([{ [CAMISA]: 3 }, { [BOLSA]: 1 }]);
    o.packages[0].checkedSkus = [CAMISA];
    expect(pacotesDoPedido(o)[0].conferidas).toEqual({ [CAMISA]: 3 });
    expect(fotos('vol-1')).toEqual([true, true, true]);
    sair('vol-1');
    expect(o.packages[0].shippedAt).toBeTruthy();
  });
});

describe('conferir por unidade', () => {
  it('1 de 3 fica guardado, mas não conclui a linha', () => {
    expect(conferir([un(1)]).ok).toBe(true);
    const [v] = pacotesDoPedido(o);
    expect(v.conferidas).toEqual({ [CAMISA]: 1 });
    expect(v.checkedSkus).toEqual([]);
    expect(etapaPendenteRegistro(v.skus, v, false)?.etapa).toBe('conferencia');
    expect(fotos()).toEqual([true, false, false]);
    expect(liberarExpedicao(s, o.id, ATOR, T0)).toMatchObject({ ok: false, etapa: 'conferencia' });
    expect(o.events.some((e) => e.text === 'conferência salva (1 de 3 unidades).')).toBe(true);
  });

  it('3 de 3 conclui, e voltar para 2 desfaz', () => {
    conferir([un(3)]);
    expect(pacotesDoPedido(o)[0].checkedSkus).toEqual([CAMISA]);
    conferir([un(2)]);
    expect(pacotesDoPedido(o)[0]).toMatchObject({ checkedSkus: [], conferidas: { [CAMISA]: 2 } });
    conferir([un(0)]);
    expect(pacotesDoPedido(o)[0].conferidas).toEqual({ [CAMISA]: 0 });
  });

  it.each([[4], [-1], [1.5], [NaN]])('recusa contar %s de 3', (n) => {
    expect(conferir([un(n)])).toMatchObject({ ok: false, etapa: 'conferencia' });
    expect(pacotesDoPedido(o)[0].conferidas).toEqual({ [CAMISA]: 0 });
  });

  it('cada caixa conta as próprias unidades', () => {
    dividir([un(1)], [un(2)]);
    expect(conferir([un(2)], 'vol-1').ok).toBe(false);
    expect(conferir([un(1)], 'vol-1').ok).toBe(true);
    expect(conferir([un(1)], 'vol-2').ok).toBe(true);
    expect(pacotesDoPedido(o).map((v) => v.checkedSkus)).toEqual([[CAMISA], []]);
  });
});

describe('depois da divisão, cada caixa responde pelas unidades dela', () => {
  beforeEach(() => {
    dividir([un(1)], [un(2)]);
    conferir([un(1)], 'vol-1');
    expect(fotos('vol-1')).toEqual([true, true, true]);
  });

  it('a caixa que não foi liberada não sai pela outra', () => {
    sair('vol-1');
    const r = marcarEnviado(s, o.id, { postado: true, entregador: 'João Silva', volumeId: 'vol-2' }, ATOR, T0);
    expect(r).toMatchObject({ ok: false, erro: 'Libere este volume antes de registrar a saída para entrega.' });
    expect(o.packages![1].shippedAt).toBeUndefined();
  });

  it('o e-mail e o relatório do volume dizem quantas unidades vão nele', () => {
    sair('vol-1');
    const email = s.orderEmails!.find((m) => m.kind === 'envio')!;
    expect(email.text).toContain('1 unidade');
    expect(email.text).not.toContain('3 unidades');
    expect(relatorioDaExpedicao(o).volumes.map((v) => v.itens.map((i) => [i.qty, i.conferidas]))).toEqual([[[1, 1]], [[2, 0]]]);
  });

  it('o estorno depois de uma caixa sair devolve ao estoque só o que não saiu', () => {
    sair('vol-1');
    const estoque = () => s.products.flatMap((p) => p.variants).find((v) => v.sku === CAMISA)!.stock;
    const antes = estoque();
    Object.assign(o, { reconciliationNeeded: true, stockConsumed: true });
    o.payment.status = 'estornado';
    expect(resolverConciliacao(s, o.id, 'estornar', 'Estorno no provedor', ATOR, T0)).toMatchObject({ ok: true });
    expect(estoque()).toBe(antes + 2);
  });
});
