'use client';

// Sessões abertas da conta: encerrar uma delas ou todas. A revogação é conferida no servidor.
import { useState, useTransition } from 'react';
import { revokeAllSessionsAction, revokeSessionAction } from '@/app/actions/auth';

export interface OpenSession {
  id: string;
  createdAt: string;
}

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
    <section className="panel" aria-labelledby="titulo-sessoes">
      <h2 id="titulo-sessoes" className="h3">
        Sessões abertas
      </h2>
      <p className="hint">Encerre um acesso que você não reconhece ou saia de todos os navegadores.</p>
      <ul>
        {sessions.map((s) => (
          <li key={s.id} className="row">
            <span>
              Entrada em {new Date(s.createdAt).toLocaleString('pt-BR')}
              {s.id === currentSessionId ? ' · este navegador' : ''}
            </span>
            <button type="button" className="btn" onClick={() => revokeOne(s.id)} disabled={pending}>
              Encerrar
            </button>
          </li>
        ))}
      </ul>
      <form action={revokeAllSessionsAction}>
        <button type="submit" className="btn" disabled={pending}>
          Encerrar todas as sessões
        </button>
      </form>
      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
    </section>
  );
}
