'use client';

import { useEffect, useRef } from 'react';
import styles from '@/app/admin/admin.module.css';
import { marcarAlertasVistosAction, marcarAlertaVistoAction } from '@/app/actions/acesso';
import type { AuditEntry } from '@/lib/data/types';
import cls from './alertas.module.css';
import { dataHora } from './format';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';

/** `ate`: horário do alerta mais novo ao abrir a página. "Todos" não alcança o que chegou depois. */
export function AlertasDeAcesso({ alertas, total, ate }: { alertas: AuditEntry[]; total: number; ate?: string }) {
  const acao = useAcao({ atualizarNaRecusa: true });
  const resultado = useRef<HTMLDivElement>(null);
  // O botão tocado some junto com o alerta: o foco vai para o resultado.
  useEffect(() => {
    if (acao.aviso) resultado.current?.focus();
  }, [acao.aviso]);

  return (
    <>
      <div ref={resultado} tabIndex={-1} className={cls.resultado}><StatusMsg aviso={acao.aviso} /></div>
      {total > 1 && ate ? (
        <button type="button" className={styles.linkAcao} disabled={acao.pendente} onClick={() => acao.executar(() => marcarAlertasVistosAction(ate))}>
          Marcar todos como vistos
        </button>
      ) : null}
      {alertas.length > 0 ? (
        <ol className={styles.history} aria-label="Alertas de acesso">
          {alertas.map((a, i) => (
            <li key={a.id ?? i} className={cls.alerta}>
              <span id={`alerta-${a.id}`}><time dateTime={a.at}>{dataHora(a.at)}, {a.actor}</time>{a.text}</span>
              {a.id ? (
                <button
                  type="button"
                  className={styles.linkAcao}
                  disabled={acao.pendente}
                  aria-describedby={`alerta-${a.id}`}
                  onClick={() => acao.executar(() => marcarAlertaVistoAction(a.id!))}
                >
                  Marcar como visto
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}
