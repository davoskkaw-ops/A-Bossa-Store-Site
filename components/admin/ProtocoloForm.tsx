'use client';

// Próximo passo de uma troca ou devolução: situação e resposta, que o cliente lê na conta.
import { useState } from 'react';
import { atualizarProtocoloAction } from '@/app/actions/admin';
import { SelectField } from '@/components/store/Field';
import type { Exchange } from '@/lib/data/types';
import { PROXIMAS_SITUACOES, SITUACAO_PROTOCOLO } from '@/lib/domain/atendimento';
import { AreaField } from './campos';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';

export function ProtocoloForm({ id, status }: { id: string; status: Exchange['status'] }) {
  const { pendente, aviso, executar } = useAcao();
  const [nova, setNova] = useState<string>(status);
  const [texto, setTexto] = useState('');
  return (
    <form
      style={{ maxWidth: 720, marginTop: 14 }}
      onSubmit={(e) => {
        e.preventDefault();
        executar(() => atualizarProtocoloAction(id, nova, texto), () => setTexto(''));
      }}
    >
      <StatusMsg aviso={aviso} />
      <SelectField id={`situacao-${id}`} label="Situação" value={nova} onChange={(e) => setNova(e.target.value)}>
        {[status, ...PROXIMAS_SITUACOES[status]].map((s) => (
          <option key={s} value={s}>{SITUACAO_PROTOCOLO[s]}</option>
        ))}
      </SelectField>
      <AreaField
        id={`resposta-${id}`}
        label={nova === 'recusada' ? 'Resposta ao cliente' : 'Resposta ao cliente (opcional)'}
        hint={nova === 'recusada' ? 'O cliente lê este texto na conta. Explique o motivo da recusa.' : 'O cliente lê este texto na conta.'}
        maxLength={1000}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
      <button type="submit" className="btn" disabled={pendente || (nova === status && texto.trim().length < 3)}>
        {pendente ? 'Registrando…' : 'Atualizar protocolo'}
      </button>
    </form>
  );
}
