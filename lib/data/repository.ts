// Ponto único de acesso aos dados. read() não altera nada; write() altera dentro de uma
// "transação" (hoje, em memória e síncrona; com Supabase, vira uma transação de banco).
import { getState } from './store';
import type { StoreState } from './types';

export async function read<T>(fn: (state: StoreState) => T): Promise<T> {
  return fn(getState());
}

export async function write<T>(fn: (state: StoreState) => T): Promise<T> {
  return fn(getState());
}

export function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}
