'use client';

// Resposta da equipe a uma mensagem de atendimento (P-08, C-16). Fica no histórico do cliente e no pedido.
import { useState } from 'react';
import { responderMensagemAction } from '@/app/actions/admin';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import styles from '@/app/admin/admin.module.css';

export function ReplyForm({ id }: { id: string }) {
  const { pendente, aviso, executar } = useAcao();
  const [texto, setTexto] = useState('');
  return (
    <form
      className={styles.formGrid}
      onSubmit={(e) => {
        e.preventDefault();
        executar(() => responderMensagemAction(id, texto), () => setTexto(''));
      }}
    >
      <label htmlFor={`resposta-${id}`}>Resposta</label>
      <textarea id={`resposta-${id}`} rows={3} maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} />
      <div>
        <button type="submit" className="btn btn--small" disabled={pendente || texto.trim().length < 3}>
          {pendente ? 'Registrando…' : 'Registrar resposta'}
        </button>
      </div>
      <StatusMsg aviso={aviso} />
    </form>
  );
}
