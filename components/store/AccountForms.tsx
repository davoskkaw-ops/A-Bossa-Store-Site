'use client';

// Formulários de Dados e segurança: nome e troca de senha. Senhas nunca voltam para a tela.
import { useActionState, useState } from 'react';
import { changePasswordAction, updateNameAction, type AccountState } from '@/app/actions/conta';
import { TextField } from './Field';

export function NameForm({ initialName }: { initialName: string }) {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(updateNameAction, {});
  return (
    <form action={formAction} className="panel" aria-labelledby="titulo-nome" noValidate>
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
      <div className="row">
        <button type="submit" className="btn btn--primary" disabled={pending} aria-busy={pending || undefined}>
          {pending ? 'Salvando…' : 'Salvar nome'}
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
    <div className="field">
      <div className="row row--between">
        <label htmlFor={id} className="label">
          {label}
        </label>
        <button
          type="button"
          className="btn btn--ghost btn--small"
          aria-pressed={show}
          onClick={() => setShow((v) => !v)}
        >
          {show ? 'Ocultar senha' : 'Mostrar senha'}
        </button>
      </div>
      <input
        id={id}
        name={name}
        className="input"
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hint ? `${id}-dica` : '', error ? `${id}-erro` : ''].filter(Boolean).join(' ') || undefined}
      />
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
    <form action={formAction} className="panel" aria-labelledby="titulo-senha" noValidate>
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
      <div className="row">
        <button type="submit" className="btn btn--primary" disabled={pending} aria-busy={pending || undefined}>
          {pending ? 'Salvando…' : 'Trocar senha'}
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
