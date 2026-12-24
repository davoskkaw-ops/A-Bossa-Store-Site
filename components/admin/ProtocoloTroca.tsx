// Protocolo de troca ou devolução na gestão: o que foi pedido, o anexo, o andamento e, para a gestão, o próximo passo.
import type { Exchange, OrderItem } from '@/lib/data/types';
import { protocoloAberto, SITUACAO_PROTOCOLO, textoDaVolta, TIPO_PROTOCOLO } from '@/lib/domain/atendimento';
import styles from '@/app/admin/admin.module.css';
import { LinkDoAnexo } from '@/components/ui/LinkDoAnexo';
import { dataHora, reais } from './format';
import { ProtocoloForm } from './ProtocoloForm';
import { Badge } from './ui';

const TOM = { solicitada: 'alerta', em_analise: 'alerta', aprovada: 'ok', recusada: 'erro', concluida: 'ok' } as const;

export function ProtocoloTroca({ protocolo: t, item, podeGestao, children }: { protocolo: Exchange; item?: OrderItem; podeGestao: boolean; children?: React.ReactNode }) {
  const tipo = TIPO_PROTOCOLO[t.kind ?? 'troca'];
  return (
    <>
      <div className={styles.quadroTopo} style={{ marginBottom: 0 }}>
        <h3 className="h3">{tipo} {t.protocolo}</h3>
        <Badge tom={TOM[t.status]}>{SITUACAO_PROTOCOLO[t.status]}</Badge>
      </div>
      <span className={styles.sub}>
        <time dateTime={t.createdAt}>{dataHora(t.createdAt)}</time>
        {children}
      </span>
      <p className={styles.mensagemCorpo}>
        {t.qty} × {item ? [item.name, item.optionsLabel].filter(Boolean).join(', ') : t.sku}. Motivo: {t.motivo}
        {t.refundCents ? <><br />Valor a devolver: {reais(t.refundCents)}, sem o frete. O dinheiro é registrado em Ações, no pedido.</> : null}
        {t.attachment ? <><br />Anexo: {podeGestao ? <LinkDoAnexo anexo={t.attachment} className={styles.linkAcao} /> : t.attachment.name}</> : null}
      </p>
      {t.restocked ? <p className={styles.mensagemCorpo}>Estoque: {textoDaVolta(t.restocked.qty, t.qty)}. Informado por {t.restocked.by}.</p> : null}
      {t.updates?.length ? (
        <ul className={styles.history} aria-label={`Andamento de ${t.protocolo}`}>
          {t.updates.map((u) => (
            <li key={u.at}>
              <time dateTime={u.at}>{dataHora(u.at)}, {u.by}: {SITUACAO_PROTOCOLO[u.status]}</time>
              {u.text}
            </li>
          ))}
        </ul>
      ) : null}
      {podeGestao && protocoloAberto(t) ? <ProtocoloForm id={t.id} status={t.status} qty={t.qty} /> : null}
    </>
  );
}
