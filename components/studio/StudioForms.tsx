'use client';

// Formulários do estúdio. Cada um chama uma server action, que valida de novo no servidor.
// Erros ficam ligados ao campo (aria-invalid e aria-describedby); mensagens gerais têm role="alert".
// O envio passa por onSubmit para o que foi digitado continuar na tela quando houver erro.
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type TextareaHTMLAttributes } from 'react';
import {
  agendarPeca,
  alterarVerba,
  autorizarVerba,
  criarCampanha,
  criarConteudo,
  editarCampanha,
  rejeitarPeca,
  type StudioState,
} from '@/app/actions/estudio';
import { SelectField, TextField } from '@/components/store/Field';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { Icone, MarcaCanal } from './Icones';
import styles from './studio.module.css';

type Action = (prev: StudioState, formData: FormData) => Promise<StudioState>;

const EMPTY: StudioState = {};

const CHANNELS = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'google_ads', label: 'Google Ads' },
  { value: 'meta_ads', label: 'Meta Ads' },
];

const FORMATS = [
  { value: 'post', label: 'Post' },
  { value: 'video_vertical', label: 'Vídeo vertical' },
  { value: 'anuncio', label: 'Anúncio' },
];

/** Depois de um erro ligado a um campo, leva o foco a ele. */
export function useFocoNoErro(state: StudioState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.error) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-erro="true"] input')?.focus();
  }, [state]);
  return ref;
}

function useEnvio(action: Action, limparAoSalvar = false) {
  const [state, dispatch, pending] = useActionState(action, EMPTY);
  const ref = useFocoNoErro(state);
  useEffect(() => {
    if (limparAoSalvar && state.message) ref.current?.reset();
  }, [limparAoSalvar, state, ref]);
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  }
  const erro = (campo: string) => (state.field === campo ? state.error : undefined);
  return { state, pending, erro, form: { ref, action: dispatch, onSubmit, noValidate: true } };
}

export function Retorno({ state }: { state: StudioState }) {
  if (state.error) {
    return (
      <p role="alert" className="notice notice--erro">
        {state.error}
      </p>
    );
  }
  if (state.message) {
    return (
      <p role="status" className="notice notice--ok">
        {state.message}
      </p>
    );
  }
  return null;
}

/** Erro geral. O erro de um campo já aparece junto dele. */
function RetornoGeral({ state }: { state: StudioState }) {
  return state.field ? null : <Retorno state={state} />;
}

