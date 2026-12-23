'use client';

// Formulários do estúdio. Cada um chama uma server action, que valida de novo no servidor.
// Erros ficam ligados ao campo (aria-invalid e aria-describedby); mensagens gerais têm role="alert".
import { useActionState, useId, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import {
  agendarPeca,
  alterarVerba,
  aprovarPeca,
  autorizarVerba,
  criarCampanha,
  criarConteudo,
  rejeitarPeca,
  type StudioState,
} from '@/app/actions/estudio';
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

const CHANNEL_OPTIONS = [
  { value: 'google_ads', label: 'Google Ads' },
  { value: 'meta_ads', label: 'Meta Ads' },
];

function SubmitButton({
  children,
  pendingText,
  variant = 'primary',
  disabled = false,
  describedBy,
}: {
  children: ReactNode;
  pendingText: string;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  describedBy?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={`btn ${variant === 'primary' ? 'btn--primary' : ''} ${styles.submit}`}
      disabled={pending || disabled}
      aria-describedby={describedBy}
    >
      {pending ? pendingText : children}
    </button>
  );
}

function Feedback({ state }: { state: StudioState }) {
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

function FieldError({ id, state, field }: { id: string; state: StudioState; field: string }) {
  if (!state.error || state.field !== field) return null;
  return (
    <p id={id} className="field-error">
      {state.error}
    </p>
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
  hidden: Record<string, string>;
  label: string;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  reason?: string;
  pendingText?: string;
}) {
  const [state, formAction] = useActionState(action, EMPTY);
  const reasonId = useId();
  return (
    <form action={formAction} className={styles.inlineForm}>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SubmitButton variant={variant} pendingText={pendingText} disabled={disabled} describedBy={reason ? reasonId : undefined}>
        {label}
      </SubmitButton>
      {reason && (
        <p id={reasonId} className="hint">
          {reason}
        </p>
      )}
      <Feedback state={state} />
    </form>
  );
}

export function CriarConteudoForm({ produtos }: { produtos: { id: string; name: string }[] }) {
  const [state, action] = useActionState(criarConteudo, EMPTY);
  const id = useId();
  const produtoErr = `${id}-produto-erro`;
  const canaisErr = `${id}-canais-erro`;
  const formatoErr = `${id}-formato-erro`;
  return (
    <form action={action} className={styles.form}>
      <div className="field">
        <label htmlFor={`${id}-produto`} className="label">
          Produto de origem
        </label>
        <select
          id={`${id}-produto`}
          name="produto"
          className="select"
          aria-invalid={state.field === 'produto' || undefined}
          aria-describedby={state.field === 'produto' ? produtoErr : undefined}
          defaultValue=""
        >
          <option value="" disabled>
            Escolha um produto publicado
          </option>
          {produtos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <FieldError id={produtoErr} state={state} field="produto" />
      </div>

      <fieldset className={styles.fieldset} aria-describedby={state.field === 'canais' ? canaisErr : undefined}>
        <legend className="label">Canais</legend>
        <div className={styles.choices}>
          {CHANNELS.map((c) => (
            <label key={c.value} className={styles.choice}>
              <input type="checkbox" name="canais" value={c.value} />
              {c.label}
            </label>
          ))}
        </div>
        <FieldError id={canaisErr} state={state} field="canais" />
      </fieldset>

      <fieldset className={styles.fieldset} aria-describedby={state.field === 'formato' ? formatoErr : undefined}>
        <legend className="label">Formato</legend>
        <div className={styles.choices}>
          {FORMATS.map((f) => (
            <label key={f.value} className={styles.choice}>
              <input type="radio" name="formato" value={f.value} />
              {f.label}
            </label>
          ))}
        </div>
        <FieldError id={formatoErr} state={state} field="formato" />
      </fieldset>

      <Feedback state={state} />
      <SubmitButton pendingText="Gerando…">Gerar conteúdo</SubmitButton>
    </form>
  );
}

export function AgendarForm({
  jobId,
  date,
  time,
  label,
}: {
  jobId: string;
  date?: string;
  time?: string;
  label: string;
}) {
  const [state, action] = useActionState(agendarPeca, EMPTY);
  const id = useId();
  const dataErr = `${id}-data-erro`;
  const horaErr = `${id}-horario-erro`;
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="job" value={jobId} />
      <div className={styles.grid2}>
        <div className="field">
          <label htmlFor={`${id}-data`} className="label">
            Data
          </label>
          <input
            id={`${id}-data`}
            name="data"
            type="date"
            className="input"
            defaultValue={date}
            aria-invalid={state.field === 'data' || undefined}
            aria-describedby={state.field === 'data' ? dataErr : undefined}
          />
          <FieldError id={dataErr} state={state} field="data" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-horario`} className="label">
            Horário (Brasília)
          </label>
          <input
            id={`${id}-horario`}
            name="horario"
            type="time"
            className="input"
            defaultValue={time}
            aria-invalid={state.field === 'horario' || undefined}
            aria-describedby={`${id}-fuso ${state.field === 'horario' ? horaErr : ''}`.trim()}
          />
          <FieldError id={horaErr} state={state} field="horario" />
        </div>
      </div>
      <p id={`${id}-fuso`} className="hint">
        Fuso: America/Sao_Paulo (UTC−03). O horário é sempre o de Brasília.
      </p>
      <Feedback state={state} />
      <SubmitButton pendingText="Salvando…" variant="secondary">
        {label}
      </SubmitButton>
    </form>
  );
}

/** Aprovar: a pessoa escolhe a versão comparada. O nome da sessão fica como aprovador. */
export function AprovarForm({ jobId, versoes }: { jobId: string; versoes: { id: string; label: string }[] }) {
  const [state, action] = useActionState(aprovarPeca, EMPTY);
  const id = useId();
  const versaoErr = `${id}-versao-erro`;
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="job" value={jobId} />
      <fieldset className={styles.fieldset} aria-describedby={state.field === 'versao' ? versaoErr : undefined}>
        <legend className="label">Versão aprovada</legend>
        <div className={styles.choices}>
          {versoes.map((v, i) => (
            <label key={v.id} className={styles.choice}>
              <input type="radio" name="versao" value={v.id} defaultChecked={i === versoes.length - 1} />
              {v.label}
            </label>
          ))}
        </div>
        <FieldError id={versaoErr} state={state} field="versao" />
      </fieldset>
      <Feedback state={state} />
      <SubmitButton pendingText="Aprovando…">Aprovar versão</SubmitButton>
    </form>
  );
}

export function RejeitarForm({ jobId }: { jobId: string }) {
  const [state, action] = useActionState(rejeitarPeca, EMPTY);
  const id = useId();
  const motivoErr = `${id}-motivo-erro`;
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="job" value={jobId} />
      <div className="field">
        <label htmlFor={`${id}-motivo`} className="label">
          Motivo da rejeição
        </label>
        <textarea
          id={`${id}-motivo`}
          name="motivo"
          className="textarea"
          maxLength={300}
          aria-invalid={state.field === 'motivo' || undefined}
          aria-describedby={state.field === 'motivo' ? motivoErr : `${id}-motivo-ajuda`}
        />
        <p id={`${id}-motivo-ajuda`} className="hint">
          Conte o que precisa mudar. Fica registrado no histórico.
        </p>
        <FieldError id={motivoErr} state={state} field="motivo" />
      </div>
      <Feedback state={state} />
      <SubmitButton pendingText="Rejeitando…" variant="secondary">
        Rejeitar peça
      </SubmitButton>
    </form>
  );
}

export function NovaCampanhaForm({ produtos }: { produtos: { id: string; name: string }[] }) {
  const [state, action] = useActionState(criarCampanha, EMPTY);
  const id = useId();
  const err = (field: string) => `${id}-${field}-erro`;
  const described = (field: string, hint?: string) => {
    const ids = [hint ? `${id}-${field}-ajuda` : '', state.field === field ? err(field) : ''].filter(Boolean).join(' ');
    return ids || undefined;
  };
  return (
    <form action={action} className={styles.form}>
      <div className="field">
        <label htmlFor={`${id}-nome`} className="label">
          Nome da campanha
        </label>
        <input id={`${id}-nome`} name="nome" className="input" type="text" maxLength={120} aria-invalid={state.field === 'nome' || undefined} aria-describedby={described('nome')} />
        <FieldError id={err('nome')} state={state} field="nome" />
      </div>
      <div className={styles.grid2}>
        <div className="field">
          <label htmlFor={`${id}-canal`} className="label">
            Canal
          </label>
          <select id={`${id}-canal`} name="canal" className="select" defaultValue="google_ads" aria-invalid={state.field === 'canal' || undefined} aria-describedby={described('canal')}>
            {CHANNEL_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <FieldError id={err('canal')} state={state} field="canal" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-produto`} className="label">
            Produto (opcional)
          </label>
          <select id={`${id}-produto`} name="produto" className="select" defaultValue="" aria-invalid={state.field === 'produto' || undefined} aria-describedby={described('produto')}>
            <option value="">Sem produto específico</option>
            {produtos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <FieldError id={err('produto')} state={state} field="produto" />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-objetivo`} className="label">
          Objetivo
        </label>
        <input id={`${id}-objetivo`} name="objetivo" className="input" type="text" maxLength={200} aria-invalid={state.field === 'objetivo' || undefined} aria-describedby={described('objetivo')} />
        <FieldError id={err('objetivo')} state={state} field="objetivo" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-publico`} className="label">
          Público
        </label>
        <input id={`${id}-publico`} name="publico" className="input" type="text" maxLength={300} aria-invalid={state.field === 'publico' || undefined} aria-describedby={described('publico')} />
        <FieldError id={err('publico')} state={state} field="publico" />
      </div>
      <div className={styles.grid2}>
        <div className="field">
          <label htmlFor={`${id}-inicio`} className="label">
            Início (opcional)
          </label>
          <input id={`${id}-inicio`} name="inicio" type="date" className="input" aria-invalid={state.field === 'inicio' || undefined} aria-describedby={described('inicio')} />
          <FieldError id={err('inicio')} state={state} field="inicio" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-termino`} className="label">
            Término (opcional)
          </label>
          <input id={`${id}-termino`} name="termino" type="date" className="input" aria-invalid={state.field === 'termino' || undefined} aria-describedby={described('termino')} />
          <FieldError id={err('termino')} state={state} field="termino" />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-orcamento`} className="label">
          Orçamento diário (R$)
        </label>
        <input
          id={`${id}-orcamento`}
          name="orcamento"
          className="input"
          type="text"
          inputMode="decimal"
          placeholder="Ex.: 50,00"
          aria-invalid={state.field === 'orcamento' || undefined}
          aria-describedby={described('orcamento', 'ajuda')}
        />
        <p id={`${id}-orcamento-ajuda`} className="hint">
          Valor em reais por dia. A verba só vale depois de autorizada pelo responsável.
        </p>
        <FieldError id={err('orcamento')} state={state} field="orcamento" />
      </div>
      <Feedback state={state} />
      <SubmitButton pendingText="Criando…">Criar rascunho</SubmitButton>
    </form>
  );
}

