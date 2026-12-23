// Armazenamento de demonstração em memória. Vive em globalThis para sobreviver ao hot reload.
// Quando o Supabase for ligado, troque este módulo por um adaptador com as mesmas funções read/write.
import { createSeedState, buildDevAccounts } from './seed';
import type { StoreState } from './types';

const KEY = '__bossaStoreState';

type Holder = { [KEY]?: StoreState };

/** Em produção, a persistência em memória só roda com BOSSA_PREVIEW=1 (prévia local). */
export function isMemoryStoreAllowed(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV !== 'production' || env.BOSSA_PREVIEW === '1' || env.BOSSA_PREVIEW === 'true';
}

export function getState(): StoreState {
  const holder = globalThis as unknown as Holder;
  if (!holder[KEY]) {
    if (!isMemoryStoreAllowed(process.env)) {
      throw new Error(
        'Persistência não configurada. Em produção, ligue o Supabase antes de publicar (ver docs/PENDENCIAS.md).',
      );
    }
    const state = createSeedState();
    // Contas de demonstração (equipe e clientes) só existem na prévia local, com senha de desenvolvimento.
    const devAccounts = buildDevAccounts();
    const devHash = devAccounts[0].passwordHash;
    state.users = [...devAccounts, ...state.users.map((u) => ({ ...u, passwordHash: devHash }))];
    holder[KEY] = state;
  }
  return holder[KEY]!;
}

/** Restaura o estado inicial. Usado pelos testes e pelo botão de reset da prévia. */
export function resetState(): void {
  (globalThis as unknown as Holder)[KEY] = undefined;
}
