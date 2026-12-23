'use client';

// Lançamento financeiro (P-49): custo fixo ou variável, entrada, saída ou reserva.
import { useState } from 'react';
import { registrarLancamentoAction } from '@/app/actions/admin';
import { TIPO_LANCAMENTO_LABEL } from '@/lib/services/financeiro';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import styles from '@/app/admin/admin.module.css';

export function LancamentoForm({ hoje }: { hoje: string }) {
  const { pendente, aviso, executar } = useAcao();
  const [form, setForm] = useState({ kind: 'custo_fixo', label: '', amountText: '', date: hoje });
  const atualiza = (campo: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [campo]: e.target.value }));
  return (
    <form
      className={styles.formGrid}
      aria-labelledby="lancamento-titulo"
      onSubmit={(e) => {
        e.preventDefault();
        executar(() => registrarLancamentoAction(form), () => setForm((f) => ({ ...f, label: '', amountText: '' })));
      }}
    >
      <h2 id="lancamento-titulo">Novo lançamento</h2>
      <label htmlFor="lanc-tipo">Tipo</label>
      <select id="lanc-tipo" value={form.kind} onChange={atualiza('kind')}>
        {Object.entries(TIPO_LANCAMENTO_LABEL).map(([valor, rotulo]) => (
          <option key={valor} value={valor}>
            {rotulo}
          </option>
        ))}
      </select>
      <label htmlFor="lanc-descricao">Descrição</label>
      <input id="lanc-descricao" maxLength={80} value={form.label} onChange={atualiza('label')} />
      <label htmlFor="lanc-valor">Valor (R$)</label>
      <input id="lanc-valor" inputMode="decimal" placeholder="350,00" value={form.amountText} onChange={atualiza('amountText')} />
      <label htmlFor="lanc-data">Data</label>
      <input id="lanc-data" type="date" value={form.date} onChange={atualiza('date')} />
      <div>
        <button type="submit" className="btn btn--small" disabled={pendente}>
          {pendente ? 'Registrando…' : 'Registrar lançamento'}
        </button>
      </div>
      <StatusMsg aviso={aviso} />
    </form>
  );
}
