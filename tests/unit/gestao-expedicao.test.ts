import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { Order, StoreState } from '@/lib/data/types';
import {
  cancelarPedido,
  etapaPendenteExpedicao,
  estaNaFilaExpedicao,
  filaExpedicao,
  filtrarPedidos,
  iniciarSeparacao,
  liberarExpedicao,
  marcarEnviado,
  registrarFoto,
  reabrirSeparacao,
  salvarConferencia,
  salvarRastreio,
} from '@/lib/services/fulfillment';
import { registrarReembolso } from '@/lib/services/reembolso';
import { contagensParaResolver } from '@/lib/services/admin-catalog';

// O seed compartilha arrays de módulo (produtos, looks, vitrine). Cada teste parte de uma cópia.
const estadoLimpo = (): StoreState => structuredClone(createSeedState());

const ATOR = 'Gestão demonstração';
const AGORA = new Date('2026-12-23T12:00:00.000Z');
const SKU = 'CAM-LIN-MAR-M';
/** Foto comprimida válida (cabeçalho JPEG). Com a gravação de fotos ligada, a ação exige a imagem. */
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

/** Pedido 1042 do seed: pago, de Ana, com uma camisa M. Colocado em "a separar", sem registro e com transportadora. */
function pedidoPago(state: StoreState, patch: Partial<Order> = {}): Order {
  const o = state.orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'a_separar', carrier: 'Transportadora de teste', packing: { checkedSkus: [], photos: [], released: false } }, patch);
  return o;
}

describe('fila de expedição', () => {
  it('inclui só pedidos pagos, sem conciliação e ainda não enviados', () => {
    const state = estadoLimpo();
    const pago = pedidoPago(state);
    const pendente = state.orders.find((x) => x.number === 1040)!;
    expect(estaNaFilaExpedicao(pago)).toBe(true);
    expect(estaNaFilaExpedicao(pendente)).toBe(false);
    expect(estaNaFilaExpedicao({ ...pago, reconciliationNeeded: true })).toBe(false);
    expect(estaNaFilaExpedicao({ ...pago, fulfillment: 'enviado' })).toBe(false);
  });

  it('o indicador "para enviar" usa a mesma fila da tela de expedição', () => {
    const state = estadoLimpo();
    pedidoPago(state);
    state.orders.find((x) => x.number === 1041)!.fulfillment = 'a_separar';
    state.orders.find((x) => x.number === 1041)!.reconciliationNeeded = true;
    expect(contagensParaResolver(state).paraEnviar).toBe(filaExpedicao(state.orders).length);
    expect(contagensParaResolver(state).conciliacao).toBe(1);
  });

  it('busca por número, cliente e SKU com paginação', () => {
    const state = estadoLimpo();
    expect(filtrarPedidos(state.orders, { q: '#1042' }).itens.map((o) => o.number)).toEqual([1042]);
    expect(filtrarPedidos(state.orders, { q: 'ana lima' }).total).toBeGreaterThan(0);
    expect(filtrarPedidos(state.orders, { q: 'CAM-LIN-MAR-M' }).itens.some((o) => o.number === 1042)).toBe(true);
    const pag = filtrarPedidos(state.orders, { porPagina: 2, pagina: 99 });
    expect(pag.pagina).toBe(pag.paginas);
  });
});

describe('separação e cancelamento', () => {
  it('não separa pedido sem pagamento aprovado', () => {
    const state = estadoLimpo();
    const r = iniciarSeparacao(state, 'ord-1040', ATOR, AGORA);
    expect(r.ok).toBe(false);
  });

  it('inicia separação e grava operador e horário no pedido e no audit', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state);
    const r = iniciarSeparacao(state, o.id, ATOR, AGORA);
    expect(r.ok).toBe(true);
    expect(o.fulfillment).toBe('em_separacao');
    expect(o.events.at(-1)).toMatchObject({ actor: ATOR, at: AGORA.toISOString() });
    expect(state.audit.at(-1)?.area).toBe('pedidos');
  });

  it('pedido pago não se cancela: exige estorno', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state);
    const r = cancelarPedido(state, o.id, 'Cliente desistiu', ATOR, AGORA);
    expect(r.ok).toBe(false);
    expect(o.fulfillment).toBe('a_separar');
  });

  it('cancela pedido não pago, libera reserva e encerra a cobrança', () => {
    const state = estadoLimpo();
    const o = state.orders.find((x) => x.number === 1040)!;
    const sku = o.items[0].sku;
    const variante = () => state.products.flatMap((p) => p.variants).find((v) => v.sku === sku)!;
    variante().reserved = 1;
    o.reservationExpiresAt = '2026-12-23T12:30:00.000Z';
    const r = cancelarPedido(state, o.id, 'Pagamento não concluído', ATOR, AGORA);
    expect(r.ok).toBe(true);
    expect(o.fulfillment).toBe('cancelado');
    expect(o.payment.status).toBe('expirado');
    expect(variante().reserved).toBe(0);
    expect(o.reservationExpiresAt).toBeUndefined();
  });
});

