'use client';

// Verificação em duas etapas das contas internas, na composição das telas de código de seis dígitos: ligar com o
// aplicativo autenticador, guardar os códigos de recuperação, trocar de aparelho e desligar (só na demonstração).
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { verificacaoAction, type VerificacaoState } from '@/app/actions/acesso';
import { logoutAction, segundoPassoAction, type SegundoPassoState } from '@/app/actions/auth';
import { TextField } from './Field';
import { CampoCodigo, CampoSenha } from './AuthForms';
import styles from './acesso.module.css';

/** Resposta do servidor que o campo do segundo fator precisa conhecer. */
interface RespostaDoCodigo {
  error?: string;
  campo?: 'senha' | 'codigo';
}

const DIA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric' });

/**
 * Código de seis dígitos do aplicativo ou, se a pessoa pedir, um código de recuperação. A cada recusa o campo volta
 * vazio e com o foco; quando o erro é da senha, o que foi digitado aqui continua.
 */
function CampoSegundoFator({
  id,
  resposta,
  descritoPor,
  soAplicativo,
  aoTrocarTipo,
  children,
}: {
  id: string;
  resposta: RespostaDoCodigo;
  descritoPor: string;
  soAplicativo?: boolean;
  /** Avisa a tela qual código está sendo pedido, para os textos em volta falarem dele. */
  aoTrocarTipo?: (recuperacao: boolean) => void;
  /** O que fica entre o campo e a troca de tipo de código: a nota e o botão de enviar. */
  children: ReactNode;
}) {
  const [recuperacao, setRecuperacao] = useState(false);
  const [valor, setValor] = useState('');
  const [mexido, setMexido] = useState(false);
  const codigoRef = useRef<HTMLInputElement>(null);
  const erro = mexido || resposta.campo === 'senha' ? undefined : resposta.error;

  useEffect(() => {
    if (!resposta.error) return;
    setMexido(false);
    if (resposta.campo === 'senha') return;
    setValor('');
    (codigoRef.current ?? document.getElementById(`${id}-recuperacao`))?.focus();
  }, [resposta, id]);

  function alternar() {
    setRecuperacao(!recuperacao);
    aoTrocarTipo?.(!recuperacao);
    setValor('');
    setMexido(true);
  }
  function mudar(novo: string) {
    setValor(novo);
    setMexido(true);
  }

  return (
    <>
      {recuperacao ? (
        <div className={styles.recuperacao}>
          <TextField
            id={`${id}-recuperacao`}
            name="recuperacao"
            label="Código de recuperação"
            hint="São dez letras e números, como ABCDE-FGH23. Cada código vale uma vez."
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={20}
            autoFocus
            value={valor}
            onChange={(ev) => mudar(ev.target.value)}
            error={erro}
          />
        </div>
      ) : (
        <CampoCodigo id={id} valor={valor} aoMudar={mudar} erro={erro} descritoPor={descritoPor} entradaRef={codigoRef} />
      )}
      {children}
      {soAplicativo ? null : (
        <div className={styles.acoes}>
          <button type="button" className={styles.textoBotao} onClick={alternar}>
            {recuperacao ? 'Usar o código do aplicativo' : 'Usar um código de recuperação'}
          </button>
        </div>
      )}
    </>
  );
}

/** Segundo passo da entrada, na composição de "Confirme seu e-mail". A senha já conferiu; a sessão só nasce aqui. */
export function SegundoPasso({ next }: { next: string }) {
  const [state, dispatch, pending] = useActionState<SegundoPassoState, FormData>(segundoPassoAction, {});
  const [recuperacao, setRecuperacao] = useState(false);

  function enviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    startTransition(() => dispatch(fd));
  }

  return (
    <section className={styles.tela} aria-labelledby="passo2-titulo">
      <div className={styles.coluna}>
        <h1 id="passo2-titulo" className={`h1 ${styles.titulo}`}>
          Confirme a entrada
        </h1>
        <p id="passo2-apoio" className={styles.apoio}>
          {recuperacao
            ? 'Digite um dos códigos de recuperação que você guardou ao ligar a verificação. Ele entra no lugar do aplicativo.'
            : 'Digite o código de seis dígitos do seu aplicativo autenticador.'}
        </p>
        <form onSubmit={enviar} aria-labelledby="passo2-titulo" noValidate>
          <input type="hidden" name="next" value={next} />
          <CampoSegundoFator id="passo2-codigo" resposta={state} descritoPor="passo2-apoio passo2-nota" aoTrocarTipo={setRecuperacao}>
            <p id="passo2-nota" className={styles.nota}>
              {recuperacao
                ? 'Depois da entrada, este código deixa de valer. Não compartilhe com ninguém.'
                : 'O código do aplicativo muda a cada 30 segundos. Não compartilhe com ninguém.'}
            </p>
            <button
              type="submit"
              className={`btn btn--primary btn--block ${styles.enviarCodigo}`}
              disabled={pending}
              aria-busy={pending || undefined}
            >
              {pending ? 'Conferindo…' : 'Entrar'}
            </button>
          </CampoSegundoFator>
        </form>
        <div className={styles.acoes}>
          <Link href={`/entrar?next=${encodeURIComponent(next)}`} className={styles.textoBotao}>
            Entrar com outra conta
          </Link>
        </div>
      </div>
    </section>
  );
}

