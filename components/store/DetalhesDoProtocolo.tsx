// Acompanhamento de uma troca ou devolução para o cliente: motivo, valor, anexo e respostas da equipe.
import type { Exchange } from '@/lib/data/types';
import { SITUACAO_PROTOCOLO } from '@/lib/domain/atendimento';
import { formatBRL } from '@/lib/domain/money';
import { formatDateTime } from './OrderDetails';
import { LinkDoAnexo } from '@/components/ui/LinkDoAnexo';
import styles from './conta.module.css';

export function DetalhesDoProtocolo({ protocolo: t }: { protocolo: Exchange }) {
  return (
    <>
      {t.refundCents ? (
        <p className={styles.data}>
          {t.status === 'recusada' ? 'Valor pedido' : 'Valor a devolver'}: {formatBRL(t.refundCents)}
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
