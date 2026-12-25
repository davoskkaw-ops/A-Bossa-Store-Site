import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order, StoreState } from '@/lib/data/types';
import { canMarkShipped, evaluatePacking } from '@/lib/domain/packing';
import { relatorioDaExpedicao } from '@/lib/domain/relatorio-expedicao';
import { exigeRastreio, saiuParaEntrega } from '@/lib/domain/shipping';
import {
  definirVolumes,
  iniciarSeparacao,
  liberarExpedicao,
  marcarEnviado,
  registrarFoto,
  salvarConferencia,
  salvarRastreio,
} from '@/lib/services/fulfillment';
import { toOrderView } from '@/components/store/data';

vi.mock('server-only', () => ({}));

const ATOR = 'Expedição demonstração';
const AGORA = new Date('2026-12-24T12:00:00.000Z');
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const CAMISA = 'CAM-LIN-MAR-M';
const BOLSA = 'BOL-COU-CAF';

let s: StoreState;
beforeEach(() => {
  resetState();
  s = getState();
});

/** Pedido 1042: pago, com entrega local no Recife. */
function pedido(patch: Partial<Order> = {}): Order {
  const o = s.orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'a_separar', packing: { checkedSkus: [], photos: [], released: false }, trackingCode: undefined }, patch);
  expect(iniciarSeparacao(s, o.id, ATOR, AGORA).ok).toBe(true);
  return o;
}

function registrar(o: Order, skus = [CAMISA], volumeId?: string) {
  expect(salvarConferencia(s, o.id, skus, ATOR, AGORA, volumeId).ok).toBe(true);
  for (const sku of skus) expect(registrarFoto(s, o.id, { step: 'fotos_produtos', sku, volumeId, dataUrl: FOTO }, ATOR, AGORA).ok).toBe(true);
  expect(registrarFoto(s, o.id, { step: 'caixa_aberta', tipo: 'geral', volumeId, dataUrl: FOTO }, ATOR, AGORA).ok).toBe(true);
  expect(registrarFoto(s, o.id, { step: 'caixa_fechada', volumeId, dataUrl: FOTO }, ATOR, AGORA).ok).toBe(true);
}

const emails = () => (s.orderEmails ?? []).filter((m) => m.kind === 'envio');
const sair = (o: Order, entregador: unknown, volumeId?: string, postado = true) =>
  marcarEnviado(s, o.id, { entregador: entregador as string, postado, volumeId }, ATOR, AGORA);

describe('o método de entrega diz se há código de rastreio', () => {
  it('só a transportadora exige; entrega da loja e retirada, não', () => {
    expect(exigeRastreio({})).toBe(false);
    expect(exigeRastreio({ pickup: { instructions: 'Balcão' } })).toBe(false);
    expect(exigeRastreio({ carrier: 'Transportadora de teste' })).toBe(true);
  });

  it('com transportadora, o registro e o envio continuam pedindo o código', () => {
    const o = pedido({ carrier: 'Transportadora de teste' });
    registrar(o);
    expect(evaluatePacking(o).missing).toEqual([expect.stringContaining('Código de rastreio')]);
    expect(liberarExpedicao(s, o.id, ATOR, AGORA).ok).toBe(false);
    expect(salvarRastreio(s, o.id, 'AB123456789BR', ATOR, AGORA).ok).toBe(true);
    expect(liberarExpedicao(s, o.id, ATOR, AGORA)).toMatchObject({ ok: true, mensagem: expect.stringContaining('enviado') });
    expect(canMarkShipped({ ...o, trackingCode: undefined }).ok).toBe(false);
    expect(sair(o, 'João Silva').ok).toBe(false);
    expect(marcarEnviado(s, o.id, { trackingCode: 'AB123456789BR', postado: true }, ATOR, AGORA).ok).toBe(true);
    expect(o).toMatchObject({ fulfillment: 'enviado', trackingCode: 'AB123456789BR' });
    expect(o.courier).toBeUndefined();
    expect(emails()[0].text).toContain('Código de rastreio: AB123456789BR');
  });
});

