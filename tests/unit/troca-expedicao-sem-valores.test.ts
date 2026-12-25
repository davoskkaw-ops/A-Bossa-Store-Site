import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toOrderView } from '@/components/store/data';
import { getState, resetState } from '@/lib/data/store';
import type { Exchange, Order } from '@/lib/data/types';
import { abrirContestacao, encerrarContestacao } from '@/lib/services/contestacao';
import { historicoDoPedido, protocoloPorPapel, semValores } from '@/lib/services/historico';
import { applyPaymentEvent } from '@/lib/services/payments';
import { devolverRecebido } from '@/lib/services/recebimento';
import { registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const ATOR = 'Gestão demonstração';
let o: Order;
const paraExpedicao = () => historicoDoPedido(o, false);

beforeEach(() => {
  resetState();
  o = getState().orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'entregue', stockConsumed: true, reconciliationNeeded: false, refunds: undefined });
  o.payment.status = 'aprovado';
});

describe('T3: a expedição lê o histórico sem valores', () => {
  it('devolução registrada pela gestão: sem valor e sem motivo; a gestão e o cliente continuam vendo', () => {
    registrarReembolso(getState(), o.id, { valorCents: 5000, motivo: 'Acordo com o cliente', chave: 'k' }, ATOR, AGORA);
    expect(paraExpedicao().at(-1)).toEqual({ at: AGORA.toISOString(), actor: ATOR, text: 'Devolução registrada.' });
    expect(historicoDoPedido(o, true).at(-1)!.text).toMatch(/50,00.*Acordo com o cliente/);
    expect(toOrderView(o).events.at(-1)!.text).toMatch(/50,00/);
  });

  it('contestação perdida e valor recebido devolvido também saem sem valor', async () => {
    abrirContestacao(getState(), o.id, { valorCents: 1000, motivo: 'Não reconhece', avisadaEm: '2026-12-24', chave: 'c' }, ATOR, AGORA);
    encerrarContestacao(getState(), o.id, { id: o.disputes![0].id, resultado: 'perdeu', observacao: 'Banco decidiu' }, ATOR, AGORA);
    expect(paraExpedicao().at(-1)!.text).toBe('Devolução registrada.');

    o = getState().orders.find((x) => x.number === 1042)!;
    Object.assign(o, { disputes: undefined, refunds: undefined, fulfillment: 'a_separar', stockConsumed: false });
    o.payment.status = 'pendente';
    await applyPaymentEvent({ eventId: 'e', orderId: o.id, status: 'aprovado', amountCents: 1234 }, AGORA);
    devolverRecebido(getState(), o.id, { motivo: 'Valor errado', devolvido: true }, ATOR, AGORA);
    expect(paraExpedicao().at(-1)!.text).toBe('Valor recebido devolvido. Pedido cancelado.');
  });

  it('nenhum evento entregue à expedição traz dinheiro, nem os antigos nem os escritos à mão', () => {
    o.events.push({ at: AGORA.toISOString(), actor: ATOR, text: 'combinado abatimento de R$ 1.250,90 com o cliente.' });
    o.events.push({ at: AGORA.toISOString(), actor: ATOR, text: 'só gestão', soGestao: true });
    o.events.push({ at: AGORA.toISOString(), actor: 'pagamento', text: 'Recebemos R$ 10,00.' });
    expect(JSON.stringify(paraExpedicao())).not.toMatch(/R\$|1\.250|só gestão|Recebemos/);
    expect(paraExpedicao().at(-1)!.text).toBe('combinado abatimento de (valor visto só pela gestão) com o cliente.');
  });

  it('protocolo sem o valor a devolver e com as respostas sem valores', () => {
    const t: Exchange = {
      id: 'x', orderId: o.id, userId: 'u', protocolo: 'DEV-1', sku: 'S', qty: 1, motivo: 'Quero meus R$189,00', status: 'aprovada', kind: 'devolucao', refundCents: 18900,
      createdAt: AGORA.toISOString(), updatedAt: AGORA.toISOString(), updates: [{ at: AGORA.toISOString(), by: ATOR, status: 'aprovada', text: 'Vamos devolver R$ 189,00.' }],
    };
    const lido = protocoloPorPapel(t, false);
    expect('refundCents' in lido).toBe(false);
    expect(JSON.stringify(lido)).not.toMatch(/189|R\$/);
    expect(protocoloPorPapel(t, true)).toBe(t);
  });

  it('sem valor no texto, nada muda', () => {
    expect(semValores('Volume 2 enviado em 24/12.')).toBe('Volume 2 enviado em 24/12.');
  });
});