export function AreaTexto({
  id,
  label,
  hint,
  error,
  ...area
}: { id: string; label: string; hint?: string; error?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ids = [hint ? `${id}-dica` : '', error ? `${id}-erro` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={id} className={styles.rotulo}>
        {label}
      </label>
      <textarea {...area} id={id} className="textarea" aria-invalid={error ? true : undefined} aria-describedby={ids} />
      {hint && (
        <p id={`${id}-dica`} className={`hint ${styles.semMargem}`}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-erro`} className={`field-error ${styles.semMargem}`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Ação simples (um botão) com mensagem de retorno. Pode ficar bloqueada com o motivo visível. */
export function ActionForm({
  action,
  hidden,
  label,
  variant = 'secondary',
  disabled = false,
  reason,
  pendingText = 'Salvando…',
}: {
  action: Action;
  hidden: Record<string, string | string[]>;
  label: ReactNode;
  variant?: 'primary' | 'secondary' | 'link';
  disabled?: boolean;
  reason?: string;
  pendingText?: string;
}) {
  const { state, pending, form } = useEnvio(action);
  const reasonId = useId();
  return (
    <form {...form} className={styles.inlineForm}>
      {Object.entries(hidden).flatMap(([name, value]) =>
        (Array.isArray(value) ? value : [value]).map((v) => <input key={`${name}-${v}`} type="hidden" name={name} value={v} />),
      )}
      <button
        type="submit"
        className={`btn ${variant === 'primary' ? 'btn--primary' : variant === 'link' ? 'btn--ghost' : ''}`}
        disabled={pending || disabled}
        aria-describedby={reason ? reasonId : undefined}
      >
        {pending ? pendingText : label}
      </button>
      {reason && (
        <p id={reasonId} className={`hint ${styles.semMargem}`}>
          {reason}
        </p>
      )}
      <Retorno state={state} />
    </form>
  );
}

const CONJUNTO: { canais: string[]; formato: string }[] = [
  { canais: ['instagram', 'tiktok'], formato: 'video_vertical' },
  { canais: ['google_ads'], formato: 'anuncio' },
  { canais: ['meta_ads'], formato: 'anuncio' },
];

/** Gera uma tarefa para cada grupo de canais. Todas ficam em rascunho, prontas para revisão. */
async function gerarConjunto(_prev: StudioState, fd: FormData): Promise<StudioState> {
  const produto = String(fd.get('produto') ?? '');
  let prontas = 0;
  let erro = '';
  for (const g of CONJUNTO) {
    const f = new FormData();
    f.set('origem', 'produto');
    f.set('produto', produto);
    f.set('formato', g.formato);
    g.canais.forEach((c) => f.append('canais', c));
    const res = await criarConteudo(EMPTY, f);
    if (res.error) erro = res.error;
    else prontas += 1;
  }
  if (erro) return { error: prontas ? `${prontas} de ${CONJUNTO.length} versões geradas. ${erro}` : erro };
  return { message: `Pronto para revisão: ${prontas} versões novas, em rascunho.` };
}

export interface PecaOrigem {
  id: string;
  name: string;
  src?: string;
}

/** Linha de origem: a peça, de onde ela vem, a troca de peça e a geração das versões. */
export function OrigemDaPeca({ peca, pecas, foto }: { peca: PecaOrigem; pecas: PecaOrigem[]; foto?: string }) {
  const { state, pending, form } = useEnvio(gerarConjunto);
  const [trocando, setTrocando] = useState(false);
  const id = useId();
  return (
    <div>
      <div className={styles.origem}>
        <FotoPeca src={foto} alt={peca.name} proporcao="3 / 2" foco="50% 14%" sizes="160px" priority className={styles.origemFoto} />
        <div className={styles.origemTexto}>
          <p className={styles.origemNome}>{peca.name}</p>
          <p>
            Origem: catálogo da loja
            <button type="button" className={styles.linkBotao} aria-expanded={trocando} aria-controls={id} onClick={() => setTrocando((x) => !x)}>
              Trocar peça
            </button>
          </p>
        </div>
        <form {...form} className={styles.origemGerar}>
          <input type="hidden" name="produto" value={peca.id} />
          <button type="submit" className="btn" disabled={pending}>
            <Icone nome="refazer" />
            {pending ? 'Gerando…' : 'Gerar novas versões'}
          </button>
        </form>
      </div>
      <ul id={id} hidden={!trocando} className={styles.pecas} aria-label="Peças publicadas">
        {pecas.map((p) => (
          <li key={p.id}>
            <Link href={`/estudio/criar?peca=${encodeURIComponent(p.id)}`} aria-current={p.id === peca.id ? 'true' : undefined} onClick={() => setTrocando(false)}>
              <FotoPeca src={p.src} alt="" proporcao="4 / 5" sizes="120px" />
              <span>{p.name}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className={styles.origemRetorno}>
        <Retorno state={state} />
      </div>
    </div>
  );
}

export function CriarConteudoForm({
  produtos,
  campanhas,
  produtoInicial = '',
  formatoInicial = '',
}: {
  produtos: { id: string; name: string }[];
  campanhas: { id: string; name: string; productName: string }[];
  produtoInicial?: string;
  formatoInicial?: string;
}) {
  const { state, pending, erro, form } = useEnvio(criarConteudo);
  const [origem, setOrigem] = useState('produto');
  const id = useId();
  // O serviço devolve estes dois erros sem dizer o campo; a mensagem aparece junto das opções.
  const erroCanais = erro('canais') ?? (state.error && /canal/i.test(state.error) && !state.field ? state.error : undefined);
  const erroFormato = erro('formato') ?? (state.error === 'Escolha um formato.' ? state.error : undefined);
  return (
    <form {...form} className={styles.form}>
      <fieldset className={styles.grupo} aria-describedby={erro('origem') ? `${id}-origem-erro` : `${id}-origem-ajuda`}>
        <legend className={styles.rotulo}>Origem</legend>
        <div className={styles.opcoes}>
          <label className={styles.opcao}>
            <input type="radio" name="origem" value="produto" checked={origem === 'produto'} onChange={() => setOrigem('produto')} />
            Produto
          </label>
          <label className={styles.opcao}>
            <input
              type="radio"
              name="origem"
              value="campanha"
              checked={origem === 'campanha'}
              disabled={campanhas.length === 0}
              onChange={() => setOrigem('campanha')}
            />
            Campanha
          </label>
        </div>
        <p id={`${id}-origem-ajuda`} className="hint">
          {campanhas.length === 0
            ? 'Para partir de uma campanha, crie antes uma campanha com produto.'
            : 'Na origem campanha, a peça vem da campanha. Coleção ainda não existe no catálogo.'}
        </p>
        {erro('origem') && (
          <p id={`${id}-origem-erro`} className="field-error" role="alert">
            {erro('origem')}
          </p>
        )}
      </fieldset>

      {origem === 'produto' ? (
        <SelectField key={produtoInicial} id={`${id}-produto`} name="produto" label="Peça" defaultValue={produtoInicial} error={erro('produto')}>
          <option value="" disabled>
            Escolha uma peça publicada
          </option>
          {produtos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>
      ) : (
        <SelectField id={`${id}-campanha`} name="campanha" label="Campanha" defaultValue="" error={erro('campanha')}>
          <option value="" disabled>
            Escolha uma campanha com produto
          </option>
          {campanhas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.productName}
            </option>
          ))}
        </SelectField>
      )}

      <fieldset className={styles.grupo} data-erro={erroCanais ? true : undefined} aria-describedby={erroCanais ? `${id}-canais-erro` : undefined}>
        <legend className={styles.rotulo}>Canais</legend>
        <div className={styles.canais}>
          {CHANNELS.map((c) => (
            <label key={c.value} className={styles.canal}>
              <input type="checkbox" name="canais" value={c.value} />
              <MarcaCanal canal={c.value} />
              <span>{c.label}</span>
              <span className={styles.canalMarca}>
                <Icone nome="confere" />
              </span>
            </label>
          ))}
        </div>
        {erroCanais && (
          <p id={`${id}-canais-erro`} className="field-error" role="alert">
            {erroCanais}
          </p>
        )}
      </fieldset>

      <fieldset className={styles.grupo} data-erro={erroFormato ? true : undefined} aria-describedby={erroFormato ? `${id}-formato-erro` : undefined}>
        <legend className={styles.rotulo}>Formato</legend>
        <div className={styles.opcoes}>
          {FORMATS.map((f) => (
            <label key={f.value} className={styles.opcao}>
              <input type="radio" name="formato" value={f.value} defaultChecked={f.value === formatoInicial} />
              {f.label}
            </label>
          ))}
        </div>
        {erroFormato && (
          <p id={`${id}-formato-erro`} className="field-error" role="alert">
            {erroFormato}
          </p>
        )}
      </fieldset>

      {!erroCanais && !erroFormato && <RetornoGeral state={state} />}
      <div className={styles.linhaAcoes}>
        <button type="submit" className="btn" disabled={pending}>
          {pending ? 'Gerando…' : 'Gerar esta peça'}
        </button>
      </div>
    </form>
  );
}

export function AgendarForm({ jobId, date, time, label }: { jobId: string; date?: string; time?: string; label: string }) {
  const { state, pending, erro, form } = useEnvio(agendarPeca);
  const id = useId();
  return (
    <form {...form} className={styles.form}>
      <input type="hidden" name="job" value={jobId} />
      <div className={styles.dupla}>
        <TextField id={`${id}-data`} name="data" type="date" label="Data" defaultValue={date} error={erro('data')} />
        <TextField id={`${id}-horario`} name="horario" type="time" label="Horário de Brasília" defaultValue={time} error={erro('horario')} />
      </div>
      <RetornoGeral state={state} />
      <div className={styles.linhaAcoes}>
        <button type="submit" className="btn" disabled={pending}>
          {pending ? 'Salvando…' : label}
        </button>
      </div>
    </form>
  );
}

export function RejeitarForm({ jobId }: { jobId: string }) {
  const { state, pending, erro, form } = useEnvio(rejeitarPeca);
  const id = useId();
  return (
    <form {...form} className={styles.form}>
      <input type="hidden" name="job" value={jobId} />
      <AreaTexto
        id={`${id}-motivo`}
        name="motivo"
        label="Motivo da rejeição"
        hint="Conte o que precisa mudar. Fica registrado no histórico."
        rows={3}
        maxLength={300}
        error={erro('motivo')}
      />
      <RetornoGeral state={state} />
      <div className={styles.linhaAcoes}>
        <button type="submit" className="btn" disabled={pending}>
          {pending ? 'Rejeitando…' : 'Rejeitar peça'}
        </button>
      </div>
    </form>
  );
}

/** Valores de partida da campanha, como aparecem nos campos. */
export interface CampanhaCampos {
  id: string;
  nome: string;
  canal: string;
  objetivo: string;
  publico: string;
  orcamento: string;
  inicio: string;
  termino: string;
  criativos: string;
  textos: string;
}

/** Cria uma campanha ou, com `campanha`, edita a que já existe. `foco` é o campo que a pessoa pediu para definir. */
export function CampanhaForm({
  produtos,
  produtoInicial = '',
  destinoInicial = '',
  campanha,
  foco,
}: {
  produtos: { id: string; name: string }[];
  produtoInicial?: string;
  destinoInicial?: string;
  campanha?: CampanhaCampos;
  foco?: string;
}) {
  const { state, pending, erro, form } = useEnvio(campanha ? editarCampanha : criarCampanha, !campanha);
  const id = useId();
  const formRef = form.ref;
  useEffect(() => {
    if (!foco) return;
    const campo = [...(formRef.current?.elements ?? [])].find((el) => el.getAttribute('name') === foco);
    (campo as HTMLElement | undefined)?.focus();
  }, [foco, formRef]);
  return (
    <form {...form} className={`${styles.form} ${styles.formLargo}`}>
      {campanha && <input type="hidden" name="campanha" value={campanha.id} />}
      <div className={styles.dupla}>
        <TextField id={`${id}-nome`} name="nome" label="Nome da campanha" type="text" maxLength={120} defaultValue={campanha?.nome} error={erro('nome')} />
        <SelectField id={`${id}-canal`} name="canal" label="Canal" defaultValue={campanha?.canal ?? 'google_ads'} error={erro('canal')}>
          <option value="google_ads">Google Ads</option>
          <option value="meta_ads">Meta Ads</option>
        </SelectField>
        <SelectField id={`${id}-produto`} name="produto" label="Peça (opcional)" defaultValue={produtoInicial} error={erro('produto')}>
          <option value="">Sem peça específica</option>
          {produtos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>
        <TextField id={`${id}-objetivo`} name="objetivo" label="Objetivo" type="text" maxLength={200} defaultValue={campanha?.objetivo} error={erro('objetivo')} />
        <TextField id={`${id}-publico`} name="publico" label="Público" type="text" maxLength={300} defaultValue={campanha?.publico} error={erro('publico')} />
        <TextField
          id={`${id}-orcamento`}
          name="orcamento"
          label="Orçamento por dia (R$)"
          type="text"
          inputMode="decimal"
          defaultValue={campanha?.orcamento}
          hint={
            campanha
              ? 'Só vale depois de autorizado pelo responsável. Mudar o valor pede nova autorização.'
              : 'Só vale depois de autorizado pelo responsável. Ainda não há histórico para sugerir um valor.'
          }
          error={erro('orcamento')}
        />
        <TextField id={`${id}-inicio`} name="inicio" type="date" label="Início (opcional)" defaultValue={campanha?.inicio} error={erro('inicio')} />
        <TextField id={`${id}-termino`} name="termino" type="date" label="Término (opcional)" defaultValue={campanha?.termino} error={erro('termino')} />
      </div>
      <TextField
        id={`${id}-pagina`}
        name="paginaDestino"
        label="Página de destino"
        type="text"
        maxLength={300}
        defaultValue={destinoInicial}
        hint="Endereço https:// ou caminho da loja, como /produto/camisa-de-linho."
        error={erro('paginaDestino')}
      />
      <div className={styles.dupla}>
        <AreaTexto
          id={`${id}-criativos`}
          name="criativos"
          label="Criativos"
          rows={3}
          maxLength={500}
          defaultValue={campanha?.criativos}
          hint="Descreva as peças do anúncio e onde estão. Nada é enviado ao Google ou à Meta daqui."
          error={erro('criativos')}
        />
        <AreaTexto
          id={`${id}-textos`}
          name="textos"
          label="Textos do anúncio"
          rows={3}
          maxLength={500}
          defaultValue={campanha?.textos}
          hint="Títulos e descrições. Use só oferta, preço e prazo confirmados pela loja."
          error={erro('textos')}
        />
      </div>
      <RetornoGeral state={state} />
      <div className={styles.linhaAcoes}>
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {campanha ? (pending ? 'Salvando…' : 'Salvar campanha') : pending ? 'Criando…' : 'Criar rascunho'}
        </button>
      </div>
    </form>
  );
}

export function AutorizarVerbaForm({ campanhaId, pedido, conta }: { campanhaId: string; pedido: string; conta: string }) {
  const { state, pending, erro, form } = useEnvio(autorizarVerba);
  const id = useId();
  return (
    <form {...form} className={styles.form}>
      <input type="hidden" name="campanha" value={campanhaId} />
      <div>
        <label className={styles.opcao}>
          <input type="checkbox" name="conta" value="1" aria-invalid={erro('conta') ? true : undefined} aria-describedby={erro('conta') ? `${id}-conta-erro` : undefined} />
          Confirmo a conta {conta}
        </label>
        {erro('conta') && (
          <p id={`${id}-conta-erro`} className={`field-error ${styles.semMargem}`} role="alert">
            {erro('conta')}
          </p>
        )}
      </div>
      <div className={styles.dupla}>
        <TextField id={`${id}-valor`} name="valor" label="Valor por dia (R$)" type="text" inputMode="decimal" hint={`Igual ao pedido: ${pedido}.`} error={erro('valor')} />
        <TextField id={`${id}-limite`} name="limite" label="Limite por dia (R$)" type="text" inputMode="decimal" error={erro('limite')} />
      </div>
      <RetornoGeral state={state} />
      <div className={styles.linhaAcoes}>
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? 'Autorizando…' : 'Autorizar verba'}
        </button>
      </div>
    </form>
  );
}

export function AlterarVerbaForm({ campanhaId, atual }: { campanhaId: string; atual: string }) {
  const { state, pending, erro, form } = useEnvio(alterarVerba);
  const id = useId();
  return (
    <form {...form} className={styles.form}>
      <input type="hidden" name="campanha" value={campanhaId} />
      <TextField
        id={`${id}-valor`}
        name="valor"
        label="Novo orçamento por dia (R$)"
        type="text"
        inputMode="decimal"
        hint={`Atual: ${atual}. Alterar a verba exige nova autorização do responsável.`}
        error={erro('valor')}
      />
      <RetornoGeral state={state} />
      <div className={styles.linhaAcoes}>
        <button type="submit" className="btn" disabled={pending}>
          {pending ? 'Salvando…' : 'Alterar verba'}
        </button>
      </div>
    </form>
  );
}