type Tarefa = 'trocar' | 'codigos' | 'desligar';

const TAREFAS: Record<Tarefa, { titulo: string; apoio: string; botao: string; enviando: string }> = {
  trocar: {
    titulo: 'Trocar o aplicativo autenticador',
    apoio: 'Confirme sua senha e um código. O aplicativo atual continua valendo até você confirmar o novo.',
    botao: 'Continuar',
    enviando: 'Conferindo…',
  },
  codigos: {
    titulo: 'Gerar novos códigos de recuperação',
    apoio: 'Digite o código do aplicativo. Os códigos de recuperação antigos deixam de valer.',
    botao: 'Gerar novos códigos',
    enviando: 'Gerando…',
  },
  desligar: {
    titulo: 'Desligar a verificação',
    apoio: 'Confirme sua senha e um código. A conta volta a entrar só com a senha.',
    botao: 'Desligar',
    enviando: 'Desligando…',
  },
};

function copiar(texto: string, aoFim: (aviso: string) => void) {
  navigator.clipboard.writeText(texto).then(
    () => aoFim('Copiado.'),
    () => aoFim('Não foi possível copiar. Selecione o texto e copie.'),
  );
}

function BotaoCopiar({ texto, children }: { texto: string; children: string }) {
  const [aviso, setAviso] = useState('');
  return (
    <div className={styles.copiar}>
      <button type="button" className="btn" onClick={() => copiar(texto, setAviso)}>
        {children}
      </button>
      <p className={styles.copiarAviso} role="status">
        {aviso}
      </p>
    </div>
  );
}

