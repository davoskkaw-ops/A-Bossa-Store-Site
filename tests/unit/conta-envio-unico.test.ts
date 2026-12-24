// Todo envio da conta vale uma vez: o segundo pedido igual, segundos depois, não cria outro registro.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { atualizarProtocolo, registrarMensagem, solicitarTroca } from '@/lib/services/atendimento';

const sessao = vi.hoisted(() => ({ id: '' }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));
vi.mock('@/lib/auth/session', () => ({ getSessionUser: async () => ({ id: sessao.id }) }));

const INICIO = new Date('2026-12-24T12:00:00.000Z').getTime();
const segundos = (n: number) => new Date(INICIO + n * 1000);
const SKU = 'CAM-LIN-MAR-M';
let o: Order;

beforeEach(() => {
  resetState();
  o = getState().orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'entregue', refunds: undefined });
  o.payment.status = 'aprovado';
  o.items = [{ ...o.items[0], productId: 'p-camisa-linho', variantId: SKU, sku: SKU, qty: 3 }];
  sessao.id = o.customerId;
});

describe('mensagem ao atendimento', () => {
  const enviar = (n: number, extra: object = {}, conta = o.customerId) =>
    registrarMensagem(getState(), conta, { tema: 'pedido', orderId: o.id, body: 'Quando chega o meu pedido?', ...extra }, segundos(n));
  const total = () => getState().messages.filter((m) => m.body.startsWith('Quando chega')).length;

  it('o segundo envio igual devolve o protocolo do primeiro, sem criar outro', () => {
    const primeira = enviar(0);
    const segunda = enviar(2);
    expect(total()).toBe(1);
    expect(segunda).toMatchObject({ ok: true, id: primeira.ok && primeira.id });
    expect(segunda.ok && segunda.mensagem).toMatch(/^Esta mensagem já foi enviada\. Protocolo ATE-/);
    expect(getState().audit.filter((a) => a.text.startsWith('Mensagem de atendimento'))).toHaveLength(1);
  });

  it('texto, assunto, pedido ou conta diferente é outro envio, e o mesmo texto vale de novo mais tarde', () => {
    enviar(0);
    enviar(1, { tema: 'entrega' });
    enviar(2, { orderId: undefined });
    enviar(3, { body: 'Quando chega o meu pedido? Preciso até sexta.' });
    enviar(4, { orderId: undefined }, getState().users.find((u) => u.id !== o.customerId)!.id);
    expect(total()).toBe(5);
    enviar(60);
    expect(total()).toBe(6);
  });
});

describe('troca e devolução', () => {
  const pedir = (n: number, extra: object = {}) =>
    solicitarTroca(getState(), o.customerId, o.id, { kind: 'devolucao', sku: SKU, qty: 1, motivo: 'Ficou grande', ...extra }, segundos(n));

  it('um pedido, um protocolo: o segundo igual não consome outra unidade', () => {
    const primeiro = pedir(0);
    const segundo = pedir(1);
    expect(getState().exchanges).toHaveLength(1);
    expect(segundo).toMatchObject({ ok: true, id: primeiro.ok && primeiro.id });
    expect(segundo.ok && segundo.mensagem).toMatch(/^Este pedido já foi registrado\. Protocolo DEV-/);
    expect(o.events.filter((e) => e.text.startsWith('Devolução solicitada'))).toHaveLength(1);
  });

  it('vale também quando era a última unidade, sem trocar a resposta por um erro', () => {
    o.items[0].qty = 1;
    pedir(0);
    expect(pedir(1).ok).toBe(true);
    expect(getState().exchanges).toHaveLength(1);
  });

  it('outro tipo, outro motivo ou mais tarde é outro pedido', () => {
    pedir(0);
    expect(pedir(1, { kind: 'troca' }).ok).toBe(true);
    expect(pedir(60).ok).toBe(true);
    expect(getState().exchanges).toHaveLength(3);
  });

  it('depois que a equipe recusa, o mesmo pedido é um pedido novo', () => {
    const primeiro = pedir(0);
    atualizarProtocolo(getState(), getState().exchanges[0].id, { status: 'recusada', texto: 'A peça foi usada.', voltaram: 0 }, 'Gestão', segundos(1));
    const segundo = pedir(2);
    expect(segundo.ok).toBe(true);
    expect(segundo.ok && segundo.id).not.toBe(primeiro.ok && primeiro.id);
    expect(getState().exchanges).toHaveLength(2);
  });
});

describe('endereço', () => {
  it('o mesmo endereço enviado duas vezes fica salvo uma vez', async () => {
    const { saveAddressAction } = await import('@/app/actions/conta');
    const dados = () => {
      const f = new FormData();
      const campos = { label: 'Casa da praia', cep: '50030-230', street: 'Rua do Teste', number: '10', complement: '', district: 'Recife', city: 'Recife', uf: 'PE' };
      for (const [k, v] of Object.entries(campos)) f.set(k, v);
      return f;
    };
    const salvos = () => getState().users.find((u) => u.id === o.customerId)!.addresses.filter((a) => a.label === 'Casa da praia').length;
    expect((await saveAddressAction({}, dados())).ok).toBe(true);
    expect(await saveAddressAction({}, dados())).toMatchObject({ ok: true, message: 'Endereço salvo.' });
    expect(salvos()).toBe(1);
  });
});
