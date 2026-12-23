'use client';

// Preferências de comunicação (C-21): canais, alertas e frequência. Alertas seguem os limites de frequência no servidor.
import { useActionState } from 'react';
import { salvarPreferenciasAction, type AccountState } from '@/app/actions/conta';
import type { CustomerPreferences } from '@/lib/data/types';

export function PreferencesForm({ inicial }: { inicial: CustomerPreferences }) {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(salvarPreferenciasAction, {});
  return (
    <form action={formAction} className="panel" aria-labelledby="titulo-preferencias">
      <h2 id="titulo-preferencias" className="h3">
        Preferências
      </h2>
      <fieldset className="field">
        <legend className="label">Canais para avisos</legend>
        <label className="row">
          <input type="checkbox" name="email" defaultChecked={inicial.canais.email} /> <span>E-mail</span>
        </label>
        <label className="row">
          <input type="checkbox" name="whatsapp" defaultChecked={inicial.canais.whatsapp} /> <span>WhatsApp</span>
        </label>
      </fieldset>
      <fieldset className="field">
        <legend className="label">Alertas</legend>
        <label className="row">
          <input type="checkbox" name="precoBaixou" defaultChecked={inicial.alertas.precoBaixou} /> <span>Preço baixou em peça salva</span>
        </label>
        <label className="row">
          <input type="checkbox" name="reposicao" defaultChecked={inicial.alertas.reposicao} /> <span>Reposição de peça esgotada</span>
        </label>
        <label className="row">
          <input type="checkbox" name="sacolaAbandonada" defaultChecked={inicial.alertas.sacolaAbandonada} /> <span>Lembrete de sacola</span>
        </label>
      </fieldset>
      <div className="field">
        <label htmlFor="pref-frequencia" className="label">
          Frequência máxima dos avisos
        </label>
        <select id="pref-frequencia" name="frequencia" className="input" defaultValue={inicial.frequencia}>
          <option value="semanal">No máximo um por semana</option>
          <option value="mensal">No máximo um por mês</option>
        </select>
      </div>
      <div className="row">
        <button type="submit" className="btn btn--primary" disabled={pending} aria-busy={pending || undefined}>
          {pending ? 'Salvando…' : 'Salvar preferências'}
        </button>
        {state.message ? (
          <p role="status" className={state.ok ? 'hint' : 'field-error'}>
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
