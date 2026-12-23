'use client';

// Entrada e cadastro com useActionState. Erros genéricos no login (não revela se o e-mail existe).
import Link from 'next/link';
import { useActionState, useState, type FormEvent } from 'react';
import { loginAction, registerAction, type AuthState } from '@/app/actions/auth';
import { TextField } from './Field';
import { validateCadastro, validateLogin, type FieldErrors } from './checkout-rules';

function PasswordInput({
  id,
  name,
  label,
  autoComplete,
  error,
  hint,
}: {
  id: string;
  name: string;
  label: string;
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
        <button type="button" className="btn btn--ghost btn--small" aria-pressed={show} onClick={() => setShow((v) => !v)}>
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
        required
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

function GoogleButton() {
  return (
    <div className="stack">
      <button type="button" className="btn btn--block" disabled aria-describedby="google-aviso">
        Continuar com Google
      </button>
      <p id="google-aviso" className="hint">
        Em breve: aguardando conexão do Google.
      </p>
    </div>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(loginAction, {});
  // Validação no navegador para feedback imediato. O servidor valida de novo ao enviar.
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const emailDefault = state.fields?.email ?? '';

  function onSubmit(ev: FormEvent<HTMLFormElement>) {
    const fd = new FormData(ev.currentTarget);
    const errs = validateLogin({ email: String(fd.get('email') ?? ''), password: String(fd.get('password') ?? '') });
    setClientErrors(errs);
    if (Object.keys(errs).length > 0) ev.preventDefault();
  }

  return (
    <form action={formAction} onSubmit={onSubmit} className="stack" aria-label="Entrar" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error ? (
        <p className="notice notice--erro" role="alert">
          {state.error}
        </p>
      ) : null}
      <TextField
        id="login-email"
        name="email"
        type="email"
        label="E-mail"
        autoComplete="email"
        defaultValue={emailDefault}
        error={clientErrors.email}
      />
      <PasswordInput id="login-senha" name="password" label="Senha" autoComplete="current-password" error={clientErrors.password} />
      <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-busy={pending || undefined}>
        {pending ? 'Entrando…' : 'Entrar'}
      </button>
      <p className="hint">
        <Link href="/ajuda">Esqueci minha senha</Link>. A recuperação automática ainda não está disponível (pendência).
      </p>
      <GoogleButton />
      <p>
        Ainda não tem conta? <Link href={`/cadastro?next=${encodeURIComponent(next)}`}>Criar conta</Link>
      </p>
    </form>
  );
}

export function RegisterForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(registerAction, {});
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});

  function onSubmit(ev: FormEvent<HTMLFormElement>) {
    const fd = new FormData(ev.currentTarget);
    const errs = validateCadastro({
      name: String(fd.get('name') ?? ''),
      email: String(fd.get('email') ?? ''),
      password: String(fd.get('password') ?? ''),
    });
    setClientErrors(errs);
    if (Object.keys(errs).length > 0) ev.preventDefault();
  }

  return (
    <form action={formAction} onSubmit={onSubmit} className="stack" aria-label="Criar conta" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error ? (
        <p className="notice notice--erro" role="alert">
          {state.error}
        </p>
      ) : null}
      <TextField
        id="cad-nome"
        name="name"
        label="Nome completo"
        autoComplete="name"
        maxLength={120}
        defaultValue={state.fields?.name ?? ''}
        error={clientErrors.name}
      />
      <TextField
        id="cad-email"
        name="email"
        type="email"
        label="E-mail"
        autoComplete="email"
        defaultValue={state.fields?.email ?? ''}
        error={clientErrors.email}
      />
      <PasswordInput
        id="cad-senha"
        name="password"
        label="Senha"
        autoComplete="new-password"
        hint="Use pelo menos 8 caracteres, com letras e números."
        error={clientErrors.password}
      />
      <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-busy={pending || undefined}>
        {pending ? 'Criando conta…' : 'Criar conta'}
      </button>
      <p className="hint">
        Pendência: a confirmação do e-mail com código de seis dígitos ainda não está ligada nesta prévia.
      </p>
      <GoogleButton />
      <p>
        Já tem conta? <Link href={`/entrar?next=${encodeURIComponent(next)}`}>Entrar</Link>
      </p>
    </form>
  );
}
