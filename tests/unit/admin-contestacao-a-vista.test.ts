import { beforeEach, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { contagensParaResolver } from '@/lib/services/admin-catalog';
import { abrirContestacao, encerrarContestacao } from '@/lib/services/contestacao';
import { filtrarPedidos } from '@/lib/services/fulfillment';

vi.mock('server-only', () => ({}));

// Contestação em aberto pede ação da gestão: o número da Visão geral é o da fila que ele abre.
const AGORA = new Date('2026-12-24T12:00:00.000Z');
const ATOR = 'Gestão demonstração';
let a: Order;
let b: Order;
const abrir = (o: Order, chave: string) =>
  expect(abrirContestacao(getState(), o.id, { valorCents: 5000, motivo: 'Não reconhece', avisadaEm: '2026-12-24', chave }, ATOR, AGORA).ok).toBe(true);
const contagem = () => {
  const n = contagensParaResolver(getState()).contestacoes;
  expect(filtrarPedidos(getState().orders, { pagamento: 'contestacao' }).total).toBe(n);
  return n;
};

beforeEach(() => {
  resetState();
  [a, b] = getState().orders.filter((o) => o.payment.status === 'aprovado');
});

it('conta zero, uma e duas contestações em aberto; a encerrada sai', () => {
  expect(contagem()).toBe(0);
  abrir(a, 'ct-a');
  expect(contagem()).toBe(1);
  abrir(b, 'ct-b');
  expect(contagem()).toBe(2);
  expect(encerrarContestacao(getState(), a.id, { id: 'ct-a', resultado: 'ganhou', observacao: 'Provedor decidiu' }, ATOR, AGORA).ok).toBe(true);
  expect(contagem()).toBe(1);
});

it('pedido com uma contestação encerrada e outra aberta conta uma vez', () => {
  abrir(a, 'ct-1');
  encerrarContestacao(getState(), a.id, { id: 'ct-1', resultado: 'ganhou', observacao: 'Provedor decidiu' }, ATOR, AGORA);
  abrir(a, 'ct-2');
  expect(contagem()).toBe(1);
});
