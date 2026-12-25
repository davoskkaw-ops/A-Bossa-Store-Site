// Protocolo de troca ou devolução na gestão: o que foi pedido, o anexo, o andamento e, para a gestão, o próximo passo.
import type { Exchange, OrderItem } from '@/lib/data/types';
import { emUnidades, faltaSaidaDaTroca, protocoloAberto, SITUACAO_PROTOCOLO, textoDaOpcaoPedida, textoDaVolta, TIPO_PROTOCOLO, type OpcaoDaPeca } from '@/lib/domain/atendimento';
import styles from '@/app/admin/admin.module.css';
import { LinkDoAnexo } from '@/components/ui/LinkDoAnexo';
import { dataHora, reais } from './format';
import { ProtocoloForm, SaidaForm } from './ProtocoloForm';
import { Badge } from './ui';

const TOM = { solicitada: 'alerta', em_analise: 'alerta', aprovada: 'ok', recusada: 'erro', concluida: 'ok' } as const;

interface ProtocoloTrocaProps {
  protocolo: Exchange;
  item?: OrderItem;
  podeGestao: boolean;
  /** Quanto falta registrar como devolvido para concluir (lib/domain/atendimento.ts). Ausente: a tela não informa. */
  faltaCents?: number;
  /** Opções da peça, para dizer qual sai na troca. */
  opcoes: OpcaoDaPeca[];
  children?: React.ReactNode;
}

export function ProtocoloTroca({ protocolo: t, item, podeGestao, faltaCents, opcoes, children }: ProtocoloTrocaProps) {
  const tipo = TIPO_PROTOCOLO[t.kind ?? 'troca'];
  const troca = t.kind === 'devolucao' ? undefined : { opcoes, padrao: t.wanted?.sku ?? t.sku };
  const quer = textoDaOpcaoPedida(t);
  const dinheiro = !protocoloAberto(t)
    ? ''
    : faltaCents === undefined
      ? 'O dinheiro é registrado em Ações, no pedido.'
      : faltaCents > 0
        ? `Falta registrar ${reais(faltaCents)} em Ações, no pedido.`
        : 'O valor já foi registrado no pedido.';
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
        {quer ? <><br />O cliente quer: {quer}.</> : null}
        {t.refundCents ? <><br />{t.status === 'concluida' ? 'Valor devolvido' : 'Valor a devolver'}: {reais(t.refundCents)}, sem o frete. {dinheiro}</> : null}
        {t.attachment ? <><br />Anexo: {podeGestao ? <LinkDoAnexo anexo={t.attachment} className={styles.linkAcao} /> : t.attachment.name}</> : null}
      </p>
      {t.restocked ? <p className={styles.mensagemCorpo}>Estoque: {textoDaVolta(t.restocked.qty, t.qty)}. Informado por {t.restocked.by}.</p> : null}
      {t.sent ? <p className={styles.mensagemCorpo}>Peça enviada: {t.sent.label}, {emUnidades(t.sent.qty)}. Saída registrada por {t.sent.by}.</p> : null}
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
      {podeGestao && protocoloAberto(t) ? <ProtocoloForm id={t.id} status={t.status} qty={t.qty} troca={troca} /> : null}
      {faltaSaidaDaTroca(t) ? <p className={styles.mensagemCorpo}>Saída da peça nova não registrada.</p> : null}
      {podeGestao && troca && faltaSaidaDaTroca(t) ? <SaidaForm id={t.id} qty={t.qty} troca={troca} /> : null}
    </>
  );
}
