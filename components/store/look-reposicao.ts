// Dados do aviso de reposição das peças dos looks: os mesmos da página da peça, lidos no servidor.
import type { StoreState, TextosDoAviso } from '@/lib/data/types';
import { envioDeEmailConfigurado } from '@/lib/integrations/email-preview';
import { avisosPedidosPor } from '@/lib/services/reposicao';
import { AVISOS, publicado } from '@/lib/services/textos';

export interface ReposicaoNoLook {
  textos: TextosDoAviso;
  /** E-mail da conta de quem entrou; vazio para quem não entrou. */
  email: string;
  /** Variações (SKU) das peças dos looks que esse e-mail já pediu. */
  pedidos: string[];
  /** O servidor tem envio de e-mail configurado: a confirmação não diz que nada é enviado. Igual à página da peça. */
  envioConfigurado: boolean;
}

export function reposicaoDosLooks(s: StoreState, pecas: string[], email = '', env: NodeJS.ProcessEnv = process.env): ReposicaoNoLook {
  return {
    textos: publicado(s, AVISOS),
    email,
    envioConfigurado: envioDeEmailConfigurado(env),
    pedidos: email ? [...new Set(pecas)].flatMap((id) => avisosPedidosPor(s, email, id)) : [],
  };
}
