// O que cada canal respondeu ao pedido de publicação: a confirmação, com identificador e horário, ou o motivo da falha.
import type { PublicacaoNoCanal } from '@/lib/data/types';
import { CHANNEL_LABEL } from '@/lib/domain/content';
import { formatDateTime } from '@/lib/services/content';

export function Envios({ publicacoes }: { publicacoes: PublicacaoNoCanal[] }) {
  return publicacoes.map((p) => {
    const canal = CHANNEL_LABEL[p.channel];
    if (p.situacao === 'confirmada' && p.confirmacao) {
      return (
        <p key={p.channel} className="notice notice--ok">
          {canal} confirmou a publicação em {formatDateTime(p.confirmacao.em)}. Identificador: {p.confirmacao.id}.
        </p>
      );
    }
    if (p.situacao === 'falhou') {
      return (
        <p key={p.channel} className="notice notice--erro">
          Não publicada em {canal}. {p.motivo} {p.tentativas === 1 ? 'Tentativa' : `${p.tentativas} tentativas, a última`} em {formatDateTime(p.em)}, por {p.por}.
        </p>
      );
    }
    return (
      <p key={p.channel} className="notice notice--alerta">
        Enviada a {canal} em {formatDateTime(p.em)}. Falta a confirmação do canal.
      </p>
    );
  });
}