export function VerificacaoPainel({
  next,
  obrigatoria,
  cadastro,
  ligadaEm,
  codigosRestantes,
  podeDesligar,
}: {
  next: string;
  /** Conta da equipe que ainda não ligou a verificação: sem ela, não há área interna. */
  obrigatoria: boolean;
  cadastro?: { chave: string; qr: string };
  ligadaEm?: string;
  codigosRestantes: number;
  podeDesligar: boolean;
}) {
  const [state, dispatch, pending] = useActionState<VerificacaoState, FormData>(verificacaoAction, {});
  const [tarefa, setTarefa] = useState<Tarefa | null>(null);
  // Os erros valem para a tarefa em que apareceram.
  const [resposta, setResposta] = useState<VerificacaoState>({});
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const tela = state.codigos ? 'guardar' : cadastro ? 'aplicativo' : (tarefa ?? 'resumo');
  const telaAnterior = useRef(tela);

  useEffect(() => {
    setResposta(state);
    if (!state.error) setTarefa(null);
    if (state.campo === 'senha') document.getElementById('verif2-senha')?.focus();
  }, [state]);

  // Troca de tela sem troca de página: o leitor de tela e o teclado recomeçam pelo título novo.
  useEffect(() => {
    if (telaAnterior.current === tela) return;
    telaAnterior.current = tela;
    tituloRef.current?.focus();
  }, [tela]);

  function enviar(acao: string, fd = new FormData()) {
    fd.set('acao', acao);
    startTransition(() => dispatch(fd));
  }
  function aoEnviar(acao: string) {
    return (ev: FormEvent<HTMLFormElement>) => {
      ev.preventDefault();
      enviar(acao, new FormData(ev.currentTarget));
    };
  }
  function abrir(qual: Tarefa | null) {
    setResposta({});
    setTarefa(qual);
  }

  const titulo = (texto: string) => (
    <h1 id="verif2-titulo" ref={tituloRef} tabIndex={-1} className={`h1 ${styles.titulo} ${styles.tituloFoco}`}>
      {texto}
    </h1>
  );

  return (
    <section className={styles.tela} aria-labelledby="verif2-titulo">
      <div className={styles.coluna}>
        {tela === 'guardar' && state.codigos ? (
          <>
            {titulo('Guarde os códigos de recuperação')}
            <p className={styles.apoio}>
              Se você perder o celular, um destes códigos entra no lugar do aplicativo. Cada um vale uma vez.
            </p>
            <p className={`notice notice--alerta ${styles.previa}`}>
              Eles aparecem só agora. Guarde em um lugar seguro, fora deste computador.
            </p>
            <ul className={styles.listaCodigos} aria-label="Códigos de recuperação">
              {state.codigos.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <BotaoCopiar texto={state.codigos.join('\n')}>Copiar códigos</BotaoCopiar>
            <Link href={next} className={`btn btn--primary btn--block ${styles.enviarCodigo}`}>
              Já guardei, continuar
            </Link>
          </>
        ) : null}

        {tela === 'aplicativo' && cadastro ? (
          <>
            {titulo(ligadaEm ? 'Cadastre o novo aplicativo' : 'Ligue a verificação em duas etapas')}
            <p className={styles.apoio}>
              {obrigatoria ? 'Ela é obrigatória para a equipe da loja. ' : ''}No celular, abra um aplicativo autenticador, como o Google Authenticator, e leia o código abaixo.
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cadastro.qr} width={240} height={240} className={styles.qr} alt="QR Code para o aplicativo autenticador" />
            <p id="verif2-chave" className={styles.nota}>
              Não consegue ler? Digite esta chave no aplicativo:
            </p>
            <p className={styles.chave} aria-describedby="verif2-chave">
              {cadastro.chave.match(/.{4}/g)?.join(' ')}
            </p>
            <BotaoCopiar texto={cadastro.chave}>Copiar chave</BotaoCopiar>
            <form onSubmit={aoEnviar('confirmar')} aria-labelledby="verif2-titulo" noValidate>
              <CampoSegundoFator key={cadastro.chave} id="verif2-codigo" resposta={resposta} descritoPor="verif2-nota" soAplicativo>
                <p id="verif2-nota" className={styles.nota}>
                  Digite os seis números que o aplicativo mostra. Eles mudam a cada 30 segundos.
                </p>
                <button type="submit" className={`btn btn--primary btn--block ${styles.enviarCodigo}`} disabled={pending} aria-busy={pending || undefined}>
                  {pending ? 'Conferindo…' : ligadaEm ? 'Confirmar o novo aplicativo' : 'Ligar a verificação'}
                </button>
              </CampoSegundoFator>
            </form>
            <div className={styles.acoes}>
              {ligadaEm ? (
                <button type="button" className={styles.textoBotao} disabled={pending} onClick={() => enviar('cancelar')}>
                  Manter o aplicativo atual
                </button>
              ) : obrigatoria ? (
                <button type="button" className={styles.textoBotao} disabled={pending} onClick={() => startTransition(() => logoutAction())}>
                  Sair da conta
                </button>
              ) : (
                <Link href={next} className={styles.textoBotao}>
                  Agora não
                </Link>
              )}
            </div>
          </>
        ) : null}

        {tela === 'resumo' && ligadaEm ? (
          <>
            {titulo('Verificação em duas etapas')}
            <p className={styles.apoio}>
              Ligada desde {DIA.format(new Date(ligadaEm))}.{' '}
              {codigosRestantes === 1 ? 'Resta 1 código' : `Restam ${codigosRestantes} códigos`} de recuperação.
            </p>
            <div className={`${styles.corpo} ${styles.opcoes}`}>
              <button type="button" className="btn btn--block" onClick={() => abrir('trocar')}>
                Trocar o aplicativo autenticador
              </button>
              <button type="button" className="btn btn--block" onClick={() => abrir('codigos')}>
                Gerar novos códigos de recuperação
              </button>
              {podeDesligar ? (
                <button type="button" className="btn btn--block" onClick={() => abrir('desligar')}>
                  Desligar a verificação
                </button>
              ) : null}
            </div>
            <div className={styles.acoes}>
              <Link href={next} className={styles.textoBotao}>
                Voltar
              </Link>
            </div>
          </>
        ) : null}

        {tarefa && tela === tarefa ? (
          <>
            {titulo(TAREFAS[tarefa].titulo)}
            <p id="verif2-apoio" className={styles.apoio}>
              {TAREFAS[tarefa].apoio}
            </p>
            <form key={tarefa} onSubmit={aoEnviar(tarefa)} aria-labelledby="verif2-titulo" className={styles.corpo} noValidate>
              {tarefa === 'codigos' ? null : (
                <CampoSenha
                  id="verif2-senha"
                  name="password"
                  label="Senha"
                  autoComplete="current-password"
                  error={resposta.campo === 'senha' ? resposta.error : undefined}
                />
              )}
              <CampoSegundoFator id="verif2-codigo" resposta={resposta} descritoPor="verif2-apoio" soAplicativo={tarefa === 'codigos'}>
                <button type="submit" className={`btn btn--primary btn--block ${styles.enviarCodigo}`} disabled={pending} aria-busy={pending || undefined}>
                  {pending ? TAREFAS[tarefa].enviando : TAREFAS[tarefa].botao}
                </button>
              </CampoSegundoFator>
            </form>
            <div className={styles.acoes}>
              <button type="button" className={styles.textoBotao} onClick={() => abrir(null)}>
                Voltar
              </button>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
