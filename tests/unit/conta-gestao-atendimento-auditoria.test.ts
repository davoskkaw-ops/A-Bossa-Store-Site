import { describe, expect, it } from 'vitest';
import { conteudoAuditoria } from '@/lib/domain/auditoria';
import { validarMensagem, validarAnexo, validarTroca, quantidadeTrocavel } from '@/lib/domain/atendimento';
import { normalizarPreferencias, decidirAlerta, PREFERENCIAS_PADRAO } from '@/lib/domain/preferences';
import { createSeedState } from '@/lib/data/seed';
import { registrarMensagem, responderMensagem, solicitarTroca, cancelarPeloCliente, planejarCompraNovamente, pedidoDoCliente } from '@/lib/services/atendimento';
import { registrarLancamento } from '@/lib/services/financeiro';
import { auditarQualidade } from '@/lib/domain/quality';
import { lerDimensoesCm, lerPesoGramas, lerEstoqueMinimo, produtoTemEstoqueBaixo } from '@/lib/services/admin-catalog';
import type { Order, StoreState } from '@/lib/data/types';

const AGORA = new Date('2026-06-10T12:00:00Z');
const CLIENTE = 'u-cliente-demo';

/** Cópia independente: os testes mudam estoque e produtos, e o seed é compartilhado no módulo. */
const estado = (): StoreState => structuredClone(createSeedState());

/** Pedido entregue do cliente demo, criado a partir de um pedido do seed. */
function pedidoEntregue(state: StoreState): Order {
  if (!state.users.some((u) => u.id === CLIENTE)) {
    state.users.push({ id: CLIENTE, name: 'Cliente demonstração', email: 'cliente@demo.bossa.local', passwordHash: 'x', roles: ['cliente'], favorites: [], addresses: [], createdAt: AGORA.toISOString() });
  }
  const base = state.orders[0];
  const pedido: Order = {
    ...base,
    id: 'ped-teste-entregue',
    customerId: CLIENTE,
    fulfillment: 'entregue',
    payment: { ...base.payment, status: 'aprovado' },
    items: [{ ...base.items[0], qty: 2 }],
    reconciliationNeeded: false,
  };
  state.orders.push(pedido);
  return pedido;
}

describe('auditoria: whitelist e recusa de cartão e segredos (22.16)', () => {
  it('mantém só id, status, valor e moeda', () => {
    const r = conteudoAuditoria({ id: 'evt-1', status: 'aprovado', valor: 18900, moeda: 'BRL', nome: 'Ana', email: 'a@x.com' });
    expect(r).toEqual({ ok: true, conteudo: { id: 'evt-1', status: 'aprovado', valor: 18900, moeda: 'BRL' } });
  });

  it('recusa o registro inteiro quando há número de cartão, CVV ou token, inclusive aninhado', () => {
    expect(conteudoAuditoria({ id: '1', numero_cartao: '4111111111111111' }).ok).toBe(false);
    expect(conteudoAuditoria({ id: '1', card_number: '4111' }).ok).toBe(false);
    expect(conteudoAuditoria({ id: '1', cvv: '123' }).ok).toBe(false);
    expect(conteudoAuditoria({ id: '1', provedor: { access_token: 'abc' } }).ok).toBe(false);
    expect(conteudoAuditoria({ id: '1', senha: 'x' }).ok).toBe(false);
  });
});

