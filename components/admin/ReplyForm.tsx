'use client';

// Resposta da equipe a uma mensagem de atendimento (P-08, C-16). Fica no histórico do cliente e no pedido.
import { useState } from 'react';
import { responderMensagemAction } from '@/app/actions/admin';
import { AreaField } from './campos';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';

export function ReplyForm({ id }: { id: string }) {
  const { pendente, aviso, executar } = useAcao();
  const [texto, setTexto] = useState('');
  return (
    <form
      style={{ maxWidth: 720 }}
      onSubmit={(e) => {
        e.preventDefault();
        executar(() => responderMensagemAction(id, texto), () => setTexto(''));
      }}
    >
      <StatusMsg aviso={aviso} />
      <AreaField id={`resposta-${id}`} label="Resposta" maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} />
      <button type="submit" className="btn" disabled={pendente || texto.trim().length < 3}>
        {pendente ? 'Registrando…' : 'Registrar resposta'}
      </button>
    </form>
  );
}
