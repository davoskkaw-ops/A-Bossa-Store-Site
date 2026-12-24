'use client';

// Sessões abertas da conta: encerrar uma delas ou todas. A revogação é conferida no servidor.
import { useState, useTransition } from 'react';
import { revokeAllSessionsAction, revokeSessionAction } from '@/app/actions/auth';
import styles from './conta.module.css';

export interface OpenSession {
  id: string;
  createdAt: string;
  /** Passou pela verificação em duas etapas. Ausente na conta de cliente, que não tem essa verificação. */
  verificada?: boolean;
}

const QUANDO = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Recife',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function SessionsPanel({ sessions, currentSessionId }: { sessions: OpenSession[]; currentSessionId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function revokeOne(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await revokeSessionAction(id);
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div className={styles.formulario}>
      <h2 id="titulo-sessoes" className="h3">
        Sessões abertas
      </h2>
      <p className={styles.texto}>Encerre um acesso que você não reconhece ou saia de todos os navegadores.</p>
      <ul className={styles.lista} aria-labelledby="titulo-sessoes">
        {sessions.map((s) => {
          const quando = QUANDO.format(new Date(s.createdAt));
          return (
            <li key={s.id} className={styles.linhaSessao}>
              <span>
                Entrada em {quando}
                {s.verificada === undefined ? null : (
                  <span className={styles.comoEntrou}>{s.verificada ? 'Com verificação em duas etapas' : 'Só com a senha'}</span>
                )}
                {s.id === currentSessionId ? <span className={styles.esteNavegador}>Este navegador</span> : null}
              </span>
              <button
                type="button"
                className={styles.link}
                aria-label={`Encerrar a sessão de ${quando}`}
                onClick={() => revokeOne(s.id)}
                disabled={pending}
              >
                Encerrar
              </button>
            </li>
          );
        })}
      </ul>
      <form action={revokeAllSessionsAction} className={styles.acoes}>
        <button type="submit" className="btn" disabled={pending}>
          Encerrar todas as sessões
        </button>
      </form>
      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
