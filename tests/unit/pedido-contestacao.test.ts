import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toOrderView } from '@/components/store/data';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { contestacaoAberta, expedicaoRetida } from '@/lib/domain/contestacao';
import { conciliarPedidos, resumoConciliacao } from '@/lib/domain/finance';
import { recusaDaAcao } from '@/lib/domain/orders';
import { restanteADevolver, totalDevolvido } from '@/lib/domain/reembolso';
import { abrirContestacao, encerrarContestacao, liberarApesarDaContestacao, type ContestacaoInput } from '@/lib/services/contestacao';
import { filaExpedicao, filtrarPedidos, iniciarSeparacao, marcarEntregue } from '@/lib/services/fulfillment';
import { registrarReembolso } from '@/lib/services/reembolso';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const ATOR = 'Gestão demonstração';
const MOTIVO = 'Comprador não reconhece a compra';
const SKU = 'CAM-LIN-MAR-M';

let o: Order;
const estoque = () => getState().products.flatMap((p) => p.variants).find((v) => v.sku === SKU)!.stock;
const abrir = (patch: Partial<ContestacaoInput> = {}) =>
  abrirContestacao(getState(), o.id, { valorCents: 5000, motivo: MOTIVO, avisadaEm: '2026-12-24', chave: 'ct-1', ...patch }, ATOR, AGORA);
const encerrar = (resultado: string, observacao = 'Resposta do provedor recebida', id = 'ct-1') =>
  encerrarContestacao(getState(), o.id, { id, resultado, observacao }, ATOR, AGORA);

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  o = s.orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'a_separar', stockConsumed: true, reconciliationNeeded: false, refunds: undefined, packages: undefined, disputes: undefined, pickup: undefined });
  o.payment.status = 'aprovado';
});

describe('P2: abrir contestação', () => {
  it('guarda valor, motivo, data do aviso, quem abriu e quando, no pedido e na auditoria', () => {
    expect(abrir().ok).toBe(true);
    expect(o.disputes).toEqual([
      { id: 'ct-1', amountCents: 5000, reason: MOTIVO, notifiedOn: '2026-12-24', openedBy: ATOR, openedAt: AGORA.toISOString() },
    ]);
    const evento = o.events.at(-1)!;
    expect(evento).toMatchObject({ actor: ATOR, at: AGORA.toISOString(), soGestao: true });
    expect(evento.text).toMatch(/R\$\s50,00/);
    expect(evento.text).toContain(MOTIVO);
    expect(getState().audit.at(-1)).toMatchObject({ actor: ATOR, area: 'pedidos' });
    expect(o.payment.status).toBe('aprovado');
    expect(totalDevolvido(o)).toBe(0);
  });

  it('só em pedido com pagamento aprovado', () => {
    for (const status of ['pendente', 'recusado', 'expirado', 'estornado'] as const) {
      o.payment.status = status;
      expect(abrir().ok).toBe(false);
    }
    expect(o.disputes).toBeUndefined();
  });

  it('valor de até o que resta (pago menos devolvido), motivo e data obrigatórios', () => {
    registrarReembolso(getState(), o.id, { valorCents: 1000, motivo: 'Etiqueta', chave: 'dev-1' }, ATOR, AGORA);
    const restante = restanteADevolver(o);
    for (const v of [0, -1, 10.5, Number.NaN, restante + 1]) expect(abrir({ valorCents: v })).toMatchObject({ ok: false, erros: { valor: expect.any(String) } });
    expect(abrir({ motivo: ' ' })).toMatchObject({ ok: false, erros: { motivo: expect.any(String) } });
    // Data futura, inexistente ou anterior ao pedido.
    for (const d of ['', '24/12/2026', '2026-12-25', '2026-02-31', '2020-01-01']) {
      expect(abrir({ avisadaEm: d }), d).toMatchObject({ ok: false, erros: { avisadaEm: expect.any(String) } });
    }
    expect(abrir({ valorCents: restante }).ok).toBe(true);
  });

  it('uma aberta por vez; o mesmo envio repetido não cria outra', () => {
    expect(abrir().ok).toBe(true);
    expect(abrir().ok).toBe(true);
    expect(abrir({ chave: 'ct-2' }).ok).toBe(false);
    expect(o.disputes).toHaveLength(1);
    expect(encerrar('ganhou').ok).toBe(true);
    expect(abrir({ chave: 'ct-2' }).ok).toBe(true);
    expect(o.disputes).toHaveLength(2);
  });
});

