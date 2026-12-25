import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { createCheckout } from '@/lib/services/checkout';
import { iniciarSeparacao, liberarExpedicao, marcarDisponivelParaRetirada, registrarFoto, salvarConferencia } from '@/lib/services/fulfillment';
import { applyPaymentEvent } from '@/lib/services/payments';
import { grupoDoEmail, publicar } from '@/lib/services/textos';

const ATOR = 'Expedição demonstração';
const T0 = new Date('2026-12-24T12:00:00Z');
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const SKU = 'CAM-LIN-MAR-M';
const ONDE = 'Balcão de teste, Recife.\nDe terça a sábado, das 10h às 18h.';
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;

async function prontoParaRetirar(): Promise<Order> {
  const cliente = getState().users[0];
  getState().settings = { ...getState().settings, pickup: { enabled: true, instructions: ONDE } };
  const r = await createCheckout({
    customer: { id: cliente.id, name: cliente.name, email: cliente.email },
    lines: [{ productId: 'p-camisa-linho', variantId: SKU, qty: 1 }],
    address: { id: 'a1', label: 'Casa', cep: '50050000', street: 'Rua X', number: '1', district: 'D', city: 'Recife', uf: 'PE' },
    retirada: true, method: 'pix', idempotencyKey: 'email-retirada', now: T0, env,
  });
  if (!r.ok) throw new Error(r.errors.join(' '));
  await applyPaymentEvent({ eventId: 'ev-1', orderId: r.orderId, status: 'aprovado' }, T0);
  const s = getState();
  expect(iniciarSeparacao(s, r.orderId, ATOR, T0).ok).toBe(true);
  expect(salvarConferencia(s, r.orderId, [SKU], ATOR, T0).ok).toBe(true);
  for (const f of [{ step: 'fotos_produtos', sku: SKU }, { step: 'caixa_aberta', tipo: 'geral' }, { step: 'caixa_fechada' }] as const) {
    expect(registrarFoto(s, r.orderId, { ...f, dataUrl: FOTO }, ATOR, T0, env).ok).toBe(true);
  }
  expect(liberarExpedicao(s, r.orderId, ATOR, T0)).toMatchObject({ ok: true, mensagem: expect.stringContaining('disponível para retirada') });
  return s.orders.find((o) => o.id === r.orderId)!;
}
const mensagens = (o: Order) => (getState().orderEmails ?? []).filter((m) => m.orderId === o.id && m.kind === 'envio');

describe('e-mail de retirada', () => {
  beforeEach(() => resetState());

  it('só existe quando o pedido fica disponível, uma vez, com o endereço e o horário configurados', async () => {
    const o = await prontoParaRetirar();
    expect(mensagens(o)).toEqual([]);
    expect(marcarDisponivelParaRetirada(getState(), o.id, ATOR, T0).ok).toBe(true);
    expect(marcarDisponivelParaRetirada(getState(), o.id, ATOR, T0).ok).toBe(false);
    const [m, ...outras] = mensagens(o);
    expect(outras).toEqual([]);
    expect(m).toMatchObject({ subject: `Pedido #${o.number} disponível para retirada`, status: 'nao_enviada' });
    expect(m.text).toContain(ONDE);
    expect(m.html).toContain('Balcão de teste, Recife.');
    expect(m.text).not.toMatch(/rastreio|saiu para entrega/i);
  });

  it('usa o modelo publicado, e não o rascunho nem o padrão', async () => {
    const texto = { assunto: 'Pode buscar o pedido {numero_do_pedido}', saudacao: 'Pode vir buscar', abertura: 'Está tudo separado.', fechamento: 'Traga um documento.' };
    expect(publicar(getState(), grupoDoEmail('retirada'), texto, 'Gestão demonstração', T0).ok).toBe(true);
    const o = await prontoParaRetirar();
    marcarDisponivelParaRetirada(getState(), o.id, ATOR, T0);
    const [m] = mensagens(o);
    expect(m.subject).toBe(`Pode buscar o pedido #${o.number}`);
    for (const trecho of ['Pode vir buscar', 'Está tudo separado.', 'Traga um documento.', ONDE]) expect(m.text).toContain(trecho);
  });
});