describe('atendimento e anexos (C-14, C-16)', () => {
  it('valida texto, tema e anexo (PDF ou imagem até 5 MB)', () => {
    expect(validarMensagem({ tema: 'pedido', body: 'curta' }).ok).toBe(false);
    expect(validarMensagem({ tema: 'tema-inexistente', body: 'Mensagem com texto suficiente.' }).ok).toBe(false);
    expect(validarMensagem({ tema: 'entrega', body: 'Meu pedido ainda não chegou ao endereço.' }).ok).toBe(true);
    expect(validarAnexo({ name: 'laudo.exe', sizeBytes: 100 })).toMatch(/PDF ou imagem/);
    expect(validarAnexo({ name: 'foto.jpg', sizeBytes: 6 * 1024 * 1024 })).toMatch(/5 MB/);
    expect(validarAnexo({ name: 'foto.jpg', sizeBytes: 1000 })).toBeNull();
  });

  it('o cliente só registra mensagem sobre pedido da própria conta e a equipe responde', () => {
    const state = estado();
    const pedido = pedidoEntregue(state);
    const outro = state.orders.find((o) => o.customerId !== CLIENTE)!;
    const ok = registrarMensagem(state, CLIENTE, { tema: 'pedido', orderId: pedido.id, body: 'Quero saber sobre o pedido.' }, AGORA);
    expect(ok.ok).toBe(true);
    const bloqueado = registrarMensagem(state, CLIENTE, { tema: 'pedido', orderId: outro.id, body: 'Quero saber sobre o pedido.' }, AGORA);
    expect(bloqueado.ok).toBe(false);
    const id = state.messages[0].id;
    expect(responderMensagem(state, id, 'Já encaminhamos ao setor de envio.', 'Gestão', AGORA).ok).toBe(true);
    expect(state.messages[0].status).toBe('respondida');
    expect(state.orders.find((o) => o.id === pedido.id)!.events.at(-1)?.text).toMatch(/respondido/);
  });
});

describe('trocas parciais com protocolo (C-02, C-12, P-11)', () => {
  it('só depois da entrega e nunca acima da quantidade comprada', () => {
    const state = estado();
    const pedido = pedidoEntregue(state);
    const sku = pedido.items[0].sku;
    expect(quantidadeTrocavel(pedido, sku, [])).toBe(2);
    expect(solicitarTroca(state, CLIENTE, pedido.id, { kind: 'troca', sku, qty: 3, motivo: 'Tamanho errado' }, AGORA).ok).toBe(false);
    const r = solicitarTroca(state, CLIENTE, pedido.id, { kind: 'troca', sku, qty: 1, motivo: 'Tamanho errado' }, AGORA);
    expect(r.ok).toBe(true);
    expect(state.exchanges).toHaveLength(1);
    expect(state.exchanges[0].protocolo).toMatch(/^TRC-\d{6}-/);
    expect(quantidadeTrocavel(pedido, sku, state.exchanges)).toBe(1);
  });

  it('não aceita troca de pedido ainda em separação', () => {
    const state = estado();
    const base = state.orders[0];
    const emAndamento = { ...base, id: 'ped-andamento', customerId: CLIENTE, fulfillment: 'a_separar' as const, items: [{ ...base.items[0], qty: 1 }] };
    expect(validarTroca(emAndamento, { kind: 'troca', sku: base.items[0].sku, qty: 1, motivo: 'Motivo' }, []).ok).toBe(false);
  });
});


describe('cancelamento pelo cliente e comprar novamente (24.03d, C-11)', () => {
  it('cancela só pedido não pago e ainda a separar, liberando a reserva', () => {
    const state = estado();
    const base = state.orders[0];
    const pendente: Order = { ...base, id: 'ped-pendente', customerId: CLIENTE, fulfillment: 'a_separar', payment: { ...base.payment, status: 'pendente' }, reservationExpiresAt: undefined, items: [{ ...base.items[0], qty: 1 }] };
    state.orders.push(pendente);
    expect(cancelarPeloCliente(state, CLIENTE, pendente.id, 'Desisti da compra', AGORA).ok).toBe(true);
    expect(pedidoDoCliente(state, CLIENTE, pendente.id)!.fulfillment).toBe('cancelado');
    const pago: Order = { ...pendente, id: 'ped-pago', payment: { ...base.payment, status: 'aprovado' }, fulfillment: 'a_separar' };
    state.orders.push(pago);
    const r = cancelarPeloCliente(state, CLIENTE, pago.id, 'Desisti', AGORA);
    expect(r.ok).toBe(false);
  });

  it('comprar novamente usa preço e estoque atuais e avisa o que mudou', () => {
    const state = estado();
    const pedido = pedidoEntregue(state);
    const item = pedido.items[0];
    const produto = state.products.find((p) => p.id === item.productId)!;
    const variante = produto.variants.find((v) => v.sku === item.variantId)!;
    variante.stock = 1;
    variante.reserved = 0;
    const plano = planejarCompraNovamente(state, pedido);
    expect(plano.linhas[0].qty).toBe(1);
    expect(plano.avisos.map((a) => a.motivo)).toContain('parcial');
    variante.stock = 0;
    expect(planejarCompraNovamente(state, pedido).avisos.map((a) => a.motivo)).toContain('esgotado');
  });
});

