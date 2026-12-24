'use client';

// Entrar e criar conta, na composição do modelo A do guia (página 12): título centralizado em serifa,
// "Continuar com Google", separador "ou", campos com o rótulo dentro, um botão principal e o link para a outra tela.
// O login responde com erro genérico (não revela se o e-mail existe). O cadastro confirma o e-mail por código de
// seis dígitos, e a recuperação de senha usa o mesmo código; as regras (validade, tentativas, reenvio) ficam no servidor.
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { cadastroAction, loginAction, recuperarAction, type AuthState, type CadastroState, type RecuperarState } from '@/app/actions/auth';
import { checkPasswordPolicy } from '@/lib/domain/validation';
import { CODIGO_TAMANHO, CODIGO_VALIDADE_MS, codigoTemFormato, normalizarCodigo } from '@/lib/domain/verificacao-email';
import { TextField } from './Field';
import { validateCadastro, validateLogin, type FieldErrors } from './checkout-rules';
import styles from './acesso.module.css';

/** Quem chega do checkout volta para ele depois de entrar: a frase avisa que a sacola não se perde. */
function vemDaCompra(next: string): boolean {
  return next.startsWith('/checkout');
}

/** "482619" vira "482 619", como o código aparece no e-mail. */
function emGrupos(codigo: string): string {
  return codigo.replace(/^(\d{3})(\d+)$/, '$1 $2');
}

/** Contagem no botão: segundos no intervalo comum e minutos na espera depois de muitos erros. */
function rotuloReenvio(segundos: number): string {
  if (segundos <= 0) return 'Reenviar código';
  return segundos <= 60 ? `Reenviar código em ${segundos} s` : `Reenviar código em ${Math.ceil(segundos / 60)} min`;
}

function IconeOlho({ riscado }: { riscado: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M2.6 12C4.6 8.3 8.1 6 12 6s7.4 2.3 9.4 6c-2 3.7-5.5 6-9.4 6s-7.4-2.3-9.4-6z" />
      <circle cx="12" cy="12" r="2.9" />
      {riscado ? <path d="M4.5 4.5l15 15" /> : null}
    </svg>
  );
}