describe('P2: enquanto está aberta', () => {
  it('aparece no filtro próprio e na conciliação, com o valor', () => {
    expect(filtrarPedidos(getState().orders, { pagamento: 'contestacao' }).total).toBe(0);
    abrir();
    expect(filtrarPedidos(getState().orders, { pagamento: 'contestacao' }).itens.map((x) => x.id)).toEqual([o.id]);
    const linha = conciliarPedidos(getState().orders).find((d) => d.tipo === 'contestacao_aberta')!;
    expect(linha).toMatchObject({ orderId: o.id });
    expect(linha.texto).toMatch(/50,00/);
    encerrar('ganhou');
    expect(conciliarPedidos(getState().orders).some((d) => d.tipo === 'contestacao_aberta')).toBe(false);
  });

  it('retém a expedição do que ainda não saiu, sem tirar o pedido da fila', () => {
    abrir();
    for (const fulfillment of ['a_separar', 'em_separacao', 'embalado'] as const) {
      o.fulfillment = fulfillment;
      expect(expedicaoRetida(o)).toBe(true);
      for (const acao of ['iniciar', 'dividir', 'registrar', 'rastreio', 'liberar', 'enviar', 'reabrir'] as const) {
        expect(recusaDaAcao(o, acao), `${acao} em ${fulfillment}`).toBeTruthy();
      }
    }
    o.fulfillment = 'a_separar';
    const r = iniciarSeparacao(getState(), o.id, ATOR, AGORA);
    expect(!r.ok && r.erro).toMatch(/contestação/);
    // Quem é da expedição fica sabendo da retenção, e não do valor nem do motivo.
    expect(!r.ok && r.erro).not.toMatch(/50,00|reconhece/);
    expect(filaExpedicao(getState().orders).map((x) => x.id)).toContain(o.id);
  });

  it('pedido já enviado segue até a entrega; na retirada, a peça ainda na loja também fica retida', () => {
    o.fulfillment = 'enviado';
    abrir();
    expect(expedicaoRetida(o)).toBe(false);
    expect(marcarEntregue(getState(), o.id, ATOR, AGORA).ok).toBe(true);
    Object.assign(o, { fulfillment: 'enviado', pickup: { instructions: 'Combine o horário.' } });
    expect(expedicaoRetida(o)).toBe(true);
    expect(marcarEntregue(getState(), o.id, ATOR, AGORA).ok).toBe(false);
  });

  it('"liberar mesmo assim" pede motivo, fica registrado e solta a expedição; a contestação continua aberta', () => {
    expect(liberarApesarDaContestacao(getState(), o.id, 'Cliente confirmou', ATOR, AGORA).ok).toBe(false);
    abrir();
    expect(liberarApesarDaContestacao(getState(), o.id, ' ', ATOR, AGORA).ok).toBe(false);
    expect(liberarApesarDaContestacao(getState(), o.id, 'Cliente confirmou a compra por telefone', ATOR, AGORA).ok).toBe(true);
    expect(o.disputes![0].release).toEqual({ by: ATOR, at: AGORA.toISOString(), reason: 'Cliente confirmou a compra por telefone' });
    expect(contestacaoAberta(o)).toBeTruthy();
    expect(iniciarSeparacao(getState(), o.id, ATOR, AGORA).ok).toBe(true);
    expect(liberarApesarDaContestacao(getState(), o.id, 'De novo', ATOR, AGORA).ok).toBe(false);
  });

  it('o valor contestado não pode ser devolvido por fora antes do resultado', () => {
    abrir({ valorCents: o.totalCents - 3000 });
    const devolver = (valorCents: number, chave: string) => registrarReembolso(getState(), o.id, { valorCents, motivo: 'Etiqueta', chave }, ATOR, AGORA);
    expect(devolver(3001, 'a').ok).toBe(false);
    expect(devolver(3000, 'b').ok).toBe(true);
    expect(devolver(1, 'c').ok).toBe(false);
    expect(o.payment.status).toBe('aprovado');
  });

  it('o cliente não vê a contestação, nem aberta nem ganha', () => {
    const antes = JSON.stringify(toOrderView(o));
    abrir();
    liberarApesarDaContestacao(getState(), o.id, 'Cliente confirmou a compra', ATOR, AGORA);
    encerrar('ganhou');
    expect(JSON.stringify(toOrderView(o))).toBe(antes);
  });
});

