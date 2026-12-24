// Andamento de um pedido: total, pagamento, linha de progresso da entrega e ações. Usado na visão geral e no detalhe.
import type { ReactNode } from 'react';
import type { OrderView } from '@/components/store/data';
import styles from '@/components/store/conta.module.css';
import { formatBRL } from '@/lib/domain/money';
import { ETAPAS, linhaDoPagamento, type SituacaoDoPedido, type Tom } from './situacao';

const BADGE: Record<Tom, string> = { ok: 'badge--ok', alerta: 'badge--alerta', erro: 'badge--erro', neutro: '' };

export function Destaque({ situacao }: { situacao: SituacaoDoPedido }) {
  return <span className={`badge ${BADGE[situacao.destaque.tom]} ${styles.estado}`}>{situacao.destaque.texto}</span>;
}

function Progresso({ feitas }: { feitas: number }) {
  return (
    <ol className={styles.progresso} aria-label="Andamento da entrega">
      {ETAPAS.map((nome, i) => {
        const feita = i < feitas;
        return (
          <li key={nome} className={styles.etapa} data-feita={feita} aria-current={i === feitas - 1 ? 'step' : undefined}>
            <span className={styles.bola} aria-hidden="true">
              {feita ? (
                <svg viewBox="0 0 24 24" className={styles.traco}>
                  <path d="M5 12.5l4.6 4.5L19 7.5" />
                </svg>
              ) : null}
            </span>
            <span>
              {nome}
              <span className="sr-only">{feita ? ', etapa concluída' : ', etapa por vir'}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function Andamento({
  order,
  situacao,
  semRastreio = false,
  children,
}: {
  order: OrderView;
  situacao: SituacaoDoPedido;
  /** No detalhe, diz também quando o código de rastreio ainda não existe. */
  semRastreio?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={styles.andamento}>
      <p className={styles.total}>
        Total <strong>{formatBRL(order.totalCents)}</strong>
      </p>
      <p className={styles.pagamento}>{linhaDoPagamento(order, situacao)}</p>
      {situacao.etapas !== undefined ? (
        <Progresso feitas={situacao.etapas} />
      ) : (
        <p className={styles.encerrado}>Pedido encerrado: nada será enviado.</p>
      )}
      {order.trackingCode ? (
        <p className={styles.rastreio}>
          Código de rastreio: <strong>{order.trackingCode}</strong>
        </p>
      ) : semRastreio && situacao.etapas !== undefined && situacao.etapas < 4 ? (
        <p className={styles.rastreio}>O código de rastreio aparece aqui depois da postagem.</p>
      ) : null}
      {children ? <div className={styles.acoes}>{children}</div> : null}
    </div>
  );
}
