import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { atualizarProtocolo, solicitarTroca } from '@/lib/services/atendimento';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const SKU = 'CAM-LIN-MAR-M';
let o: Order;
const caixa = () => getState().orderEmails!.filter((m) => m.kind === 'protocolo');
const protocolo = () => getState().exchanges.at(-1)!;
const pedir = (kind: 'troca' | 'devolucao') => solicitarTroca(getState(), o.customerId, o.id, { kind, sku: SKU, qty: 1, motivo: 'Não serviu' }, AGORA);
const mover = (status: string, texto = '', voltaram = 0) => atualizarProtocolo(getState(), protocolo().id, { status, texto, voltaram }, 'Gestão', AGORA);

beforeEach(() => {
  resetState();
  o = getState().orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'entregue', refunds: undefined });
  o.payment.status = 'aprovado';
  o.items = [{ ...o.items[0], sku: SKU, variantId: SKU, name: 'Camisa <b>linho</b>', qty: 2 }];
});

describe('P6: mensagem ao cliente a cada mudança do protocolo', () => {
  it('aprovada, com protocolo, situação, orientação e valor, sem ter sido enviada', () => {
    pedir('devolucao');
    expect(caixa()).toHaveLength(0);
    mover('aprovada', 'Envie pelos Correios.\nO frete é por nossa conta. <i>');
    expect(caixa()).toHaveLength(1);
    const [m] = caixa();
    const { protocolo: codigo, refundCents } = protocolo();
    expect(m).toMatchObject({ orderId: o.id, to: 'ana.lima@demo.bossa.local', status: 'nao_enviada', createdAt: AGORA.toISOString(), subject: `Devolução aprovada: protocolo ${codigo}` });
    for (const parte of [codigo, 'Situação: Aprovada', 'Envie pelos Correios.\nO frete é por nossa conta.', `#${o.number}`, `/conta/pedidos/${o.id}`]) expect(m.text).toContain(parte);
    expect(m.text.replace(/\D/g, '')).toContain(String(refundCents));
    expect(m.html).toContain('Envie pelos Correios.<br>O frete é por nossa conta. &lt;i&gt;');
    expect(m.html).toContain('Camisa &lt;b&gt;linho&lt;/b&gt;');
    expect(m.html).not.toContain(SKU);
  });

  it('recusada leva a explicação da equipe; concluída fecha a conversa; uma mensagem por mudança', () => {
    pedir('troca');
    mover('recusada', 'A peça foi usada.');
    expect(caixa().map((m) => m.subject)).toEqual([expect.stringMatching(/^Troca recusada: protocolo TRC-/)]);
    expect(caixa()[0].text).toContain('A peça foi usada.');
    pedir('troca');
    mover('aprovada');
    expect(caixa()[1].text).toContain('fale com o atendimento');
    mover('concluida', 'Obrigada.');
    expect(mover('concluida', 'Obrigada.').ok).toBe(false);
    expect(caixa().map((m) => m.subject.split(':')[0])).toEqual(['Troca recusada', 'Troca aprovada', 'Troca concluída']);
  });

  it('em análise, resposta sem mudança e recusa do servidor não preparam nada', () => {
    pedir('troca');
    mover('em_analise');
    mover('em_analise', 'Estamos vendo.');
    mover('recusada');
    mover('concluida');
    expect(caixa()).toHaveLength(0);
  });
});
