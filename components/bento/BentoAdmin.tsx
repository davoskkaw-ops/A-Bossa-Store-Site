'use client';

import { useState, useTransition } from 'react';
import { bentoAdminAction, bentoAdminConfirm } from '@/app/actions/bento-admin';
import styles from './bento.module.css';

export function BentoAdmin({ panel }: { panel: 'loja' | 'conteudo' }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [log, setLog] = useState<{ from: 'eu' | 'bento'; text: string; action?: string; confirmLabel?: string }[]>([]);
  const [pending, start] = useTransition();

  function send() {
    const message = text.trim();
    if (!message) return;
    setLog((l) => [...l, { from: 'eu', text: message }]);
    setText('');
    start(async () => {
      const reply = await bentoAdminAction({ message, panel, path: window.location.pathname });
      setLog((l) => [...l, { from: 'bento', text: reply.text, action: reply.action, confirmLabel: reply.confirmLabel }]);
    });
  }

  function confirm(action: string) {
    start(async () => {
      const reply = await bentoAdminConfirm({ action, panel });
      setLog((l) => [...l, { from: 'bento', text: reply.text }]);
    });
  }

  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.fab} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        Bento
      </button>
      {open ? (
        <section className={styles.panel} aria-label="Bento, assistente interno">
          <h2 className="h3">Bento</h2>
          <p className="hint">Assistente interno. Consulta, rascunho e execução ficam separados.</p>
          <div className={styles.log}>
            {log.map((m, i) => (
              <p key={i}>
                <strong>{m.from === 'eu' ? 'Você' : 'Bento'}:</strong> {m.text}
                {m.action && m.confirmLabel ? (
                  <button type="button" className="btn btn--small" onClick={() => confirm(m.action!)} disabled={pending}>
                    {m.confirmLabel}
                  </button>
                ) : null}
              </p>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <label className="label" htmlFor="bento-admin">
              Pedido em português
            </label>
            <input id="bento-admin" className="input" value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="btn btn--primary" disabled={pending}>
              Enviar
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
