// Supabase: só diz se a persistência externa está configurada. Não cria cliente nem lê segredos para a interface.
// Enquanto não houver adaptador, o site segue com a persistência em memória (lib/data/store.ts).

export interface SupabaseStatus {
  configured: boolean;
  label: string;
  detail: string;
}

export function isSupabaseConfigured(env: NodeJS.ProcessEnv): boolean {
  return !!env.SUPABASE_URL && !!env.SUPABASE_SERVICE_ROLE_KEY;
}

export function supabaseStatus(env: NodeJS.ProcessEnv): SupabaseStatus {
  if (isSupabaseConfigured(env)) {
    return {
      configured: true,
      label: 'Configurado',
      detail: 'Variáveis presentes. O adaptador de dados ainda precisa ser ligado e testado no ambiente de prévia.',
    };
  }
  return {
    configured: false,
    label: 'Não conectado',
    detail: 'Os dados ficam em memória, apenas para prévia. Não use em produção.',
  };
}
