import { beforeEach, describe, expect, it, vi } from 'vitest';
import { quemRegistrou } from '@/components/admin/format';
import { toOrderView } from '@/components/store/data';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { responderMensagem } from '@/lib/services/atendimento';
import { applyPaymentEvent } from '@/lib/services/payments';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T12:00:00.000Z');
let o: Order;

beforeEach(() => {
  resetState();
  o = getState().orders.find((x) => x.number === 1042)!;
});

describe('P4: textos do histórico', () => {
  it('valor divergente aparece em reais, nunca em centavos', async () => {
    o.payment.status = 'pendente';
    const pago = o.totalCents + 1000;
    await applyPaymentEvent({ eventId: 'ev-1', orderId: o.id, status: 'aprovado', amountCents: pago }, AGORA);
    const { text } = getState().orders.find((x) => x.id === o.id)!.events.at(-1)!;
    expect(text.replace(/\s/g, ' ')).toBe('Valor recebido (R$ 211,00) diferente do total do pedido (R$ 201,00). Conciliação necessária.');
    expect(text).not.toContain(String(pago));
  });

  it('aviso fora de ordem usa os nomes das situações e fica só com a gestão', async () => {
    o.payment.status = 'estornado';
    await applyPaymentEvent({ eventId: 'ev-2', orderId: o.id, status: 'aprovado', amountCents: o.totalCents }, AGORA);
    const atual = getState().orders.find((x) => x.id === o.id)!;
    expect(atual.events.at(-1)).toMatchObject({
      soGestao: true,
      text: 'Aviso de pagamento ignorado: o pedido está em "Estornado" e não pode passar para "Pagamento aprovado".',
    });
    expect(toOrderView(atual, getState().products).events.some((e) => e.text.includes('ignorado'))).toBe(false);
  });

  it('a resposta do atendimento é registrada pelo protocolo, e quem registrou aparece pelo nome', () => {
    const msg = getState().messages.at(-1) ?? { id: 'msg-1', userId: o.customerId, customerName: 'Ana', tema: 'troca' as const, body: 'Olá', status: 'aberta' as const, createdAt: '', updatedAt: '' };
    Object.assign(msg, { protocolo: 'ATE-1' });
    if (!getState().messages.includes(msg)) getState().messages.push(msg);
    responderMensagem(getState(), msg.id, 'Tudo certo.', 'Gestão', AGORA);
    expect(getState().audit.at(-1)!.text).toBe('Resposta ao atendimento ATE-1.');
    expect(['cliente:u-9', 'cliente', 'sistema', 'pagamento', 'Marina'].map(quemRegistrou)).toEqual(['Cliente', 'Cliente', 'Sistema', 'Pagamento', 'Marina']);
  });
});
