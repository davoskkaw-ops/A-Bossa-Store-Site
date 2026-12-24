'use client';

// Próximo passo de uma troca ou devolução: situação e resposta, que o cliente lê na conta.
import { useState } from 'react';
import { atualizarProtocoloAction } from '@/app/actions/admin';
import { SelectField, TextField } from '@/components/store/Field';
import type { Exchange } from '@/lib/data/types';
import { PROXIMAS_SITUACOES, SITUACAO_PROTOCOLO } from '@/lib/domain/atendimento';
import { AreaField } from './campos';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';

export function ProtocoloForm({ id, status, qty }: { id: string; status: Exchange['status']; qty: number }) {
  // Outra aba pode ter encerrado o protocolo antes: a recusa busca a situação nova.
  const { pendente, aviso, executar } = useAcao({ atualizarNaRecusa: true });
  const [nova, setNova] = useState<string>(status);
  const [texto, setTexto] = useState('');
  const [voltaram, setVoltaram] = useState('');
  const [erroVolta, setErroVolta] = useState<string>();
  return (
    <form
      noValidate
      style={{ maxWidth: 720, marginTop: 14 }}
      onSubmit={(e) => {
        e.preventDefault();
        setErroVolta(undefined);
        const unidades = voltaram.trim() === '' ? undefined : Number(voltaram);
        executar(
          () => atualizarProtocoloAction(id, nova, texto, unidades),
          () => setTexto(''),
          (r) => setErroVolta(r?.erros?.voltaram),
        );
      }}
    >
      <StatusMsg aviso={aviso} />
      <SelectField id={`situacao-${id}`} label="Situação" value={nova} onChange={(e) => setNova(e.target.value)}>
        {[status, ...PROXIMAS_SITUACOES[status]].map((s) => (
          <option key={s} value={s}>{SITUACAO_PROTOCOLO[s]}</option>
        ))}
      </SelectField>
      {nova === 'concluida' ? (
        <TextField
          id={`voltaram-${id}`}
          label="Unidades que voltaram em condição de venda"
          hint={`De 0 a ${qty}. Elas entram no estoque ao concluir. Informe 0 se a peça voltou com defeito ou não voltou.`}
          type="number"
          inputMode="numeric"
          min={0}
          max={qty}
          step={1}
          value={voltaram}
          error={erroVolta}
          onChange={(e) => setVoltaram(e.target.value)}
        />
      ) : null}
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
