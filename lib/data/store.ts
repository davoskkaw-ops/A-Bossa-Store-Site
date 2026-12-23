// Armazenamento de demonstração em memória. Vive em globalThis para sobreviver ao hot reload.
// Quando o Supabase for ligado, troque este módulo por um adaptador com as mesmas funções read/write.
import { createSeedState, buildDevAccounts } from './seed';
import type { StoreState } from './types';
import { hashPassword } from '@/lib/auth/password';

const KEY = '__bossaStoreState';

type Holder = { [KEY]?: StoreState };

/** Em produção, a persistência em memória só roda com BOSSA_PREVIEW=1 (prévia local). */
export function isMemoryStoreAllowed(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV !== 'production' || env.BOSSA_PREVIEW === '1' || env.BOSSA_PREVIEW === 'true';
}

/**
 * Contas de demonstração (equipe e clientes com senha de desenvolvimento) ficam ligadas por padrão.
 * BOSSA_CONTAS_DEMO=0 as desliga: é o que o link de teste na Cloudflare usa.
 */
export function contasDemoHabilitadas(env: { BOSSA_CONTAS_DEMO?: string }): boolean {
  return env.BOSSA_CONTAS_DEMO !== '0' && env.BOSSA_CONTAS_DEMO !== 'false';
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
    if (contasDemoHabilitadas({ BOSSA_CONTAS_DEMO: process.env.BOSSA_CONTAS_DEMO })) {
      // Contas de demonstração (equipe e clientes) com senha de desenvolvimento, só para a prévia local.
      const devAccounts = buildDevAccounts();
      const devHash = devAccounts[0].passwordHash;
      state.users = [...devAccounts, ...state.users.map((u) => ({ ...u, passwordHash: devHash }))];
    } else {
      // Sem contas de demonstração: nenhum cliente seed entra com a senha de desenvolvimento.
      // Cada usuário seed recebe um hash de segredo aleatório que ninguém conhece.
      const segredoAleatorio = hashPassword(`${crypto.randomUUID()}${crypto.randomUUID()}`);
      state.users = state.users.map((u) => ({ ...u, passwordHash: segredoAleatorio }));
    }
    holder[KEY] = state;
  }
  return holder[KEY]!;
}

/** Restaura o estado inicial. Usado pelos testes e pelo botão de reset da prévia. */
export function resetState(): void {
  (globalThis as unknown as Holder)[KEY] = undefined;
}