describe('P2: encerrar', () => {
  it('ganhou: nada muda no dinheiro, e a expedição volta', () => {
    abrir();
    expect(encerrar('ganhou').ok).toBe(true);
    expect(o.disputes![0].closed).toEqual({ by: ATOR, at: AGORA.toISOString(), result: 'ganhou', note: 'Resposta do provedor recebida' });
    expect(o.refunds).toBeUndefined();
    expect(totalDevolvido(o)).toBe(0);
    expect(recusaDaAcao(o, 'iniciar')).toBeNull();
  });

  it('perdeu em parte: o valor entra no devolvido uma vez só, e o cliente vê a devolução sem a contestação', () => {
    abrir();
    expect(encerrar('perdeu').ok).toBe(true);
    expect(encerrar('perdeu').ok).toBe(false);
    expect(o.refunds).toHaveLength(1);
    expect(totalDevolvido(o)).toBe(5000);
    expect(o.payment.status).toBe('aprovado');
    expect(resumoConciliacao([o])).toEqual({ recebidoCents: o.totalCents, devolvidoCents: 5000, emContestacaoCents: 0, liquidoCents: o.totalCents - 5000 });
    const visto = toOrderView(o);
    expect(visto.devolvidoCents).toBe(5000);
    expect(JSON.stringify(visto)).not.toMatch(/contesta|reconhece|provedor recebida/i);
    expect(visto.events.at(-1)!.text).toMatch(/^Devolução de R\$\s50,00 registrada\.$/);
  });

  it('perdeu o total: pagamento estornado, estoque de volta e pedido encerrado, como em qualquer estorno', () => {
    const antes = estoque();
    abrir({ valorCents: o.totalCents });
    expect(encerrar('perdeu').ok).toBe(true);
    expect(o.payment.status).toBe('estornado');
    expect(o.fulfillment).toBe('cancelado');
    expect(estoque()).toBe(antes + 1);
    expect(totalDevolvido(o)).toBe(o.totalCents);
    expect(getState().orderEmails!.filter((m) => m.orderId === o.id && m.kind === 'devolucao')).toHaveLength(1);
  });

  it('exige resultado conhecido, observação e uma contestação aberta', () => {
    expect(encerrar('ganhou').ok).toBe(false);
    abrir();
    expect(encerrar('talvez').ok).toBe(false);
    expect(encerrar('ganhou', ' ').ok).toBe(false);
    expect(encerrar('ganhou', 'Tudo certo', 'outra').ok).toBe(false);
    expect(contestacaoAberta(o)).toBeTruthy();
  });

  it('estorno avisado pelo provedor durante a contestação não é contado de novo quando a loja perde', () => {
    abrir();
    o.refunds = [{ id: 'ev', amountCents: o.totalCents, reason: 'Estorno avisado', actor: 'pagamento', at: AGORA.toISOString() }];
    o.payment.status = 'estornado';
    expect(encerrar('perdeu').ok).toBe(true);
    expect(o.refunds).toHaveLength(1);
  });
});
