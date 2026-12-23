'use client';

// Entrada e cadastro com useActionState. Erros genéricos no login (não revela se o e-mail existe).
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useState, type FormEvent } from 'react';
import { cadastroAction, loginAction, type AuthState, type CadastroState } from '@/app/actions/auth';
import { codigoTemFormato, normalizarCodigo } from '@/lib/domain/verificacao-email';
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

/**
 * Cadastro em duas etapas. O formulário de dados nunca é desmontado: durante a verificação só fica oculto,
 * então nome, e-mail e senha continuam preenchidos se a pessoa corrigir o e-mail.
 * (Não usa `action` no form: o React limparia os campos depois do envio.)
 */
export function RegisterForm({ next }: { next: string }) {
  const [state, dispatch, pending] = useActionState<CadastroState, FormData>(cadastroAction, {});
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const [codigoErro, setCodigoErro] = useState<string | undefined>();
  const [prazoReenvio, setPrazoReenvio] = useState(0);
  const [agora, setAgora] = useState(0);
  const etapa = state.etapa ?? 'cadastro';

  // O servidor informa quantos segundos faltam para o reenvio; o navegador conta a partir do recebimento.
  useEffect(() => {
    if (state.reenvioEmSegundos === undefined) return;
    setPrazoReenvio(Date.now() + state.reenvioEmSegundos * 1000);
    setAgora(Date.now());
  }, [state]);
  useEffect(() => {
    const id = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const segundosReenvio = Math.max(0, Math.ceil((prazoReenvio - agora) / 1000));

  function enviar(acao: 'cadastro' | 'validar' | 'reenviar' | 'corrigir', fd: FormData) {
    fd.set('acao', acao);
    startTransition(() => dispatch(fd));
  }

  function enviarCadastro(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    const errs = validateCadastro({
      name: String(fd.get('name') ?? ''),
      email: String(fd.get('email') ?? ''),
      password: String(fd.get('password') ?? ''),
    });
    setClientErrors(errs);
    if (Object.keys(errs).length > 0) return;
    enviar('cadastro', fd);
  }

  function confirmarCodigo(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    if (!codigoTemFormato(normalizarCodigo(String(fd.get('codigo') ?? '')))) {
      setCodigoErro('Digite os seis números do código.');
      return;
    }
    setCodigoErro(undefined);
    enviar('validar', fd);
  }

  function acaoDaVerificacao(acao: 'reenviar' | 'corrigir') {
    const fd = new FormData();
    fd.set('verificacaoId', state.verificacaoId ?? '');
    enviar(acao, fd);
  }

  return (
    <>
      <form onSubmit={enviarCadastro} className="stack" aria-label="Criar conta" noValidate hidden={etapa === 'verificar'}>
        <input type="hidden" name="next" value={next} />
        {state.error && etapa === 'cadastro' ? (
          <p className="notice notice--erro" role="alert">
            {state.error}
          </p>
        ) : null}
        <TextField id="cad-nome" name="name" label="Nome completo" autoComplete="name" maxLength={120} error={clientErrors.name} />
        <TextField id="cad-email" name="email" type="email" label="E-mail" autoComplete="email" error={clientErrors.email} />
        <PasswordInput
          id="cad-senha"
          name="password"
          label="Senha"
          autoComplete="new-password"
          hint="Use pelo menos 8 caracteres, com letras e números."
          error={clientErrors.password}
        />
        <p className="hint">
          Enviaremos um código de seis dígitos para confirmar o e-mail. A conta é criada depois da confirmação.
        </p>
        <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-busy={pending || undefined}>
          {pending ? 'Enviando código…' : 'Enviar código'}
        </button>
        <GoogleButton />
        <p>
          Já tem conta? <Link href={`/entrar?next=${encodeURIComponent(next)}`}>Entrar</Link>
        </p>
      </form>

      {etapa === 'verificar' ? (
        <form onSubmit={confirmarCodigo} className="stack" aria-labelledby="verificacao-titulo" noValidate>
          <h2 id="verificacao-titulo" className="h3">
            Confirme seu e-mail
          </h2>
          <input type="hidden" name="verificacaoId" value={state.verificacaoId ?? ''} />
          <input type="hidden" name="next" value={next} />
          {state.codigoSimulado ? (
            <div className="notice notice--alerta" role="status">
              <p>
                <strong>Prévia: envio simulado.</strong> Nenhum e-mail foi enviado. Código de verificação:{' '}
                <strong>{state.codigoSimulado}</strong>
              </p>
            </div>
          ) : (
            <div className="notice notice--alerta" role="status">
              <p>
                <strong>Prévia: envio simulado.</strong> O código não é exibido nesta publicação.
              </p>
            </div>
          )}
          {state.aviso ? (
            <p className="notice notice--ok" role="status">
              {state.aviso}
            </p>
          ) : null}
          {state.error ? (
            <p className="notice notice--erro" role="alert">
              {state.error}
            </p>
          ) : null}
          <p>
            Digite o código de seis dígitos enviado para <strong>{state.email}</strong>. Ele vale por 10 minutos. Não
            compartilhe este código com ninguém.
          </p>
          <TextField
            id="verif-codigo"
            name="codigo"
            label="Código de verificação"
            inputMode="numeric"
            autoComplete="one-time-code"
            spellCheck={false}
            hint="Pode colar o código com espaços ou hífen."
            error={codigoErro}
          />
          <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-busy={pending || undefined}>
            {pending ? 'Confirmando…' : 'Confirmar e criar conta'}
          </button>
          <div className="row row--between">
            <button
              type="button"
              className="btn btn--ghost btn--small"
              disabled={pending || segundosReenvio > 0}
              onClick={() => acaoDaVerificacao('reenviar')}
            >
              {segundosReenvio > 0 ? `Reenviar código em ${segundosReenvio} s` : 'Reenviar código'}
            </button>
            <button type="button" className="btn btn--ghost btn--small" disabled={pending} onClick={() => acaoDaVerificacao('corrigir')}>
              Corrigir e-mail
            </button>
          </div>
        </form>
      ) : null}
    </>
  );
}