/** Senha com o rótulo dentro do campo e o botão de mostrar ou ocultar à direita, dentro do mesmo campo. */
export function CampoSenha({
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
  const [visivel, setVisivel] = useState(false);
  // A dica aparece quando a pessoa chega ao campo e fica na tela dali em diante (nada salta ao sair dele).
  const [tocado, setTocado] = useState(false);
  const descricao = [hint ? `${id}-dica` : '', error ? `${id}-erro` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field field--flutua ${styles.senha}`}>
      <input
        id={id}
        name={name}
        className={`input ${styles.senhaEntrada}`}
        type={visivel ? 'text' : 'password'}
        placeholder=" "
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        onFocus={() => setTocado(true)}
        aria-invalid={error ? true : undefined}
        aria-describedby={descricao}
      />
      <label htmlFor={id} className="label">
        {label}
      </label>
      <button
        type="button"
        className={styles.olho}
        aria-label="Mostrar senha"
        aria-pressed={visivel}
        aria-controls={id}
        onClick={() => setVisivel((v) => !v)}
      >
        <IconeOlho riscado={visivel} />
      </button>
      {hint ? (
        <p id={`${id}-dica`} className="hint" hidden={!tocado && !error}>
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

function LogoGoogle() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/**
 * "Continuar com Google" na posição do guia. A entrada pelo Google ainda não está ligada à loja:
 * o botão aparece indisponível e a linha abaixo diz isso, sem prometer data.
 */
function BotaoGoogle({ id }: { id: string }) {
  return (
    <div className={styles.google}>
      <button type="button" className={styles.googleBotao} disabled aria-describedby={`${id}-aviso`}>
        <LogoGoogle />
        <span>Continuar com Google</span>
      </button>
      <p id={`${id}-aviso`} className={styles.googleAviso}>
        Entrada com Google indisponível no momento.
      </p>
    </div>
  );
}

function Separador() {
  return <p className={styles.ou}>ou</p>;
}

export function LoginForm({ next, aviso }: { next: string; aviso?: string }) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(loginAction, {});
  // Validação no navegador para feedback imediato. O servidor valida de novo ao enviar.
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const emailDefault = state.fields?.email ?? '';
  const destino = encodeURIComponent(next);

  function onSubmit(ev: FormEvent<HTMLFormElement>) {
    const fd = new FormData(ev.currentTarget);
    const errs = validateLogin({ email: String(fd.get('email') ?? ''), password: String(fd.get('password') ?? '') });
    setClientErrors(errs);
    if (Object.keys(errs).length > 0) ev.preventDefault();
  }

  return (
    <section className={styles.tela} aria-labelledby="entrar-titulo">
      <div className={styles.coluna}>
        <h1 id="entrar-titulo" className={`h1 ${styles.titulo}`}>
          Entrar
        </h1>
        {vemDaCompra(next) ? (
          <p className={styles.apoio}>Entre para finalizar a compra. Sua sacola continua guardada.</p>
        ) : null}
        <div className={styles.corpo}>
          <BotaoGoogle id="entrar-google" />
          <Separador />
          <form action={formAction} onSubmit={onSubmit} aria-labelledby="entrar-titulo" noValidate>
            <input type="hidden" name="next" value={next} />
            {state.error || aviso ? (
              <p className={`notice notice--erro ${styles.erroGeral}`} role="alert">
                {state.error ?? aviso}
              </p>
            ) : null}
            <TextField
              id="login-email"
              name="email"
              type="email"
              label="E-mail"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={emailDefault}
              error={clientErrors.email}
            />
            <CampoSenha
              id="login-senha"
              name="password"
              label="Senha"
              autoComplete="current-password"
              error={clientErrors.password}
            />
            <button
              type="submit"
              className={`btn btn--primary btn--block ${styles.enviar}`}
              disabled={pending}
              aria-busy={pending || undefined}
            >
              {pending ? 'Entrando…' : 'Entrar'}
            </button>
          </form>
          <p className={styles.troca}>
            Ainda não tem conta? <Link href={`/cadastro?next=${destino}`}>Criar conta</Link>
          </p>
          <p className={styles.secundario}>
            <Link href={`/recuperar?next=${destino}`}>Esqueci minha senha</Link>
          </p>
        </div>
      </div>
    </section>
  );
}

type AcaoRecuperar = 'pedir' | 'redefinir' | 'reenviar' | 'corrigir';

/**
 * Recuperar acesso, na mesma composição, em duas etapas: o e-mail da conta e, depois, o código de seis dígitos com a
 * nova senha. O pedido responde do mesmo jeito com ou sem conta; as regras do código ficam no servidor.
 * O formulário do e-mail nunca é desmontado, então o e-mail continua preenchido se a pessoa voltar para trocá-lo.
 * (Não usa `action` no form: o React limparia os campos depois do envio.)
 */
export function RecoverForm({ next, emailDeAtendimento }: { next: string; /** O que a gestão publicou. Vazio = a frase não aparece. */ emailDeAtendimento: string }) {
  const [state, dispatch, pending] = useActionState<RecuperarState, FormData>(recuperarAction, {});
  const [emailErro, setEmailErro] = useState<string | undefined>();
  const [senhaErro, setSenhaErro] = useState<string | undefined>();
  const [codigo, setCodigo] = useState('');
  const [codigoErro, setCodigoErro] = useState<string | undefined>();
  // A recusa do servidor vale para o código enviado: some quando a pessoa começa a digitar outro.
  const [codigoMexido, setCodigoMexido] = useState(false);
  const [prazoReenvio, setPrazoReenvio] = useState(0);
  const [agora, setAgora] = useState(0);
  const codigoRef = useRef<HTMLInputElement>(null);
  const ultimaAcao = useRef<AcaoRecuperar>('pedir');
  const passouPeloCodigo = useRef(false);
  const etapa = state.etapa ?? 'pedir';
  const validadeMinutos = Math.round(CODIGO_VALIDADE_MS / 60000);

  // O servidor informa quantos segundos faltam para o reenvio; o navegador conta a partir do recebimento.
  useEffect(() => {
    if (state.reenvioEmSegundos === undefined) return;
    setPrazoReenvio(Date.now() + state.reenvioEmSegundos * 1000);
    setAgora(Date.now());
  }, [state]);
  useEffect(() => {
    if (prazoReenvio <= Date.now()) return;
    const id = window.setInterval(() => {
      const instante = Date.now();
      setAgora(instante);
      if (instante >= prazoReenvio) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [prazoReenvio]);
  const segundosReenvio = Math.max(0, Math.ceil((prazoReenvio - agora) / 1000));

  // A cada resposta do servidor na segunda etapa, o foco vai para onde a pessoa precisa agir: a senha, se o erro
  // for dela (o código digitado fica); senão o código, com as casas vazias quando ele é novo ou foi recusado.
  useEffect(() => {
    if (state.etapa !== 'redefinir') return;
    setCodigoMexido(false);
    if (state.campo === 'password') {
      document.getElementById('rec-senha')?.focus();
      return;
    }
    if (!(ultimaAcao.current === 'reenviar' && state.error)) setCodigo('');
    codigoRef.current?.focus();
  }, [state]);

  // Ao voltar para trocar o e-mail, ou quando o pedido é recusado, o foco vai para o campo do e-mail.
  useEffect(() => {
    if (state.etapa === 'redefinir') {
      passouPeloCodigo.current = true;
      return;
    }
    if (passouPeloCodigo.current || state.error) document.getElementById('rec-email')?.focus();
  }, [state]);

  function enviar(acao: AcaoRecuperar, fd: FormData) {
    ultimaAcao.current = acao;
    fd.set('acao', acao);
    startTransition(() => dispatch(fd));
  }

  function pedirCodigo(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    // Mesma regra de e-mail da entrada (a senha aqui é só para satisfazer a função; não existe neste formulário).
    const falha = validateLogin({ email: String(fd.get('email') ?? '').trim(), password: '-' }).email;
    setEmailErro(falha);
    if (falha) {
      document.getElementById('rec-email')?.focus();
      return;
    }
    enviar('pedir', fd);
  }

  function salvarSenha(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    if (!codigoTemFormato(normalizarCodigo(String(fd.get('codigo') ?? '')))) {
      setCodigoErro('Digite os seis números do código.');
      codigoRef.current?.focus();
      return;
    }
    setCodigoErro(undefined);
    const senha = checkPasswordPolicy(String(fd.get('password') ?? ''));
    setSenhaErro(senha.ok ? undefined : (senha.message ?? 'Senha inválida.'));
    if (!senha.ok) {
      document.getElementById('rec-senha')?.focus();
      return;
    }
    enviar('redefinir', fd);
  }

  function acaoDoCodigo(acao: 'reenviar' | 'corrigir') {
    const fd = new FormData();
    fd.set('verificacaoId', state.verificacaoId ?? '');
    setCodigoErro(undefined);
    setSenhaErro(undefined);
    enviar(acao, fd);
  }

  const erroDoEmail = emailErro ?? (etapa === 'pedir' && state.campo === 'email' ? state.error : undefined);
  const erroDoPedido = etapa === 'pedir' && state.error && state.campo !== 'email' ? state.error : undefined;
  const erroDoCodigo = codigoErro ?? (!codigoMexido && state.campo !== 'password' ? state.error : undefined);
  const erroDaSenha = senhaErro ?? (state.campo === 'password' ? state.error : undefined);

  return (
    <section className={styles.tela} aria-labelledby={etapa === 'redefinir' ? 'nova-senha-titulo' : 'recuperar-titulo'}>
      <div className={styles.coluna}>
        <div className={styles.etapa} hidden={etapa === 'redefinir'}>
          <h1 id="recuperar-titulo" className={`h1 ${styles.titulo}`}>
            Recuperar acesso
          </h1>
          <p className={styles.apoio}>Informe o e-mail da conta. Enviamos um código para você criar uma nova senha.</p>
          <div className={styles.corpo}>
            <form onSubmit={pedirCodigo} aria-labelledby="recuperar-titulo" noValidate>
              {erroDoPedido ? (
                <p className={`notice notice--erro ${styles.erroGeral}`} role="alert">
                  {erroDoPedido}
                </p>
              ) : null}
              <TextField
                id="rec-email"
                name="email"
                type="email"
                label="E-mail"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                error={erroDoEmail}
              />
              <button
                type="submit"
                className={`btn btn--primary btn--block ${styles.enviar}`}
                disabled={pending}
                aria-busy={pending || undefined}
              >
                {pending && etapa === 'pedir' ? 'Enviando código…' : 'Enviar código'}
              </button>
            </form>
            {emailDeAtendimento ? (
              <p className={styles.nota}>
                Não lembra o e-mail da conta? Escreva para{' '}
                <a className={styles.contato} href={`mailto:${emailDeAtendimento}`}>
                  {emailDeAtendimento}
                </a>
              </p>
            ) : null}
            <p className={styles.troca}>
              Lembrou a senha? <Link href={`/entrar?next=${encodeURIComponent(next)}`}>Entrar</Link>
            </p>
          </div>
        </div>

        {etapa === 'redefinir' ? (
          <div className={styles.etapa}>
            <h1 id="nova-senha-titulo" className={`h1 ${styles.titulo}`}>
              Crie uma nova senha
            </h1>
            <p id="nova-senha-destino" className={styles.apoio}>
              Se houver uma conta com <strong>{state.email}</strong>, o código de seis dígitos chega nesse e-mail.
            </p>
            {state.codigoSimulado ? (
              <p className={`notice ${styles.previa}`} role="status">
                Nesta prévia, nenhum e-mail é enviado. Use o código <strong>{emGrupos(state.codigoSimulado)}</strong>.
              </p>
            ) : (
              <p className={`notice ${styles.previa}`} role="status">
                Nesta prévia, nenhum e-mail é enviado e o código não aparece na tela.
              </p>
            )}
            <form onSubmit={salvarSenha} aria-labelledby="nova-senha-titulo" noValidate>
              <input type="hidden" name="verificacaoId" value={state.verificacaoId ?? ''} />
              <input type="hidden" name="next" value={next} />
              <CampoCodigo
                id="rec-codigo"
                valor={codigo}
                aoMudar={(valor) => {
                  setCodigo(valor);
                  setCodigoMexido(true);
                  if (codigoErro) setCodigoErro(undefined);
                }}
                erro={erroDoCodigo}
                descritoPor="nova-senha-destino nova-senha-nota"
                entradaRef={codigoRef}
              />
              <p id="nova-senha-nota" className={styles.nota}>
                O código vale por {validadeMinutos} minutos. Não compartilhe com ninguém.
              </p>
              <div className={styles.senhaNova}>
                <CampoSenha
                  id="rec-senha"
                  name="password"
                  label="Nova senha"
                  autoComplete="new-password"
                  hint="Use pelo menos 8 caracteres, com letras e números."
                  error={erroDaSenha}
                />
              </div>
              {state.aviso ? (
                <p className={styles.aviso} role="status">
                  {state.aviso}
                </p>
              ) : null}
              <button
                type="submit"
                className={`btn btn--primary btn--block ${styles.enviarCodigo}`}
                disabled={pending}
                aria-busy={pending || undefined}
              >
                {pending && ultimaAcao.current === 'redefinir' ? 'Salvando…' : 'Salvar nova senha'}
              </button>
            </form>
            <div className={styles.acoes}>
              <button
                type="button"
                className={styles.textoBotao}
                disabled={pending || segundosReenvio > 0}
                onClick={() => acaoDoCodigo('reenviar')}
              >
                {rotuloReenvio(segundosReenvio)}
              </button>
              <button type="button" className={styles.textoBotao} disabled={pending} onClick={() => acaoDoCodigo('corrigir')}>
                Usar outro e-mail
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/**
 * Código de seis dígitos. Um único campo de verdade (aceita colagem com espaços ou hífen, teclado numérico e o
 * preenchimento automático do aparelho) fica sobre seis casas que mostram os números e a posição do foco.
 */
export function CampoCodigo({
  id,
  valor,
  aoMudar,
  erro,
  descritoPor,
  entradaRef,
}: {
  id: string;
  valor: string;
  aoMudar: (valor: string) => void;
  erro?: string;
  descritoPor: string;
  entradaRef: RefObject<HTMLInputElement | null>;
}) {
  const [focado, setFocado] = useState(false);
  const ativa = Math.min(valor.length, CODIGO_TAMANHO - 1);
  return (
    <div className={styles.codigo} data-erro={erro ? 'true' : undefined}>
      <label htmlFor={id} className="sr-only">
        Código de verificação
      </label>
      <div className={styles.caixas} aria-hidden="true">
        {Array.from({ length: CODIGO_TAMANHO }, (_, i) => (
          <span key={i} className={styles.caixa} data-ativa={focado && i === ativa ? 'true' : undefined}>
            {valor[i] ?? ''}
          </span>
        ))}
      </div>
      <input
        ref={entradaRef}
        id={id}
        name="codigo"
        className={styles.codigoEntrada}
        value={valor}
        onChange={(ev) => aoMudar(normalizarCodigo(ev.target.value).slice(0, CODIGO_TAMANHO))}
        onFocus={(ev) => {
          setFocado(true);
          // O que se digita entra sempre no fim, na casa em destaque.
          const fim = ev.currentTarget.value.length;
          ev.currentTarget.setSelectionRange(fim, fim);
        }}
        onBlur={() => setFocado(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={erro ? true : undefined}
        aria-describedby={[descritoPor, erro ? `${id}-erro` : ''].filter(Boolean).join(' ')}
      />
      {erro ? (
        <p id={`${id}-erro`} className="field-error" role="alert">
          {erro}
        </p>
      ) : null}
    </div>
  );
}

type AcaoCadastro = 'cadastro' | 'validar' | 'reenviar' | 'corrigir';

/**
 * Cadastro em duas etapas. O formulário de dados nunca é desmontado: durante a verificação só fica oculto,
 * então nome, e-mail e senha continuam preenchidos se a pessoa corrigir o e-mail.
 * (Não usa `action` no form: o React limparia os campos depois do envio.)
 */
export function RegisterForm({ next }: { next: string }) {
  const [state, dispatch, pending] = useActionState<CadastroState, FormData>(cadastroAction, {});
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const [codigo, setCodigo] = useState('');
  const [codigoErro, setCodigoErro] = useState<string | undefined>();
  // A recusa do servidor vale para o código enviado: some quando a pessoa começa a digitar outro.
  const [codigoMexido, setCodigoMexido] = useState(false);
  const [prazoReenvio, setPrazoReenvio] = useState(0);
  const [agora, setAgora] = useState(0);
  const codigoRef = useRef<HTMLInputElement>(null);
  const ultimaAcao = useRef<AcaoCadastro>('cadastro');
  const passouPelaVerificacao = useRef(false);
  const etapa = state.etapa ?? 'cadastro';
  const destino = encodeURIComponent(next);
  const validadeMinutos = Math.round(CODIGO_VALIDADE_MS / 60000);

  // O servidor informa quantos segundos faltam para o reenvio; o navegador conta a partir do recebimento.
  useEffect(() => {
    if (state.reenvioEmSegundos === undefined) return;
    setPrazoReenvio(Date.now() + state.reenvioEmSegundos * 1000);
    setAgora(Date.now());
  }, [state]);
  useEffect(() => {
    if (prazoReenvio <= Date.now()) return;
    const id = window.setInterval(() => {
      const instante = Date.now();
      setAgora(instante);
      if (instante >= prazoReenvio) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [prazoReenvio]);
  const segundosReenvio = Math.max(0, Math.ceil((prazoReenvio - agora) / 1000));

  // A cada resposta do servidor na verificação, o foco vai para o código. Código novo (primeiro envio ou reenvio)
  // e tentativa recusada recomeçam com as casas vazias; um reenvio recusado mantém o que já foi digitado.
  useEffect(() => {
    if (state.etapa !== 'verificar') return;
    setCodigoMexido(false);
    if (!(ultimaAcao.current === 'reenviar' && state.error)) setCodigo('');
    codigoRef.current?.focus();
  }, [state]);

  // Ao voltar para corrigir o e-mail, o foco vai para o campo do e-mail.
  useEffect(() => {
    if (etapa === 'verificar') {
      passouPelaVerificacao.current = true;
      return;
    }
    if (passouPelaVerificacao.current) document.getElementById('cad-email')?.focus();
  }, [etapa]);

  function enviar(acao: AcaoCadastro, fd: FormData) {
    ultimaAcao.current = acao;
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
      codigoRef.current?.focus();
      return;
    }
    setCodigoErro(undefined);
    enviar('validar', fd);
  }

  function acaoDaVerificacao(acao: 'reenviar' | 'corrigir') {
    const fd = new FormData();
    fd.set('verificacaoId', state.verificacaoId ?? '');
    setCodigoErro(undefined);
    enviar(acao, fd);
  }

  return (
    <section className={styles.tela} aria-labelledby={etapa === 'verificar' ? 'verificacao-titulo' : 'cadastro-titulo'}>
      <div className={styles.coluna}>
        <div className={styles.etapa} hidden={etapa === 'verificar'}>
          <h1 id="cadastro-titulo" className={`h1 ${styles.titulo}`}>
            Criar conta
          </h1>
          {vemDaCompra(next) ? (
            <p className={styles.apoio}>Crie sua conta para finalizar a compra. Sua sacola continua guardada.</p>
          ) : null}
          <div className={styles.corpo}>
            <BotaoGoogle id="cadastro-google" />
            <Separador />
            <form onSubmit={enviarCadastro} aria-labelledby="cadastro-titulo" noValidate>
              <input type="hidden" name="next" value={next} />
              {state.error && etapa === 'cadastro' ? (
                <p className={`notice notice--erro ${styles.erroGeral}`} role="alert">
                  {state.error}
                </p>
              ) : null}
              <TextField
                id="cad-nome"
                name="name"
                label="Nome completo"
                autoComplete="name"
                autoCapitalize="words"
                maxLength={120}
                error={clientErrors.name}
              />
              <TextField
                id="cad-email"
                name="email"
                type="email"
                label="E-mail"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                error={clientErrors.email}
              />
              <CampoSenha
                id="cad-senha"
                name="password"
                label="Senha"
                autoComplete="new-password"
                hint="Use pelo menos 8 caracteres, com letras e números."
                error={clientErrors.password}
              />
              <button
                type="submit"
                className={`btn btn--primary btn--block ${styles.enviar}`}
                disabled={pending}
                aria-busy={pending || undefined}
              >
                {pending && etapa === 'cadastro' ? 'Enviando código…' : 'Criar conta'}
              </button>
            </form>
            <p className={styles.troca}>
              Já tem conta? <Link href={`/entrar?next=${destino}`}>Entrar</Link>
            </p>
          </div>
        </div>

        {etapa === 'verificar' ? (
          <div className={styles.etapa}>
            <h1 id="verificacao-titulo" className={`h1 ${styles.titulo}`}>
              Confirme seu e-mail
            </h1>
            <p id="verificacao-destino" className={styles.apoio}>
              Digite o código de seis dígitos que enviamos para <strong>{state.email}</strong>.
            </p>
            {state.codigoSimulado ? (
              <p className={`notice ${styles.previa}`} role="status">
                Nesta prévia, nenhum e-mail é enviado. Use o código <strong>{emGrupos(state.codigoSimulado)}</strong>.
              </p>
            ) : (
              <p className={`notice ${styles.previa}`} role="status">
                Nesta prévia, nenhum e-mail é enviado e o código não aparece na tela.
              </p>
            )}
            <form onSubmit={confirmarCodigo} aria-labelledby="verificacao-titulo" noValidate>
              <input type="hidden" name="verificacaoId" value={state.verificacaoId ?? ''} />
              <input type="hidden" name="next" value={next} />
              <CampoCodigo
                id="verif-codigo"
                valor={codigo}
                aoMudar={(valor) => {
                  setCodigo(valor);
                  setCodigoMexido(true);
                  if (codigoErro) setCodigoErro(undefined);
                }}
                erro={codigoErro ?? (codigoMexido ? undefined : state.error)}
                descritoPor="verificacao-destino verificacao-nota"
                entradaRef={codigoRef}
              />
              <p id="verificacao-nota" className={styles.nota}>
                O código vale por {validadeMinutos} minutos. Não compartilhe com ninguém.
              </p>
              {state.aviso ? (
                <p className={styles.aviso} role="status">
                  {state.aviso}
                </p>
              ) : null}
              <button
                type="submit"
                className={`btn btn--primary btn--block ${styles.enviarCodigo}`}
                disabled={pending}
                aria-busy={pending || undefined}
              >
                {pending && ultimaAcao.current === 'validar' ? 'Confirmando…' : 'Confirmar e criar conta'}
              </button>
            </form>
            <div className={styles.acoes}>
              <button
                type="button"
                className={styles.textoBotao}
                disabled={pending || segundosReenvio > 0}
                onClick={() => acaoDaVerificacao('reenviar')}
              >
                {rotuloReenvio(segundosReenvio)}
              </button>
              <button
                type="button"
                className={styles.textoBotao}
                disabled={pending}
                onClick={() => acaoDaVerificacao('corrigir')}
              >
                Corrigir e-mail
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