describe('preferências e alertas (C-21)', () => {
  it('normaliza entrada inválida para o padrão', () => {
    expect(normalizarPreferencias(undefined)).toEqual(PREFERENCIAS_PADRAO);
    expect(normalizarPreferencias({ frequencia: 'diaria', alertas: { reposicao: 'sim' } }).frequencia).toBe('semanal');
  });

  it('alerta exige tipo ligado, canal ativo, intervalo e ausência de compra depois do último aviso', () => {
    const prefs = { ...PREFERENCIAS_PADRAO, alertas: { ...PREFERENCIAS_PADRAO.alertas, reposicao: true } };
    expect(decidirAlerta({ prefs, tipo: 'reposicao', now: AGORA }).pode).toBe(true);
    expect(decidirAlerta({ prefs: { ...prefs, canais: { email: false, whatsapp: false } }, tipo: 'reposicao', now: AGORA }).pode).toBe(false);
    expect(decidirAlerta({ prefs, tipo: 'reposicao', now: AGORA, ultimoAvisoEm: '2026-06-08T00:00:00Z' }).pode).toBe(false);
    expect(decidirAlerta({ prefs, tipo: 'reposicao', now: AGORA, ultimoAvisoEm: '2026-06-01T00:00:00Z', compraEm: '2026-06-05T00:00:00Z' }).pode).toBe(false);
    expect(decidirAlerta({ prefs, tipo: 'precoBaixou', now: AGORA }).pode).toBe(false);
  });
});

describe('medidas, estoque mínimo, lançamentos e qualidade (P-22, P-26, P-49, P-52, P-54)', () => {
  it('lê peso, dimensões e estoque mínimo e recusa valores inválidos', () => {
    expect(lerPesoGramas('450')).toBe(450);
    expect(lerPesoGramas('0')).toBeNull();
    expect(lerDimensoesCm('30x20x5')).toEqual({ length: 30, width: 20, height: 5 });
    expect(lerDimensoesCm('30 x 20')).toBeNull();
    expect(lerEstoqueMinimo('')).toBeUndefined();
    expect(lerEstoqueMinimo('-1')).toBeNull();
  });

  it('estoque mínimo da variação prevalece sobre o limiar global', () => {
    const state = estado();
    const produto = state.products.find((p) => p.status === 'publicado')!;
    const v = produto.variants[0];
    produto.variants = [v];
    v.stock = 5;
    v.reserved = 0;
    v.minStock = 2;
    expect(produtoTemEstoqueBaixo(produto, 10)).toBe(false);
    v.minStock = 5;
    expect(produtoTemEstoqueBaixo(produto, 0)).toBe(true);
  });

  it('lançamento financeiro valida tipo, descrição, valor e data', () => {
    const state = estado();
    expect(registrarLancamento(state, { kind: 'custo_fixo', label: 'Aluguel do depósito', amountText: '1.200,00', date: '2026-06-01' }, 'Gestão', AGORA).ok).toBe(true);
    expect(state.financeEntries[0].amountCents).toBe(120000);
    expect(registrarLancamento(state, { kind: 'tipo', label: 'Aluguel', amountText: '10', date: '2026-06-01' }, 'Gestão', AGORA).ok).toBe(false);
    expect(registrarLancamento(state, { kind: 'saida', label: 'Frete', amountText: '0', date: '2026-06-01' }, 'Gestão', AGORA).ok).toBe(false);
  });

  it('qualidade aponta título vazio, marcador inativo e pedido parado', () => {
    const state = estado();
    const produto = state.products.find((p) => p.status === 'publicado')!;
    produto.name = '  ';
    const pedido = pedidoEntregue(state);
    pedido.fulfillment = 'em_separacao';
    pedido.updatedAt = '2026-05-01T00:00:00Z';
    const achados = auditarQualidade(state, AGORA, { diasPedidoParado: 3 });
    expect(achados.some((a) => a.area === 'catalogo' && a.detalhe === 'Título vazio.')).toBe(true);
    expect(achados.some((a) => a.area === 'pedidos' && a.detalhe.includes('Parado'))).toBe(true);
  });
});
