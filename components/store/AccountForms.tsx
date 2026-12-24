'use client';

// Formulários de Dados e segurança: nome e troca de senha. Senhas nunca voltam para a tela.
import { useActionState, useState } from 'react';
import { changePasswordAction, updateNameAction, type AccountState } from '@/app/actions/conta';
import { TextField } from './Field';
import { enviarSemLimpar, primeiroEnvio } from './conta-envio';
import styles from './conta.module.css';

export function NameForm({ initialName }: { initialName: string }) {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(updateNameAction, {});
  return (
    <form action={formAction} onSubmit={enviarSemLimpar(formAction)} className={styles.formulario} aria-labelledby="titulo-nome" noValidate>
      <h2 id="titulo-nome" className="h3">
        Nome
      </h2>
      <TextField
        id="conta-nome"
        name="name"
        label="Nome completo"
        autoComplete="name"
        maxLength={120}
        defaultValue={state.values?.name ?? initialName}
        error={state.errors?.name}
      />
      <div className={styles.acoes}>
        <button type="submit" className="btn btn--primary" disabled={pending} aria-busy={pending || undefined}>
          {pending ? 'Salvando…' : 'Salvar nome'}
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

/** Senha com o rótulo dentro do campo e o botão de mostrar ou ocultar à direita, dentro do mesmo campo. */
function PasswordField({
  id,
  label,
  name,
  autoComplete,
  error,
  hint,
}: {
  id: string;
  label: string;
  name: string;
  autoComplete: string;
  error?: string;
  hint?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className={`field field--flutua ${styles.senha}`}>
      <input
        id={id}
        name={name}
        className="input"
        type={show ? 'text' : 'password'}
        placeholder=" "
        autoComplete={autoComplete}
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hint ? `${id}-dica` : '', error ? `${id}-erro` : ''].filter(Boolean).join(' ') || undefined}
      />
      <label htmlFor={id} className="label">
        {label}
      </label>
      <button
        type="button"
        className={styles.senhaBotao}
        aria-label={`${show ? 'Ocultar' : 'Mostrar'} ${label.toLowerCase()}`}
        aria-controls={id}
        onClick={() => setShow((v) => !v)}
      >
        {show ? 'Ocultar' : 'Mostrar'}
      </button>
      {hint ? (
        <p id={`${id}-dica`} className="hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-erro`} className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function PasswordForm() {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(changePasswordAction, {});
  return (
    <form action={formAction} onSubmit={primeiroEnvio} className={styles.formulario} aria-labelledby="titulo-senha" noValidate>
      <h2 id="titulo-senha" className="h3">
        Trocar senha
      </h2>
      <PasswordField
        id="senha-atual"
        name="atual"
        label="Senha atual"
        autoComplete="current-password"
        error={state.errors?.atual}
      />
      <PasswordField
        id="senha-nova"
        name="nova"
        label="Nova senha"
        autoComplete="new-password"
        hint="Use pelo menos 8 caracteres, com letras e números."
        error={state.errors?.nova}
      />
      <PasswordField
        id="senha-confirma"
        name="confirma"
        label="Confirmar nova senha"
        autoComplete="new-password"
        error={state.errors?.confirma}
      />
      <div className={styles.acoes}>
        <button type="submit" className="btn" disabled={pending} aria-busy={pending || undefined}>
          {pending ? 'Salvando…' : 'Trocar senha'}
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
