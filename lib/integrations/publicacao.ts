// Envio de uma peça aprovada ao canal. Nenhum canal tem envio implementado nesta versão, e nada sai daqui:
// quando um for ligado e testado, a função dele entra em ENVIOS_AO_CANAL. Uma peça só vira "Publicado" com a
// confirmação que essa função devolver.
import type { ContentChannel } from '@/lib/data/types';

export interface PedidoDeEnvio {
  /** A mesma em toda nova tentativa: o canal a usa para não publicar a peça duas vezes. */
  chave: string;
  channel: ContentChannel;
  jobId: string;
  versionId: string;
}

/** Resposta do canal: o identificador e o horário da publicação, ou o motivo da recusa em palavras da equipe. */
export type RespostaDoCanal = { ok: true; id: string; em: string } | { ok: false; motivo: string };

export type EnvioAoCanal = (pedido: PedidoDeEnvio) => Promise<RespostaDoCanal>;

export const ENVIOS_AO_CANAL: Partial<Record<ContentChannel, EnvioAoCanal>> = {};
