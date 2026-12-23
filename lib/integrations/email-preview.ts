// Envio do código de verificação do cadastro. Sem provedor configurado, o envio é só uma simulação,
// e só existe fora de produção ou em prévia com BOSSA_PREVIEW=1. Nenhum serviço externo é chamado.
export function canSimulateEmail(env: NodeJS.ProcessEnv): boolean {
  if (env.EMAIL_PROVIDER_API_KEY) return false;
  return env.NODE_ENV !== 'production' || env.BOSSA_PREVIEW === '1';
}
