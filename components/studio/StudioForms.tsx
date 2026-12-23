'use client';

// Formulários do estúdio. Cada um chama uma server action, que valida de novo no servidor.
// Erros ficam ligados ao campo (aria-invalid e aria-describedby); mensagens gerais têm role="alert".
import { useActionState, useId, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import {
  agendarPeca,
  alterarVerba,
  aprovarPeca,
  autorizarVerba,
  criarCampanha,
  criarConteudo,
  editarVersao,
  rejeitarPeca,
  type StudioState,
} from '@/app/actions/estudio';
import type { ArtKind } from '@/lib/data/types';
import { ProductArt } from '@/components/ui/ProductArt';
import { parseCenas } from '@/lib/domain/content';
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

export function CriarConteudoForm({
  produtos,
  campanhas,
}: {
  produtos: { id: string; name: string }[];
  campanhas: { id: string; name: string; productName: string }[];
}) {
  const [state, action] = useActionState(criarConteudo, EMPTY);
  const id = useId();
  const origemErr = `${id}-origem-erro`;
  const produtoErr = `${id}-produto-erro`;
  const campanhaErr = `${id}-campanha-erro`;
  const canaisErr = `${id}-canais-erro`;
  const formatoErr = `${id}-formato-erro`;
  return (
    <form action={action} className={styles.form}>
      <fieldset className={styles.fieldset} aria-describedby={state.field === 'origem' ? origemErr : `${id}-origem-ajuda`}>
        <legend className="label">Origem</legend>
        <div className={styles.choices}>
          <label className={styles.choice}>
            <input type="radio" name="origem" value="produto" defaultChecked />
            Produto
          </label>
          <label className={styles.choice}>
            <input type="radio" name="origem" value="campanha" />
            Campanha
          </label>
          <label className={styles.choice}>
            <input type="radio" name="origem" value="colecao" disabled />
            Coleção (indisponível)
          </label>
        </div>
        <p id={`${id}-origem-ajuda`} className="hint">
          Coleção ainda não tem modelo no catálogo, então não pode ser origem nesta prévia.
        </p>
        <FieldError id={origemErr} state={state} field="origem" />
      </fieldset>

      <div className="field">
        <label htmlFor={`${id}-produto`} className="label">
          Produto de origem
        </label>
        <select
          id={`${id}-produto`}
          name="produto"
          className="select"
          aria-invalid={state.field === 'produto' || undefined}
          aria-describedby={state.field === 'produto' ? produtoErr : `${id}-produto-ajuda`}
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
        <p id={`${id}-produto-ajuda`} className="hint">
          Usado quando a origem é produto.
        </p>
        <FieldError id={produtoErr} state={state} field="produto" />
      </div>

      {campanhas.length > 0 ? (
        <div className="field">
          <label htmlFor={`${id}-campanha`} className="label">
            Campanha de origem
          </label>
          <select
            id={`${id}-campanha`}
            name="campanha"
            className="select"
            defaultValue=""
            aria-invalid={state.field === 'campanha' || undefined}
            aria-describedby={state.field === 'campanha' ? campanhaErr : `${id}-campanha-ajuda`}
          >
            <option value="" disabled>
              Escolha uma campanha com produto
            </option>
            {campanhas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.productName}
              </option>
            ))}
          </select>
          <p id={`${id}-campanha-ajuda`} className="hint">
            Com origem em campanha, o produto vem da campanha.
          </p>
          <FieldError id={campanhaErr} state={state} field="campanha" />
        </div>
      ) : (
        <p className="hint">Nenhuma campanha com produto vinculado. Crie uma campanha com produto para usar esta origem.</p>
      )}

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

      <p className="notice notice--alerta">Prévia: a geração é simulada. Gera só legenda e referência de arte, sem imagem ou vídeo real.</p>
      <Feedback state={state} />
      <SubmitButton pendingText="Gerando…">Gerar conteúdo simulado</SubmitButton>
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
        <label htmlFor={`${id}-criativos`} className="label">
          Criativos
        </label>
        <textarea
          id={`${id}-criativos`}
          name="criativos"
          className="textarea"
          maxLength={500}
          aria-invalid={state.field === 'criativos' || undefined}
          aria-describedby={state.field === 'criativos' ? err('criativos') : `${id}-criativos-ajuda`}
        />
        <p id={`${id}-criativos-ajuda`} className="hint">
          Descreva as peças do anúncio (imagem, vídeo ou carrossel) e onde estão. Nada é enviado a Google ou Meta daqui.
        </p>
        <FieldError id={err('criativos')} state={state} field="criativos" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-textos`} className="label">
          Textos do anúncio
        </label>
        <textarea
          id={`${id}-textos`}
          name="textos"
          className="textarea"
          maxLength={500}
          aria-invalid={state.field === 'textos' || undefined}
          aria-describedby={state.field === 'textos' ? err('textos') : `${id}-textos-ajuda`}
        />
        <p id={`${id}-textos-ajuda`} className="hint">
          Títulos e descrições. Não invente oferta, preço ou prazo que a loja ainda não confirmou.
        </p>
        <FieldError id={err('textos')} state={state} field="textos" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-pagina`} className="label">
          Página de destino
        </label>
        <input
          id={`${id}-pagina`}
          name="paginaDestino"
          className="input"
          type="text"
          maxLength={300}
          placeholder="Ex.: /produto/camisa-linho"
          aria-invalid={state.field === 'paginaDestino' || undefined}
          aria-describedby={state.field === 'paginaDestino' ? err('paginaDestino') : `${id}-pagina-ajuda`}
        />
        <p id={`${id}-pagina-ajuda`} className="hint">
          Endereço https:// ou caminho interno da loja.
        </p>
        <FieldError id={err('paginaDestino')} state={state} field="paginaDestino" />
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
        <p className="hint">Sugestão de orçamento: sem base para sugerir até haver histórico de campanhas.</p>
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