describe('entrega local', () => {
  it('libera sem código, não aceita código, e a trava do registro incompleto continua', () => {
    const o = pedido();
    expect(salvarRastreio(s, o.id, 'ENTREGAMAO', ATOR, AGORA).ok).toBe(false);
    expect(sair(o, 'João Silva').ok).toBe(false);
    expect(liberarExpedicao(s, o.id, ATOR, AGORA).ok).toBe(false);
    registrar(o);
    expect(liberarExpedicao(s, o.id, ATOR, AGORA)).toMatchObject({ ok: true, mensagem: expect.stringContaining('saiu para entrega') });
    expect(o.trackingCode).toBeUndefined();
  });

  it('pede quem vai entregar, com 2 a 60 letras, e a confirmação da saída', () => {
    const o = pedido();
    registrar(o);
    liberarExpedicao(s, o.id, ATOR, AGORA);
    const antes = structuredClone(s);
    for (const nome of [undefined, '', '  ', 'J', '12345', 'João 3', '<b>João</b>', 'a'.repeat(61), 42]) {
      expect(sair(o, nome), String(nome)).toMatchObject({ ok: false, erros: { entregador: expect.any(String) } });
    }
    expect(sair(o, 'João Silva', undefined, false).ok).toBe(false);
    expect(s).toEqual(antes);
  });

  it('guarda quem entrega, operador e horário; o cliente lê a saída sem o nome e sem código', () => {
    const o = pedido();
    registrar(o);
    liberarExpedicao(s, o.id, ATOR, AGORA);
    expect(sair(o, '  João   da Silva ').ok).toBe(true);
    expect(o).toMatchObject({ fulfillment: 'enviado', courier: { name: 'João da Silva', by: ATOR, at: AGORA.toISOString() } });
    expect(o.trackingCode).toBeUndefined();
    expect(s.audit.some((e) => e.actor === ATOR && e.text.includes('João da Silva'))).toBe(true);
    const visto = toOrderView(o);
    expect(saiuParaEntrega(visto)).toBe(true);
    expect(visto.events.at(-1)?.text).toBe('Saiu para entrega.');
    expect(JSON.stringify(visto)).not.toContain('João');
    expect(relatorioDaExpedicao(o).volumes[0]).toMatchObject({ entregador: 'João da Silva', saida: { actor: ATOR } });
    expect(sair(o, 'João da Silva').ok).toBe(false);
    expect(emails()).toHaveLength(1);
  });

  it('pedido antigo que já tem código continua mostrando o código', () => {
    const antigo = s.orders.find((x) => x.number === 1041)!;
    expect(saiuParaEntrega(toOrderView(antigo))).toBe(false);
    expect(toOrderView(antigo).trackingCode).toBe('BR-DEMO-0001');
  });
});

describe('e-mail da saída para entrega', () => {
  const sairDaLoja = () => {
    const o = pedido();
    registrar(o);
    liberarExpedicao(s, o.id, ATOR, AGORA);
    expect(sair(o, 'João Silva').ok).toBe(true);
    return emails()[0];
  };

  it('diz que saiu para entrega e não tem linha de rastreio nem marcador sobrando', () => {
    const m = sairDaLoja();
    expect(m.subject).toBe('Pedido #1042 saiu para entrega');
    for (const corpo of [m.html, m.text]) {
      expect(corpo).toContain('Seu pedido saiu para entrega');
      expect(corpo).not.toMatch(/código de rastreio|João|[{}]codigo/i);
    }
  });

  it('o texto publicado pela loja vale, menos onde ele cita o código que não existe', () => {
    s.textos = { ...s.textos, emails: { envio: { publicado: { assunto: 'Pedido {numero_do_pedido} enviado', saudacao: 'Olá, {nome}', abertura: 'Acompanhe com {codigo_de_rastreio}.', fechamento: 'Código: {codigo_de_rastreio}' } } } } as StoreState['textos'];
    const m = sairDaLoja();
    expect(m.subject).toBe('Pedido #1042 saiu para entrega');
    expect(m.text).toContain('Olá, Ana');
    expect(m.text).toContain('As peças do pedido #1042 estão a caminho.');
    expect(m.html + m.text).not.toMatch(/codigo_de_rastreio|Código:/);
  });
});

it('dois volumes: cada um tem a própria saída e o pedido só sai quando os dois saíram', () => {
  const o = pedido();
  o.items.push({ ...o.items[0], sku: BOLSA, variantId: BOLSA, name: 'Bolsa de couro' });
  expect(definirVolumes(s, o.id, [[CAMISA], [BOLSA]], ATOR, AGORA).ok).toBe(true);
  for (const [i, sku] of [CAMISA, BOLSA].entries()) {
    registrar(o, [sku], `vol-${i + 1}`);
    expect(liberarExpedicao(s, o.id, ATOR, AGORA, `vol-${i + 1}`).ok).toBe(true);
  }
  expect(sair(o, 'João Silva', 'vol-1').ok).toBe(true);
  expect(o.fulfillment).toBe('embalado');
  expect(sair(o, 'Maria Souza', 'vol-2').ok).toBe(true);
  expect(o.fulfillment).toBe('enviado');
  expect(o.trackingCode).toBeUndefined();
  expect(o.packages!.map((p) => p.courier?.name)).toEqual(['João Silva', 'Maria Souza']);
  expect(emails().map((m) => m.subject)).toEqual(['Volume 1 de 2 do pedido #1042 saiu para entrega', 'Volume 2 de 2 do pedido #1042 saiu para entrega']);
  expect(emails().some((m) => /código de rastreio/i.test(m.html + m.text))).toBe(false);
});
