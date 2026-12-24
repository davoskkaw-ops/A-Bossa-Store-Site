'use client';

// Preferências de comunicação (C-21): canais, alertas e frequência. Alertas seguem os limites de frequência no servidor.
import { useActionState } from 'react';
import { salvarPreferenciasAction, type AccountState } from '@/app/actions/conta';
import type { CustomerPreferences } from '@/lib/data/types';
import { SelectField } from './Field';
import { enviarSemLimpar } from './conta-envio';
import styles from './conta.module.css';

export function PreferencesForm({ inicial }: { inicial: CustomerPreferences }) {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(salvarPreferenciasAction, {});
  return (
    <form action={formAction} onSubmit={enviarSemLimpar(formAction)} className={styles.formulario} aria-labelledby="titulo-preferencias">
      <h2 id="titulo-preferencias" className="h3">
        Comunicação e privacidade
      </h2>
      <fieldset className={styles.grupo}>
        <legend>Canais para avisos</legend>
        <label className={styles.marcar}>
          <input type="checkbox" name="email" defaultChecked={inicial.canais.email} /> <span>E-mail</span>
        </label>
        <label className={styles.marcar}>
          <input type="checkbox" name="whatsapp" defaultChecked={inicial.canais.whatsapp} /> <span>WhatsApp</span>
        </label>
      </fieldset>
      <fieldset className={styles.grupo}>
        <legend>Alertas</legend>
        <label className={styles.marcar}>
          <input type="checkbox" name="precoBaixou" defaultChecked={inicial.alertas.precoBaixou} /> <span>Preço baixou em peça salva</span>
        </label>
        <label className={styles.marcar}>
          <input type="checkbox" name="reposicao" defaultChecked={inicial.alertas.reposicao} /> <span>Reposição de peça esgotada</span>
        </label>
        <label className={styles.marcar}>
          <input type="checkbox" name="sacolaAbandonada" defaultChecked={inicial.alertas.sacolaAbandonada} /> <span>Lembrete de sacola</span>
        </label>
      </fieldset>
      <SelectField id="pref-frequencia" name="frequencia" label="Frequência máxima dos avisos" defaultValue={inicial.frequencia}>
        <option value="semanal">No máximo um por semana</option>
        <option value="mensal">No máximo um por mês</option>
      </SelectField>
      <div className={styles.acoes}>
        <button type="submit" className="btn" disabled={pending} aria-busy={pending || undefined}>
          {pending ? 'Salvando…' : 'Salvar preferências'}
        </button>
        {state.message ? (
          <p role="status" className={state.ok ? styles.mensagem : styles.mensagemErro}>
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
