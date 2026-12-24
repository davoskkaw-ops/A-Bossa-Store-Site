/** A loja tem serviço de e-mail configurado. É a única fonte dessa resposta: nenhuma tela decide por conta própria. */
export function envioDeEmailConfigurado(env: NodeJS.ProcessEnv): boolean {
  return !!env.EMAIL_PROVIDER_API_KEY;
}

// Envio do código de verificação do cadastro. Sem provedor configurado, o envio é só uma simulação,
// e só existe fora de produção ou em prévia com BOSSA_PREVIEW=1. Nenhum serviço externo é chamado.
export function canSimulateEmail(env: NodeJS.ProcessEnv): boolean {
  if (envioDeEmailConfigurado(env)) return false;
  return env.NODE_ENV !== 'production' || env.BOSSA_PREVIEW === '1';
}

/**
 * O código simulado só volta ao navegador fora de produção, ou em produção com BOSSA_PREVIEW_MOSTRAR_CODIGO=1.
 * Assim, em prévia pública, quem envia o formulário não lê o código de um e-mail alheio.
 */
export function mostraCodigoSimulado(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV !== 'production' || env.BOSSA_PREVIEW_MOSTRAR_CODIGO === '1';
}
