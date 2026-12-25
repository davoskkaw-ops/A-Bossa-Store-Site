import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Exchange, Order } from '@/lib/data/types';
import { textoDaOpcaoPedida } from '@/lib/domain/atendimento';
import { atualizarProtocolo, solicitarTroca, virarDevolucao } from '@/lib/services/atendimento';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const ATOR = 'Gestão demonstração';
const M = 'CAM-LIN-ARE-M';
const G = 'CAM-LIN-ARE-G';
const ESGOTADA = 'CAM-LIN-MAR-GG';
let o: Order;
const variante = (sku: string) => getState().products.flatMap((p) => p.variants).find((v) => v.sku === sku)!;
const pedir = (quer: string | undefined, extra: object = {}) =>
  solicitarTroca(getState(), o.customerId, o.id, { kind: 'troca', sku: M, qty: 1, motivo: 'Ficou pequena', quer, ...extra }, AGORA);
const protocolo = (): Exchange => getState().exchanges.at(-1)!;

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  o = s.orders.find((x) => x.number === 1042)!;
  o.items = [{ ...o.items[0], sku: M, variantId: M, qty: 3 }];
  Object.assign(o, { fulfillment: 'entregue', stockConsumed: true });
  o.payment.status = 'aprovado';
});

describe('T7: a opção que o cliente quer', () => {
  it('fica no protocolo e no histórico, pelo nome', () => {
    expect(pedir(G).ok).toBe(true);
    expect(protocolo().wanted).toEqual({ sku: G, label: 'Areia · G' });
    expect(o.events.at(-1)!.text).toMatch(/Quer Areia · G\.$/);
  });

  it('a mesma opção vale mesmo esgotada: a peça veio com defeito', () => {
    variante(M).stock = 0;
    expect(pedir(M).ok).toBe(true);
    expect(protocolo().wanted?.sku).toBe(M);
    expect(o.events.at(-1)!.text).toMatch(/Quer a mesma opção \(peça com defeito\)\.$/);
  });

  it('recusa opção esgotada, com menos unidades que o pedido, de outra peça ou sem escolha; nada é registrado', () => {
    variante(G).stock = 1;
    for (const [quer, extra] of [[ESGOTADA, {}], [G, { qty: 2 }], ['BOL-COU-CAR', {}], ['', {}]] as const) {
      expect(pedir(quer, extra)).toMatchObject({ ok: false, erros: { quer: expect.any(String) } });
    }
    expect(getState().exchanges).toHaveLength(0);
  });

  it('devolução não guarda opção, e protocolo sem ela continua valendo', () => {
    expect(pedir(G, { kind: 'devolucao' }).ok).toBe(true);
    expect(protocolo().wanted).toBeUndefined();
    expect(pedir(undefined).ok).toBe(true);
    expect(protocolo().wanted).toBeUndefined();
  });

  it('o mesmo envio repetido não abre outro protocolo; pedir outra opção é outro pedido', () => {
    pedir(G);
    pedir(G);
    expect(getState().exchanges).toHaveLength(1);
    pedir('CAM-LIN-ARE-P');
    expect(getState().exchanges).toHaveLength(2);
  });

  it('ao concluir sem outra escolha, sai do estoque a opção que o cliente pediu', () => {
    pedir(G);
    const t = protocolo();
    t.status = 'aprovada';
    const antes = [variante(M).stock, variante(G).stock];
    expect(atualizarProtocolo(getState(), t.id, { status: 'concluida', texto: '', voltaram: 1 }, ATOR, AGORA).ok).toBe(true);
    expect([variante(M).stock, variante(G).stock]).toEqual([antes[0] + 1, antes[1] - 1]);
    expect(t.sent?.sku).toBe(G);
  });

  it('troca que virou devolução do valor deixa de dizer que o cliente quer uma opção', () => {
    pedir(G);
    const t = protocolo();
    expect(textoDaOpcaoPedida(t)).toBe('Areia · G');
    expect(virarDevolucao(getState(), t.id, ATOR, AGORA).ok).toBe(true);
    expect(textoDaOpcaoPedida(t)).toBeNull();
  });
});
