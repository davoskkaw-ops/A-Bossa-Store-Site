import { expect, it, vi } from 'vitest';
import type { Exchange, SupportMessage } from '@/lib/data/types';
import { filtrarMensagens, filtrarProtocolos } from '@/lib/services/listas-da-gestao';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T15:00:00.000Z');
const msg = (n: number, extra: Partial<SupportMessage> = {}): SupportMessage => {
  const at = new Date(AGORA.getTime() - n * 86_400_000).toISOString();
  return { id: `m${n}`, protocolo: `ATE-2612-${n}`, userId: 'u', customerName: 'Lúcia Prado', tema: 'entrega', body: 'Quando chega?', status: 'aberta', createdAt: at, updatedAt: at, ...extra };
};
const PEDIDOS = { 'ord-a': 1042 };
const ids = (mensagens: SupportMessage[], f: object) => filtrarMensagens(mensagens, PEDIDOS, { soAbertas: false, agora: AGORA, ...f }).itens.map((m) => m.id);

it('mensagens: nome sem acento, protocolo, número do pedido, texto, assunto e período', () => {
  const lista = [msg(0), msg(1, { customerName: 'Rui', orderId: 'ord-a', tema: 'pagamento' }), msg(9, { body: 'A calça ficou pequena' })];
  expect(ids(lista, { q: 'lucia' })).toEqual(['m9', 'm0']);
  expect(ids(lista, { q: '#1042' })).toEqual(['m1']);
  expect(ids(lista, { q: 'ate-2612-9' })).toEqual(['m9']);
  expect(ids(lista, { q: 'calca pequena' })).toEqual(['m9']);
  expect(ids(lista, { tema: 'pagamento' })).toEqual(['m1']);
  expect(ids(lista, { dias: 7 })).toEqual(['m1', 'm0']);
  expect(ids(lista, { dias: 7, tema: 'entrega', q: 'lucia' })).toEqual(['m0']);
});

it('sem resposta vem primeiro, da mais antiga para a mais nova; as respondidas, da mais nova para a mais antiga', () => {
  const lista = [msg(1), msg(5), msg(2, { status: 'respondida' }), msg(8, { status: 'respondida' })];
  expect(ids(lista, {})).toEqual(['m5', 'm1', 'm2', 'm8']);
  expect(filtrarMensagens(lista, PEDIDOS, { soAbertas: true, agora: AGORA })).toMatchObject({ total: 2, deTotal: 2 });
});

it('páginas de dez, e página que não existe mais cai na última', () => {
  const lista = Array.from({ length: 21 }, (_, i) => msg(i));
  expect(filtrarMensagens(lista, PEDIDOS, { soAbertas: true, agora: AGORA, pagina: 3 }).itens).toHaveLength(1);
  // A mensagem da página 3 foi respondida: sobra a página 2.
  lista[0].status = 'respondida';
  expect(filtrarMensagens(lista, PEDIDOS, { soAbertas: true, agora: AGORA, pagina: 3 })).toMatchObject({ pagina: 2, paginas: 2, total: 20 });
  expect(filtrarMensagens([], PEDIDOS, { soAbertas: true, agora: AGORA })).toMatchObject({ itens: [], deTotal: 0 });
});

it('protocolos: cliente, peça, pedido, protocolo e tipo; protocolo antigo sem tipo é troca', () => {
  const t = (id: string, extra: Partial<Exchange> = {}): Exchange => ({ id, protocolo: `TRO-${id}`, userId: 'u', orderId: 'o', sku: 'CAM-1', qty: 1, motivo: 'Tamanho', status: 'solicitada', createdAt: AGORA.toISOString(), updatedAt: AGORA.toISOString(), ...extra });
  const linhas = [
    { t: t('a'), cliente: 'Lúcia Prado', numero: 1042, item: { name: 'Camisa de linho', optionsLabel: 'Marfim, M' } },
    { t: t('b', { kind: 'devolucao', status: 'em_analise' }), cliente: 'Rui', numero: 1050, item: undefined },
  ];
  const achados = (f: object) => filtrarProtocolos(linhas, { agora: AGORA, ...f }).itens.map((l) => l.t.id);
  expect(achados({ q: 'camisa marfim' })).toEqual(['a']);
  expect(achados({ q: '1050' })).toEqual(['b']);
  expect(achados({ tipo: 'troca' })).toEqual(['a']);
  expect(achados({ tipo: 'devolucao', q: 'lucia' })).toEqual([]);
});
