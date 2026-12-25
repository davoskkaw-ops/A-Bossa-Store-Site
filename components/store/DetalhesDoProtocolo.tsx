// Acompanhamento de uma troca ou devolução para o cliente: motivo, valor, anexo e respostas da equipe.
import type { Exchange } from '@/lib/data/types';
import { SITUACAO_PROTOCOLO, textoDaOpcaoPedida } from '@/lib/domain/atendimento';
import { formatBRL } from '@/lib/domain/money';
import { formatDateTime } from './OrderDetails';
import { LinkDoAnexo } from '@/components/ui/LinkDoAnexo';
import styles from './conta.module.css';

/** Concluída só existe com o valor já registrado como devolvido. */
const ROTULO_VALOR: Partial<Record<Exchange['status'], string>> = { recusada: 'Valor pedido', concluida: 'Valor devolvido' };

export function DetalhesDoProtocolo({ protocolo: t }: { protocolo: Exchange }) {
  const quer = textoDaOpcaoPedida(t);
  return (
    <>
      {quer ? <p className={styles.data}>Você pediu: {quer}</p> : null}
      {t.refundCents ? (
        <p className={styles.data}>
          {ROTULO_VALOR[t.status] ?? 'Valor a devolver'}: {formatBRL(t.refundCents)}
        </p>
      ) : null}
      {t.attachment ? (
        <p className={styles.data}>
          Anexo: <LinkDoAnexo anexo={t.attachment} className={styles.link} />
        </p>
      ) : null}
      {t.updates?.length ? (
        <ul className={styles.respostas} aria-label={`Andamento do protocolo ${t.protocolo}`}>
          {t.updates.map((u) => (
            <li key={u.at}>
              <span className={styles.data}>
                {SITUACAO_PROTOCOLO[u.status]}, {formatDateTime(u.at)}
              </span>
              {u.text ? <p>{u.text}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
