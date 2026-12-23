// Melhor Envio: interface de cotação para Correios e transportadoras.
// Sem credencial, e mesmo com credencial enquanto o adaptador não estiver testado, a cotação fica indisponível.
// Regra do guia: cotação indisponível nunca vira frete zero.

export type CarrierQuote = { status: 'indisponivel'; message: string };

export interface CarrierQuoteInput {
  cep: string;
  subtotalCents: number;
}

export interface CarrierQuoteProvider {
  readonly name: 'Melhor Envio';
  isConnected(env: NodeJS.ProcessEnv): boolean;
  quote(input: CarrierQuoteInput, env: NodeJS.ProcessEnv): Promise<CarrierQuote>;
}

export function isMelhorEnvioConnected(env: NodeJS.ProcessEnv): boolean {
  return !!env.MELHOR_ENVIO_TOKEN;
}

export const melhorEnvio: CarrierQuoteProvider = {
  name: 'Melhor Envio',
  isConnected: isMelhorEnvioConnected,
  async quote(_input, env) {
    // Nunca chama a API sem a chave. Com a chave, a chamada real só entra depois de teste no sandbox.
    if (!isMelhorEnvioConnected(env)) {
      return { status: 'indisponivel', message: 'Cotação de transportadoras indisponível: integração não conectada.' };
    }
    return { status: 'indisponivel', message: 'Cotação de transportadoras indisponível: integração ainda não testada neste ambiente.' };
  },
};