describe('registro de expedição em 6 passos (guia, página 18)', () => {
  it('bloqueia a conferência antes de iniciar a separação', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state);
    const r = salvarConferencia(state, o.id, [SKU], ATOR, AGORA);
    expect(r.ok).toBe(false);
  });

  it('rejeita SKU que não pertence ao pedido', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state);
    iniciarSeparacao(state, o.id, ATOR, AGORA);
    const r = salvarConferencia(state, o.id, ['OUTRO-SKU'], ATOR, AGORA);
    expect(r.ok).toBe(false);
    expect(o.packing.checkedSkus).toEqual([]);
  });

  it('não deixa a foto da caixa aberta antes da conferência e das fotos de produto', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state);
    iniciarSeparacao(state, o.id, ATOR, AGORA);
    const r = registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', dataUrl: FOTO }, ATOR, AGORA);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.etapa).toBe('conferencia');
  });

  it('interrompe após a foto da caixa aberta e retoma do ponto salvo', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state);
    iniciarSeparacao(state, o.id, ATOR, AGORA);
    expect(salvarConferencia(state, o.id, [SKU], ATOR, AGORA).ok).toBe(true);
    expect(registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU, dataUrl: FOTO }, ATOR, AGORA).ok).toBe(true);
    expect(registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', dataUrl: FOTO }, ATOR, AGORA).ok).toBe(true);
    // Simula a queda de conexão: o estado salvo é o único ponto de retomada.
    const retomado = JSON.parse(JSON.stringify(o)) as Order;
    expect(retomado.packing.checkedSkus).toEqual([SKU]);
    expect(retomado.packing.photos.map((p) => p.label).sort()).toEqual(['geral', `Produto ${SKU}`].sort());
    expect(etapaPendenteExpedicao(retomado)?.etapa).toBe('caixa_fechada');
    expect(retomado.packing.lastSavedAt).toBe(AGORA.toISOString());
  });

  it('tentar finalizar sem o lacre é bloqueado no servidor', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state);
    iniciarSeparacao(state, o.id, ATOR, AGORA);
    salvarConferencia(state, o.id, [SKU], ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU, dataUrl: FOTO }, ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', dataUrl: FOTO }, ATOR, AGORA);
    const r = liberarExpedicao(state, o.id, ATOR, AGORA);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erro).toMatch(/caixa fechada/i);
      expect(r.etapa).toBe('caixa_fechada');
    }
    expect(o.packing.released).toBe(false);
    expect(o.fulfillment).toBe('em_separacao');
  });

  it('exige a proteção quando o pedido precisa dela', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state, { needsProtection: true });
    iniciarSeparacao(state, o.id, ATOR, AGORA);
    salvarConferencia(state, o.id, [SKU], ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU, dataUrl: FOTO }, ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', dataUrl: FOTO }, ATOR, AGORA);
    // Sem a proteção, nem o lacre nem a liberação passam.
    expect(registrarFoto(state, o.id, { step: 'caixa_fechada', dataUrl: FOTO }, ATOR, AGORA).ok).toBe(false);
    expect(liberarExpedicao(state, o.id, ATOR, AGORA).ok).toBe(false);
    expect(registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'protecao', dataUrl: FOTO }, ATOR, AGORA).ok).toBe(true);
    expect(registrarFoto(state, o.id, { step: 'caixa_fechada', dataUrl: FOTO }, ATOR, AGORA).ok).toBe(true);
    expect(salvarRastreio(state, o.id, 'AA123456789BR', ATOR, AGORA).ok).toBe(true);
    expect(liberarExpedicao(state, o.id, ATOR, AGORA).ok).toBe(true);
  });

  it('libera com registro completo, move para embalado e bloqueia alterações depois', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state);
    iniciarSeparacao(state, o.id, ATOR, AGORA);
    salvarConferencia(state, o.id, [SKU], ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU, dataUrl: FOTO }, ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', dataUrl: FOTO }, ATOR, AGORA);
    expect(registrarFoto(state, o.id, { step: 'caixa_fechada', dataUrl: FOTO }, ATOR, AGORA).ok).toBe(true);
    expect(salvarRastreio(state, o.id, 'AA123456789BR', ATOR, AGORA).ok).toBe(true);
    expect(liberarExpedicao(state, o.id, ATOR, AGORA).ok).toBe(true);
    expect(o.packing.released).toBe(true);
    expect(o.fulfillment).toBe('embalado');
    expect(salvarConferencia(state, o.id, [], ATOR, AGORA).ok).toBe(false);
    expect(filaExpedicao(state.orders).some((x) => x.id === o.id)).toBe(true);
  });

  it('marcar como enviado exige postagem confirmada e código de rastreio', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state);
    iniciarSeparacao(state, o.id, ATOR, AGORA);
    salvarConferencia(state, o.id, [SKU], ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU, dataUrl: FOTO }, ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', dataUrl: FOTO }, ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'caixa_fechada', dataUrl: FOTO }, ATOR, AGORA);
    salvarRastreio(state, o.id, 'AA123456789BR', ATOR, AGORA);
    liberarExpedicao(state, o.id, ATOR, AGORA);
    expect(marcarEnviado(state, o.id, { trackingCode: 'AA123456789BR', postado: false }, ATOR, AGORA).ok).toBe(false);
    expect(marcarEnviado(state, o.id, { trackingCode: '', postado: true }, ATOR, AGORA).ok).toBe(false);
    expect(o.fulfillment).toBe('embalado');
    expect(marcarEnviado(state, o.id, { trackingCode: 'aa 123456789 br', postado: true }, ATOR, AGORA).ok).toBe(true);
    expect(o.fulfillment).toBe('enviado');
    expect(o.trackingCode).toBe('AA123456789BR');
  });

  it('reabrir separação de pedido embalado libera a edição de novo', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state);
    iniciarSeparacao(state, o.id, ATOR, AGORA);
    salvarConferencia(state, o.id, [SKU], ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU, dataUrl: FOTO }, ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', dataUrl: FOTO }, ATOR, AGORA);
    registrarFoto(state, o.id, { step: 'caixa_fechada', dataUrl: FOTO }, ATOR, AGORA);
    salvarRastreio(state, o.id, 'AA123456789BR', ATOR, AGORA);
    liberarExpedicao(state, o.id, ATOR, AGORA);
    expect(reabrirSeparacao(state, o.id, 'Faltou conferir a etiqueta', ATOR, AGORA).ok).toBe(true);
    expect(o.packing.released).toBe(false);
    expect(o.fulfillment).toBe('em_separacao');
    expect(salvarRastreio(state, o.id, 'AA123456789BR', ATOR, AGORA).ok).toBe(true);
  });

  it('pedido em conciliação não entra na expedição', () => {
    const state = estadoLimpo();
    const o = pedidoPago(state, { reconciliationNeeded: true });
    expect(iniciarSeparacao(state, o.id, ATOR, AGORA).ok).toBe(false);
  });
});

describe('estorno pelo fluxo de pagamento', () => {
  it('só estorna pagamento aprovado e exige motivo', () => {
    const state = estadoLimpo();
    const estornar = (id: string, motivo: string) => registrarReembolso(state, id, { valorCents: 100, motivo, chave: `${id}-${motivo}` }, ATOR, AGORA);
    expect(estornar('ord-1040', 'Cliente pediu').ok).toBe(false);
    expect(estornar('ord-1042', 'x').ok).toBe(false);
    expect(estornar('ord-1042', 'Produto com defeito').ok).toBe(true);
  });
});
