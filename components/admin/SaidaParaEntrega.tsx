'use client';

import { useState } from 'react';
import { marcarEnviadoAction } from '@/app/actions/admin';
import { TextField } from '@/components/store/Field';
import { Marcar } from './campos';
import type { useAcao } from './useAcao';

/** Entrega da própria loja: quem saiu com a caixa. O nome fica no registro da equipe e não vai para o cliente. */
export function SaidaParaEntrega({ orderId, volumeId, acao }: { orderId: string; volumeId?: string; acao: ReturnType<typeof useAcao> }) {
  const [entregador, setEntregador] = useState('');
  const [saiu, setSaiu] = useState(false);
  const [erro, setErro] = useState<string>();
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setErro(undefined);
        acao.executar(
          () => marcarEnviadoAction(orderId, { entregador, postado: saiu, volumeId }),
          undefined,
          (r) => setErro(r?.erros?.entregador),
        );
      }}
    >
      <TextField
        id={`entregador-${volumeId ?? 'pedido'}`}
        label="Quem vai entregar"
        value={entregador}
        onChange={(e) => setEntregador(e.target.value)}
        error={erro}
        hint="Nome da pessoa que saiu com a caixa. Só a equipe vê."
        autoComplete="off"
        maxLength={60}
        required
      />
      <Marcar checked={saiu} onChange={(e) => setSaiu(e.target.checked)}>Confirmo que a caixa já saiu com esta pessoa.</Marcar>
      <button type="submit" className="btn btn--primary" style={{ marginTop: 8 }} disabled={acao.pendente || !saiu}>
        {volumeId ? 'Marcar volume como saiu para entrega' : 'Marcar como saiu para entrega'}
      </button>
    </form>
  );
}
