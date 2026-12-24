// Ponto único de acesso aos dados. A função de read() não altera nada; a de write() altera dentro de uma
// "transação" (hoje, em memória e síncrona; com Supabase, vira uma transação de banco).
import { varrerVencidos } from '@/lib/domain/vencimentos';
import { prepararAvisosDeReposicao } from '@/lib/services/reposicao';
import { getState } from './store';
import type { StoreState } from './types';

/** Última varredura de cada estado. Fica em globalThis porque o servidor pode carregar este módulo mais de uma vez. */
const holder = globalThis as unknown as { __bossaVarreduras?: WeakMap<StoreState, number> };
const varreduras = (holder.__bossaVarreduras ??= new WeakMap());

/**
 * Antes de ler, aplica os prazos que já venceram (no máximo a cada 30 segundos): Pix e reserva vencidos aparecem
 * certos na loja, no checkout e na gestão mesmo que ninguém abra o pedido. Com banco, vira uma tarefa agendada.
 */
export async function read<T>(fn: (state: StoreState) => T): Promise<T> {
  const state = getState();
  varreduras.set(state, varrerVencidos(state, varreduras.get(state), new Date()));
  prepararAvisosDeReposicao(state, new Date());
  return fn(state);
}

export async function write<T>(fn: (state: StoreState) => T): Promise<T> {
  const state = getState();
  const resultado = fn(state);
  prepararAvisosDeReposicao(state, new Date());
  return resultado;
}

export function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}
