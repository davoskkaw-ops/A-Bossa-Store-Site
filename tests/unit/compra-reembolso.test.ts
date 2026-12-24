import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listarClientes } from '@/components/admin/clientes';
import { toOrderView } from '@/components/store/data';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { restanteADevolver, totalDevolvido } from '@/lib/domain/reembolso';
import { resolverConciliacao } from '@/lib/services/fulfillment';
import { applyPaymentEvent } from '@/lib/services/payments';
import { registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const ATOR = 'Gestão demonstração';
const MOTIVO = 'Etiqueta manchada';
const SKU = 'CAM-LIN-MAR-M';

let o: Order;
const estoque = () => getState().products.flatMap((p) => p.variants).find((v) => v.sku === SKU)!.stock;
const devolver = (valorCents: number, chave: string, motivo = MOTIVO) =>
  registrarReembolso(getState(), o.id, { valorCents, motivo, chave }, ATOR, AGORA);

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  o = s.orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'a_separar', stockConsumed: true, reconciliationNeeded: false, refunds: undefined, packages: undefined });
  o.payment.status = 'aprovado';
});

describe('T06: devolução de parte do valor', () => {
  it('guarda valor, motivo, quem fez e quando; o pedido segue pago e na expedição', () => {
    const antes = estoque();
    expect(devolver(5000, 'dev-1').ok).toBe(true);
    expect(o.refunds).toEqual([{ id: 'dev-1', amountCents: 5000, reason: MOTIVO, actor: ATOR, at: AGORA.toISOString() }]);
    expect(o.payment.status).toBe('aprovado');
    expect(o.fulfillment).toBe('a_separar');
    expect(estoque()).toBe(antes);
    expect(totalDevolvido(o)).toBe(5000);
    expect(restanteADevolver(o)).toBe(o.totalCents - 5000);
    const evento = o.events.at(-1)!;
    expect(evento).toMatchObject({ actor: ATOR, at: AGORA.toISOString() });
    expect(evento.text).toMatch(/50,00/);
    expect(evento.text).toContain(MOTIVO);
    expect(getState().audit.at(-1)).toMatchObject({ actor: ATOR, area: 'pedidos' });
  });

  it('nunca passa do que resta, nem aceita valor zerado, negativo, quebrado ou sem motivo', () => {
    expect(devolver(5000, 'dev-1').ok).toBe(true);
    for (const v of [o.totalCents, o.totalCents - 4999, 0, -100, 10.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(devolver(v, `ruim-${v}`).ok).toBe(false);
    }
    expect(devolver(100, 'sem-motivo', ' x ').ok).toBe(false);
    expect(devolver(100, '').ok).toBe(false);
    expect(totalDevolvido(o)).toBe(5000);
  });

  it('o mesmo envio repetido devolve uma vez só', () => {
    expect(devolver(5000, 'dev-1').ok).toBe(true);
    expect(devolver(5000, 'dev-1').ok).toBe(true);
    expect(o.refunds).toHaveLength(1);
    expect(totalDevolvido(o)).toBe(5000);
  });

  it('só devolve pagamento aprovado', () => {
    o.payment.status = 'pendente';
    expect(devolver(100, 'dev-1').ok).toBe(false);
    o.payment.status = 'recusado';
    expect(devolver(100, 'dev-1').ok).toBe(false);
  });

  it('ao completar o total, o pagamento fica estornado, a peça volta ao estoque uma vez e o pedido encerra', () => {
    const antes = estoque();
    devolver(5000, 'dev-1');
    expect(devolver(o.totalCents - 5000, 'dev-2').ok).toBe(true);
    expect(o.payment.status).toBe('estornado');
    expect(o.fulfillment).toBe('cancelado');
    expect(estoque()).toBe(antes + 1);
    expect(totalDevolvido(o)).toBe(o.totalCents);
    expect(devolver(1, 'dev-3').ok).toBe(false);
  });

  it('pedido em conciliação devolvido por inteiro sai da conciliação e repõe o estoque uma vez só', () => {
    const antes = estoque();
    o.reconciliationNeeded = true;
    devolver(o.totalCents, 'dev-1');
    expect(o.reconciliationNeeded).toBe(false);
    expect(resolverConciliacao(getState(), o.id, 'estornar', MOTIVO, ATOR, AGORA).ok).toBe(false);
    expect(estoque()).toBe(antes + 1);
    expect(totalDevolvido(o)).toBe(o.totalCents);
  });
});

describe('T06: estorno que vem do provedor ou da conciliação completa o que faltava', () => {
  it('aviso do provedor depois de uma devolução parcial registra só o restante', async () => {
    devolver(5000, 'dev-1');
    await applyPaymentEvent({ eventId: 'ev-1', orderId: o.id, status: 'estornado' }, AGORA);
    expect(o.refunds!.map((r) => r.amountCents)).toEqual([5000, o.totalCents - 5000]);
    expect(totalDevolvido(o)).toBe(o.totalCents);
  });

  it('conciliação encerrada com estorno também registra o valor, com quem decidiu', () => {
    o.reconciliationNeeded = true;
    resolverConciliacao(getState(), o.id, 'estornar', MOTIVO, ATOR, AGORA);
    expect(o.refunds).toHaveLength(1);
    expect(o.refunds![0]).toMatchObject({ amountCents: o.totalCents, actor: ATOR, reason: MOTIVO });
  });

  it('pedido antigo já estornado, sem registro de valor, conta como devolvido por inteiro', () => {
    o.payment.status = 'estornado';
    expect(totalDevolvido(o)).toBe(o.totalCents);
    expect(restanteADevolver(o)).toBe(0);
  });
});

describe('T06: quem vê a devolução', () => {
  it('o cliente vê o total devolvido e o marco no histórico, sem a anotação da equipe', () => {
    devolver(5000, 'dev-1', 'Cliente reclamou duas vezes');
    const v = toOrderView(o, getState().products);
    expect(v.devolvidoCents).toBe(5000);
    const texto = v.events.at(-1)!.text;
    expect(texto).toMatch(/^Devolução de R\$\s50,00 registrada\.$/);
    expect(JSON.stringify(v)).not.toContain('reclamou');
  });

  it('o total pago do cliente na gestão desconta o que voltou', () => {
    const pago = () => listarClientes(getState()).find((c) => c.id === o.customerId)!.pagoCents;
    const antes = pago();
    devolver(5000, 'dev-1');
    expect(pago()).toBe(antes - 5000);
  });
});
