import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { atualizarProtocolo, solicitarTroca } from '@/lib/services/atendimento';
import { registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const ATOR = 'Gestão demonstração';
const SKU = 'CAM-LIN-MAR-M';
/** A troca também baixa a peça que sai: aqui, sempre outra opção, para o estoque da devolvida contar só a volta. */
const SAIDA = { sku: 'CAM-LIN-MAR-G', qty: 1 };

let o: Order;
const estoque = () => getState().products.flatMap((p) => p.variants).find((v) => v.sku === SKU)!.stock;
const protocolo = () => getState().exchanges.at(-1)!;
const pedir = (kind: 'troca' | 'devolucao', qty = 2) =>
  solicitarTroca(getState(), o.customerId, o.id, { kind, sku: SKU, qty, motivo: 'Não serviu' }, AGORA);
const mover = (status: string, voltaram?: number, texto = '') =>
  atualizarProtocolo(getState(), protocolo().id, { status, texto, voltaram, saida: SAIDA }, ATOR, AGORA);
const devolverDinheiro = (valorCents = protocolo().refundCents!) => registrarReembolso(getState(), o.id, { valorCents, motivo: 'Devolução da peça', chave: 'r-1' }, ATOR, AGORA);

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  o = s.orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'entregue', stockConsumed: true, reconciliationNeeded: false, refunds: undefined, packages: undefined, pickup: undefined });
  o.payment.status = 'aprovado';
  o.items = [{ ...o.items[0], productId: 'p-camisa-linho', variantId: SKU, sku: SKU, qty: 3 }];
});

describe('P5: a peça devolvida volta ao estoque ao concluir o protocolo', () => {
  it('a troca concluída com 1 de 2 unidades em condição de venda soma 1, com movimento, protocolo e operador', () => {
    pedir('troca');
    mover('aprovada');
    const antes = estoque();
    expect(mover('concluida', 1).ok).toBe(true);
    expect(estoque()).toBe(antes + 1);
    const { protocolo: codigo, restocked } = protocolo();
    expect(restocked).toEqual({ qty: 1, by: ATOR, at: AGORA.toISOString() });
    expect(getState().stockMovements).toEqual([
      expect.objectContaining({ sku: SKU, delta: 1, tipo: 'devolucao', ator: ATOR, pedidoId: o.id, criadoEm: AGORA.toISOString(), motivo: `Troca ${codigo}: peça em condição de venda` }),
      expect.objectContaining({ sku: SAIDA.sku, delta: -1, tipo: 'saida' }),
    ]);
    expect(getState().audit.some((a) => a.area === 'estoque' && a.text.startsWith(`${SKU}: devolução +1 (${antes} → ${antes + 1}).`) && a.text.includes(codigo))).toBe(true);
    expect(o.events.at(-2)).toMatchObject({ soGestao: true, text: `Troca ${codigo}: 1 de 2 unidades voltou ao estoque.` });
  });

  it('zero é resposta válida: fica registrado e o estoque não muda', () => {
    pedir('devolucao');
    mover('aprovada');
    devolverDinheiro();
    const antes = estoque();
    expect(mover('concluida', 0).ok).toBe(true);
    expect(estoque()).toBe(antes);
    expect(protocolo().restocked).toMatchObject({ qty: 0, by: ATOR });
    expect(getState().stockMovements).toEqual([]);
    expect(o.events.at(-2)!.text).toContain('nenhuma das 2 unidades voltou ao estoque');
  });

  it('sem a resposta, ou fora de 0 a quantidade pedida, nada muda', () => {
    pedir('troca');
    mover('aprovada');
    const antes = estoque();
    for (const v of [undefined, -1, 3, 1.5, NaN]) {
      expect(mover('concluida', v as number)).toMatchObject({ ok: false, erros: { voltaram: expect.stringContaining('de 0 a 2') } });
    }
    expect(protocolo().status).toBe('aprovada');
    expect(estoque()).toBe(antes);
  });

  it('clique duplo não soma de novo', () => {
    pedir('troca');
    mover('aprovada');
    const antes = estoque();
    mover('concluida', 2);
    expect(mover('concluida', 2).ok).toBe(false);
    expect(estoque()).toBe(antes + 2);
    expect(getState().stockMovements).toHaveLength(2);
  });

  it('o estorno total de pedido entregue não devolve estoque: só o protocolo soma a peça', () => {
    pedir('devolucao');
    mover('aprovada');
    const antes = estoque();
    expect(devolverDinheiro(o.totalCents).ok).toBe(true);
    expect(o.payment.status).toBe('estornado');
    expect(estoque()).toBe(antes);
    expect(mover('concluida', 2).ok).toBe(true);
    expect(estoque()).toBe(antes + 2);
  });

  it('o estorno total antes do envio devolve o estoque e não deixa abrir protocolo', () => {
    o.fulfillment = 'a_separar';
    const antes = estoque();
    devolverDinheiro(o.totalCents);
    expect(estoque()).toBe(antes + 3);
    expect(pedir('devolucao').ok).toBe(false);
  });

  it('peça que saiu do cadastro: pede zero em vez de perder a unidade', () => {
    pedir('troca');
    mover('aprovada');
    for (const p of getState().products) p.variants = p.variants.filter((v) => v.sku !== SKU);
    expect(mover('concluida', 1)).toMatchObject({ ok: false, erros: { voltaram: expect.stringContaining('cadastro') } });
    expect(mover('concluida', 0).ok).toBe(true);
  });
});