export function AutorizarVerbaForm({ campanhaId, pedido }: { campanhaId: string; pedido: string }) {
  const [state, action] = useActionState(autorizarVerba, EMPTY);
  const id = useId();
  const err = (field: string) => `${id}-${field}-erro`;
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="campanha" value={campanhaId} />
      <p className="hint">Orçamento pedido: {pedido}. O valor precisa ser igual a ele.</p>
      <div className="field">
        <label htmlFor={`${id}-responsavel`} className="label">
          Nome de quem autoriza
        </label>
        <input id={`${id}-responsavel`} name="responsavel" className="input" type="text" maxLength={120} aria-invalid={state.field === 'responsavel' || undefined} aria-describedby={state.field === 'responsavel' ? err('responsavel') : undefined} />
        <FieldError id={err('responsavel')} state={state} field="responsavel" />
      </div>
      <div className={styles.grid2}>
        <div className="field">
          <label htmlFor={`${id}-valor`} className="label">
            Valor autorizado por dia (R$)
          </label>
          <input id={`${id}-valor`} name="valor" className="input" type="text" inputMode="decimal" aria-invalid={state.field === 'valor' || undefined} aria-describedby={state.field === 'valor' ? err('valor') : undefined} />
          <FieldError id={err('valor')} state={state} field="valor" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-limite`} className="label">
            Limite (R$)
          </label>
          <input id={`${id}-limite`} name="limite" className="input" type="text" inputMode="decimal" aria-invalid={state.field === 'limite' || undefined} aria-describedby={state.field === 'limite' ? err('limite') : undefined} />
          <FieldError id={err('limite')} state={state} field="limite" />
        </div>
      </div>
      <Feedback state={state} />
      <SubmitButton pendingText="Autorizando…">Autorizar verba</SubmitButton>
    </form>
  );
}

export function AlterarVerbaForm({ campanhaId, atual }: { campanhaId: string; atual: string }) {
  const [state, action] = useActionState(alterarVerba, EMPTY);
  const id = useId();
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="campanha" value={campanhaId} />
      <div className="field">
        <label htmlFor={`${id}-valor`} className="label">
          Novo orçamento diário (R$)
        </label>
        <input
          id={`${id}-valor`}
          name="valor"
          className="input"
          type="text"
          inputMode="decimal"
          placeholder={`Atual: ${atual}`}
          aria-invalid={state.field === 'valor' || undefined}
          aria-describedby={state.field === 'valor' ? `${id}-valor-erro` : `${id}-valor-ajuda`}
        />
        <p id={`${id}-valor-ajuda`} className="hint">
          Alterar a verba exige nova autorização do responsável.
        </p>
        <FieldError id={`${id}-valor-erro`} state={state} field="valor" />
      </div>
      <Feedback state={state} />
      <SubmitButton pendingText="Salvando…" variant="secondary">
        Alterar verba
      </SubmitButton>
    </form>
  );
}