export interface EditorBase {
  id: string;
  caption: string;
  texto: string;
  capa: string;
  duracaoSeg: number | null;
  ordemCenas: string[];
  art: ArtKind;
  formato: string;
  canais: string[];
}

/** Editor da peça: a prévia mostra o resultado antes de salvar. Salvar cria uma nova versão; a anterior fica guardada. */
export function EditorPecaForm({
  jobId,
  productName,
  base,
  imagens,
}: {
  jobId: string;
  productName: string;
  base: EditorBase;
  imagens: { id: string; label: string; art: ArtKind }[];
}) {
  const [state, action] = useActionState(editarVersao, EMPTY);
  const id = useId();
  const [legenda, setLegenda] = useState(base.caption);
  const [texto, setTexto] = useState(base.texto);
  const [capa, setCapa] = useState(base.capa);
  const [duracao, setDuracao] = useState(base.duracaoSeg === null ? '' : String(base.duracaoSeg));
  const [cenas, setCenas] = useState(base.ordemCenas.join('\n'));
  const [formato, setFormato] = useState(base.formato);
  const [canais, setCanais] = useState<string[]>(base.canais);
  const [imagem, setImagem] = useState(imagens.find((i) => i.art === base.art)?.id ?? imagens[0]?.id ?? '');

  const art = imagens.find((i) => i.id === imagem)?.art ?? base.art;
  const listaCenas = parseCenas(cenas);
  const ehVideo = formato === 'video_vertical';
  const formatoLabel = FORMATS.find((f) => f.value === formato)?.label ?? formato;
  const canaisLabel = CHANNELS.filter((c) => canais.includes(c.value))
    .map((c) => c.label)
    .join(', ');
  const err = (field: string) => `${id}-${field}-erro`;

  function alternarCanal(value: string, checked: boolean) {
    setCanais((atual) => (checked ? [...new Set([...atual, value])] : atual.filter((c) => c !== value)));
  }

  return (
    <div className={styles.editorLayout}>
      <form action={action} className={styles.form}>
        <input type="hidden" name="job" value={jobId} />
        <input type="hidden" name="base" value={base.id} />

        <fieldset className={styles.fieldset} aria-describedby={state.field === 'canais' ? err('canais') : undefined}>
          <legend className="label">Canais</legend>
          <div className={styles.choices}>
            {CHANNELS.map((c) => (
              <label key={c.value} className={styles.choice}>
                <input type="checkbox" name="canais" value={c.value} checked={canais.includes(c.value)} onChange={(e) => alternarCanal(c.value, e.target.checked)} />
                {c.label}
              </label>
            ))}
          </div>
          <FieldError id={err('canais')} state={state} field="canais" />
        </fieldset>

        <fieldset className={styles.fieldset} aria-describedby={state.field === 'formato' ? err('formato') : undefined}>
          <legend className="label">Formato</legend>
          <div className={styles.choices}>
            {FORMATS.map((f) => (
              <label key={f.value} className={styles.choice}>
                <input type="radio" name="formato" value={f.value} checked={formato === f.value} onChange={() => setFormato(f.value)} />
                {f.label}
              </label>
            ))}
          </div>
          <FieldError id={err('formato')} state={state} field="formato" />
        </fieldset>

        {imagens.length > 0 && (
          <div className="field">
            <label htmlFor={`${id}-imagem`} className="label">
              Imagem de referência
            </label>
            <select id={`${id}-imagem`} name="imagem" className="select" value={imagem} onChange={(e) => setImagem(e.target.value)}>
              {imagens.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="field">
          <label htmlFor={`${id}-legenda`} className="label">
            Legenda
          </label>
          <textarea
            id={`${id}-legenda`}
            name="legenda"
            className="textarea"
            maxLength={300}
            required
            value={legenda}
            onChange={(e) => setLegenda(e.target.value)}
            aria-invalid={state.field === 'legenda' || undefined}
            aria-describedby={state.field === 'legenda' ? err('legenda') : undefined}
          />
          <FieldError id={err('legenda')} state={state} field="legenda" />
        </div>

        <div className="field">
          <label htmlFor={`${id}-texto`} className="label">
            Texto na peça
          </label>
          <textarea
            id={`${id}-texto`}
            name="texto"
            className="textarea"
            maxLength={500}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-invalid={state.field === 'texto' || undefined}
            aria-describedby={state.field === 'texto' ? err('texto') : undefined}
          />
          <FieldError id={err('texto')} state={state} field="texto" />
        </div>

        <div className="field">
          <label htmlFor={`${id}-capa`} className="label">
            Capa
          </label>
          <input
            id={`${id}-capa`}
            name="capa"
            className="input"
            type="text"
            maxLength={80}
            value={capa}
            onChange={(e) => setCapa(e.target.value)}
            aria-invalid={state.field === 'capa' || undefined}
            aria-describedby={state.field === 'capa' ? err('capa') : undefined}
          />
          <FieldError id={err('capa')} state={state} field="capa" />
        </div>

        <div className="field">
          <label htmlFor={`${id}-duracao`} className="label">
            Duração do vídeo (segundos)
          </label>
          <input
            id={`${id}-duracao`}
            name="duracao"
            className="input"
            type="number"
            inputMode="numeric"
            min={3}
            max={180}
            step={1}
            value={duracao}
            onChange={(e) => setDuracao(e.target.value)}
            aria-invalid={state.field === 'duracao' || undefined}
            aria-describedby={state.field === 'duracao' ? err('duracao') : `${id}-duracao-ajuda`}
          />
          <p id={`${id}-duracao-ajuda`} className="hint">
            Obrigatória em vídeo vertical, de 3 a 180 segundos. Deixe em branco para post e anúncio.
          </p>
          <FieldError id={err('duracao')} state={state} field="duracao" />
        </div>

        <div className="field">
          <label htmlFor={`${id}-cenas`} className="label">
            Ordem das cenas
          </label>
          <textarea
            id={`${id}-cenas`}
            name="cenas"
            className="textarea"
            value={cenas}
            onChange={(e) => setCenas(e.target.value)}
            aria-invalid={state.field === 'cenas' || undefined}
            aria-describedby={state.field === 'cenas' ? err('cenas') : `${id}-cenas-ajuda`}
          />
          <p id={`${id}-cenas-ajuda`} className="hint">
            Uma cena por linha, na ordem em que aparecem. Só se aplica a vídeo.
          </p>
          <FieldError id={err('cenas')} state={state} field="cenas" />
        </div>

        <p className="hint">
          Cortes reais de vídeo dependem da montagem de vídeo, que não existe na prévia. Duração e ordem são registradas, não cortadas.
        </p>
        <Feedback state={state} />
        <SubmitButton pendingText="Salvando…">Salvar nova versão</SubmitButton>
      </form>

      <aside className={styles.preview} aria-label="Prévia antes de salvar">
        <p className="eyebrow">Prévia antes de salvar</p>
        <ProductArt art={art} alt={`Prévia de ${productName}`} className={styles.previewArt} />
        <p className={styles.previewCaption}>{legenda.trim() || 'Sem legenda ainda.'}</p>
        {texto.trim() && <p className={styles.meta}>Texto na peça: {texto.trim()}</p>}
        {capa.trim() && <p className={styles.meta}>Capa: {capa.trim()}</p>}
        {ehVideo && (
          <>
            <p className={styles.meta}>
              Vídeo de {duracao || '—'} s · {listaCenas.length} cena(s)
            </p>
            {listaCenas.length > 0 && (
              <ol className={styles.checkList}>
                {listaCenas.map((c, i) => (
                  <li key={`${i}-${c}`}>{c}</li>
                ))}
              </ol>
            )}
          </>
        )}
        <p className={styles.meta}>
          {formatoLabel}
          {canaisLabel ? ` · ${canaisLabel}` : ''}
        </p>
      </aside>
    </div>
  );
}
