import { beforeEach, describe, expect, it } from 'vitest';
import { MODELOS_DE_EMAIL } from '@/components/admin/emails-exemplo';
import { getState, resetState } from '@/lib/data/store';
import type { Order, OrderEmail } from '@/lib/data/types';
import { createCheckout, type CheckoutInput } from '@/lib/services/checkout';
import { modeloEmailPedido, prepararEmail } from '@/lib/services/emails-pedido';
import { marcarDisponivelParaRetirada, marcarEntregue, marcarEnviado } from '@/lib/services/fulfillment';
import { applyPaymentEvent } from '@/lib/services/payments';
import { registrarReembolso } from '@/lib/services/reembolso';

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const ATOR = 'Gestão demonstração';
const ENV = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const caixa = (kind?: OrderEmail['kind']) => (getState().orderEmails ?? []).filter((m) => !kind || m.kind === kind);
const pedidoDe = (n: number) => getState().orders.find((o) => o.number === n)!;

function entrada(patch: Partial<CheckoutInput> = {}): CheckoutInput {
  const ana = getState().users.find((u) => u.id === 'u-ana')!;
  return {
    customer: { id: ana.id, name: ana.name, email: ana.email },
    lines: [{ productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 1 }],
    address: ana.addresses[0],
    method: 'pix',
    idempotencyKey: 'chave-emails-1',
    now: AGORA,
    env: ENV,
    ...patch,
  };
}

/** Pedido 1042 embalado, com o registro completo que o envio exige. */
function embalado(patch: Partial<Order> = {}): Order {
  const o = pedidoDe(1042);
  const foto = (step: 'fotos_produtos' | 'caixa_aberta' | 'caixa_fechada', label: string, sku?: string) => ({ id: label, step, label, sku, takenAt: AGORA.toISOString(), dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' });
  Object.assign(o, {
    fulfillment: 'embalado',
    packing: { checkedSkus: ['CAM-LIN-MAR-M'], photos: [foto('fotos_produtos', 'p', 'CAM-LIN-MAR-M'), foto('caixa_aberta', 'geral'), foto('caixa_fechada', 'lacre')], released: true },
    ...patch,
  });
  return o;
}

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
});

