'use client';

// Lançamento financeiro (P-49): custo fixo ou variável, entrada, saída ou reserva.
import { useState } from 'react';
import { registrarLancamentoAction } from '@/app/actions/admin';
import { TIPO_LANCAMENTO_LABEL } from '@/lib/services/financeiro';
import { SelectField, TextField } from '@/components/store/Field';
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
      aria-labelledby="lancamento-titulo"
      style={{ marginBottom: 28 }}
      onSubmit={(e) => {
        e.preventDefault();
        executar(() => registrarLancamentoAction(form), () => setForm((f) => ({ ...f, label: '', amountText: '' })));
      }}
    >
      <h3 id="lancamento-titulo" style={{ marginBottom: 14 }}>Novo lançamento</h3>
      <StatusMsg aviso={aviso} />
      <div className={styles.toolbar} style={{ marginBottom: 0 }}>
        <TextField id="lanc-descricao" label="Descrição" maxLength={80} value={form.label} onChange={atualiza('label')} />
        <SelectField id="lanc-tipo" label="Tipo" value={form.kind} onChange={atualiza('kind')}>
          {Object.entries(TIPO_LANCAMENTO_LABEL).map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
        </SelectField>
        <TextField id="lanc-valor" label="Valor em reais" inputMode="decimal" value={form.amountText} onChange={atualiza('amountText')} />
        <TextField id="lanc-data" label="Data" type="date" value={form.date} onChange={atualiza('date')} />
        <button type="submit" className="btn" disabled={pendente}>{pendente ? 'Registrando…' : 'Registrar'}</button>
      </div>
    </form>
  );
}
