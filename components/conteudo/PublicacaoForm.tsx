'use client';

import { useState, useTransition } from 'react';
import { publicarHomeAction, restaurarHomeAction } from '@/app/actions/conteudo';

export function PublicacaoForm() {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="row" style={{ gap: 12, margin: '16px 0' }}>
      <button
        type="button"
        className="btn btn--primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await publicarHomeAction();
            setMsg(r);
          })
        }
      >
        Publicar versão atual
      </button>
      <button
        type="button"
        className="btn"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await restaurarHomeAction();
            setMsg(r);
          })
        }
      >
        Restaurar versão anterior
      </button>
      {msg ? <p role="status">{msg}</p> : null}
    </div>
  );
}