describe('A3-01: cada evento do pedido prepara uma mensagem', () => {
  it('pedido recebido: uma só, mesmo com a confirmação repetida e com nova tentativa', async () => {
    const r = await createCheckout(entrada());
    expect(r.ok).toBe(true);
    await createCheckout(entrada());
    await createCheckout(entrada({ idempotencyKey: 'chave-emails-2' }));
    await createCheckout(entrada({ idempotencyKey: 'chave-emails-3', method: 'cartao' }));
    expect(caixa()).toHaveLength(1);
    expect(caixa()[0]).toMatchObject({ kind: 'pedido_recebido', orderId: r.ok && r.orderId, to: 'ana.lima@demo.bossa.local', status: 'nao_enviada', createdAt: AGORA.toISOString() });
    expect(caixa()[0].text).toContain('Total: R$');
  });

  it('pagamento confirmado: aviso repetido do provedor não prepara outra', async () => {
    const r = await createCheckout(entrada());
    if (!r.ok) throw new Error('checkout');
    const aviso = { eventId: 'ev-1', orderId: r.orderId, status: 'aprovado' as const };
    await applyPaymentEvent(aviso, AGORA);
    await applyPaymentEvent(aviso, AGORA);
    await applyPaymentEvent({ ...aviso, eventId: 'ev-2' }, AGORA);
    expect(caixa('pagamento_confirmado')).toHaveLength(1);
    expect(caixa('pagamento_confirmado')[0].text).toContain('Agora vamos separar suas peças.');
  });

  it('pagamento atrasado não promete separação: diz que o pedido está em conferência', async () => {
    const r = await createCheckout(entrada());
    if (!r.ok) throw new Error('checkout');
    await applyPaymentEvent({ eventId: 'ev-1', orderId: r.orderId, status: 'aprovado' }, new Date(AGORA.getTime() + 31 * 60_000));
    expect(caixa('pagamento_confirmado')[0].text).toContain('conferindo o pedido antes da separação');
  });

  it('envio e entrega, uma vez cada, com o código de rastreio', () => {
    const o = embalado({ carrier: 'Transportadora de teste' });
    expect(marcarEnviado(getState(), o.id, { trackingCode: 'AB123456789BR', postado: true }, ATOR, AGORA)).toMatchObject({ ok: true });
    marcarEnviado(getState(), o.id, { trackingCode: 'AB123456789BR', postado: true }, ATOR, AGORA);
    expect(caixa('envio')).toHaveLength(1);
    expect(caixa('envio')[0].html).toContain('AB123456789BR');
    marcarEntregue(getState(), o.id, ATOR, AGORA);
    marcarEntregue(getState(), o.id, ATOR, AGORA);
    expect(caixa('entrega')).toHaveLength(1);
  });

  it('retirada fala em retirada, com as instruções, e não em envio', () => {
    const o = embalado({ pickup: { instructions: 'Balcão <da loja>\nDas 10h às 18h' } });
    expect(marcarDisponivelParaRetirada(getState(), o.id, ATOR, AGORA).ok).toBe(true);
    const [m] = caixa('envio');
    expect(m.subject).toContain('disponível para retirada');
    expect(m.html).toContain('Balcão &lt;da loja&gt;<br>Das 10h às 18h');
    expect(m.text).not.toMatch(/rastreio|a caminho/);
  });

  it('pedido em volumes: uma mensagem por volume, só com as peças dele', () => {
    const o = embalado();
    const outra = { ...o.items[0], sku: 'OUTRA', variantId: 'OUTRA', name: 'Outra peça' };
    o.items.push(outra);
    const volume = (numero: number, sku: string) => ({ ...structuredClone(o.packing), id: `vol-${numero}`, numero, skus: [sku], trackingCode: `AB00000000${numero}BR` });
    o.packages = [volume(1, 'CAM-LIN-MAR-M'), volume(2, 'OUTRA')];
    for (const v of o.packages) prepararEmail(getState(), o, 'envio', AGORA, { volume: v });
    prepararEmail(getState(), o, 'envio', AGORA, { volume: o.packages[0] });
    expect(caixa('envio').map((m) => m.subject)).toEqual(['Volume 1 de 2 do pedido #1042 enviado', 'Volume 2 de 2 do pedido #1042 enviado']);
    expect(caixa('envio')[0].text).not.toContain('Outra peça');
  });

  it('devolução: uma por valor registrado, sem o motivo interno', async () => {
    const o = pedidoDe(1042);
    const devolver = (valorCents: number, chave: string) => registrarReembolso(getState(), o.id, { valorCents, motivo: 'Etiqueta manchada', chave }, ATOR, AGORA);
    devolver(5000, 'd1');
    devolver(5000, 'd1');
    devolver(1000, 'd2');
    const msgs = caixa('devolucao');
    expect(msgs).toHaveLength(2);
    expect(msgs[1].text).toMatch(/Valor devolvido: R\$\s10,00[\s\S]*Devolvido até agora: R\$\s60,00/);
    expect(msgs.some((m) => /Etiqueta manchada/.test(m.html + m.text))).toBe(false);
    // Estorno do restante avisado pelo provedor também avisa o cliente.
    await applyPaymentEvent({ eventId: 'ev-x', orderId: o.id, status: 'estornado' }, AGORA);
    await applyPaymentEvent({ eventId: 'ev-x', orderId: o.id, status: 'estornado' }, AGORA);
    expect(caixa('devolucao')).toHaveLength(3);
  });
});

describe('A3-01: identidade e versão em texto', () => {
  it('todos os modelos têm marca, ajuda, declaração de cor clara e o mesmo conteúdo em texto simples', () => {
    expect(MODELOS_DE_EMAIL.map((m) => m.chave)).toEqual(['cadastro', 'recuperacao', 'recebido', 'pagamento', 'envio', 'retirada', 'entrega', 'devolucao', 'protocolo-aprovado', 'protocolo-recusado', 'protocolo-concluido', 'reposicao']);
    for (const m of MODELOS_DE_EMAIL) {
      const { html, texto, assunto } = m.gerar();
      expect(html, m.chave).toContain('>Bossa</td>');
      expect(html, m.chave).toContain('EST. 2026');
      expect(html, m.chave).toContain('content="light only"');
      expect(html, m.chave).toContain('#efe7d9');
      expect(html, m.chave).not.toMatch(/undefined|<script|<img|https?:\/\/(?!abossastore)/);
      expect(texto, m.chave).toContain(assunto);
      expect(texto, m.chave).toContain('Precisa de ajuda? Fale conosco');
      expect(texto, m.chave).not.toMatch(/<\w|undefined|&\w+;/);
      expect(texto, m.chave).not.toMatch(/dias? úte|em até \d/);
    }
  });

  it('nome de peça com marcação não vira HTML', () => {
    const o = pedidoDe(1042);
    o.items[0].name = '<b>Camisa</b>';
    expect(modeloEmailPedido(o, 'pedido_recebido').html).toContain('&lt;b&gt;Camisa&lt;/b&gt;');
  });
});
