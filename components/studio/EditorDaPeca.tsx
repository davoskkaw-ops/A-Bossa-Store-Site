'use client';

// Tela da peça: prévia à esquerda e, à direita, canais, formato, legenda, ajuste por texto e decisão.
// Na revisão, qualquer mudança vira "Salvar nova versão" antes de aprovar. No editor completo entram também
// foto, texto, capa, duração e cenas. Aprovar e agendar usam as ações já existentes; nada é publicado daqui.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useId, useState, startTransition, type FormEvent, type ReactNode } from 'react';
import { agendarPeca, aprovarPeca, editarVersao, type StudioState } from '@/app/actions/estudio';
import { TextField } from '@/components/store/Field';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { LIMITE_LEGENDA } from '@/lib/domain/content';
import { quadrosDaPeca } from '@/lib/domain/enquadramento';
import { interpretarAjuste, type Rascunho } from './ajuste';
import { CamposDeEnquadramento } from './Enquadramento';
import { Icone, MarcaCanal } from './Icones';
import { Previa } from './Previa';
import { cenasDaPrevia, type FotoComNome } from './PreviaDoCanal';
import { AreaTexto, Retorno, useFocoNoErro } from './StudioForms';
import styles from './studio.module.css';

export type ImagemEditor = FotoComNome;

export interface BaseEditor extends Rascunho {
  id: string;
  numero: number;
  /** Título e descrição do anúncio nesta versão. */
  titulo?: string;
  descricao?: string;
}

const VAZIO: StudioState = {};

const CANAIS = [
  { value: 'instagram', label: 'Instagram', social: true },
  { value: 'tiktok', label: 'TikTok', social: true },
  { value: 'google_ads', label: 'Google Ads', social: false },
  { value: 'meta_ads', label: 'Meta Ads', social: false },
];

const FORMATOS = [
  { value: 'video_vertical', label: 'Vídeo vertical · 9:16', proporcao: '9 / 16' },
  { value: 'post', label: 'Post · 4:5', proporcao: '4 / 5' },
  { value: 'anuncio', label: 'Anúncio · 1:1', proporcao: '1 / 1' },
];

function rascunhoDe(b: BaseEditor): Rascunho {
  return { legenda: b.legenda, texto: b.texto, capa: b.capa, duracao: b.duracao, cenas: b.cenas, formato: b.formato, canais: b.canais, imagem: b.imagem, enquadramentos: b.enquadramentos };
}

/** Horário de Brasília (UTC−03, sem horário de verão). */
function noFuturo(data: string, hora: string): boolean {
  const d = new Date(`${data}T${hora}:00-03:00`);
  return !Number.isNaN(d.getTime()) && d.getTime() > Date.now();
}

/** Aprova e, na sequência, agenda. A data é conferida antes para não aprovar sem conseguir agendar. */
async function aprovarEAgendar(_prev: StudioState, fd: FormData): Promise<StudioState> {
  if (fd.get('so_aprovar') !== '1') {
    const data = String(fd.get('data') ?? '');
    const hora = String(fd.get('horario') ?? '');
    if (!data) return { error: 'Informe a data.', field: 'data' };
    if (!hora) return { error: 'Informe o horário.', field: 'horario' };
    if (!noFuturo(data, hora)) return { error: 'O horário precisa ser no futuro (horário de Brasília).', field: 'horario' };
  }
  const aprovada = await aprovarPeca(VAZIO, fd);
  if (aprovada.error || fd.get('so_aprovar') === '1') return aprovada;
  const agendada = await agendarPeca(VAZIO, fd);
  if (agendada.error) return { error: `Peça aprovada, mas o horário não foi salvo. ${agendada.error}`, field: agendada.field };
  return { message: 'Peça aprovada e agendada. Horário de Brasília.' };
}

export function EditorDaPeca({
  modo,
  jobId,
  nome,
  situacao,
  pronta,
  base,
  imagens,
  cenasSugeridas,
  podeEditar,
  podeAprovar,
  editarHref,
  voltarHref,
  notaPrevia,
  children,
}: {
  modo: 'revisao' | 'edicao';
  jobId: string;
  nome: string;
  situacao: string;
  /** Pronta, aprovada, agendada ou publicada: o marcador fica em verde. */
  pronta: boolean;
  base: BaseEditor;
  imagens: ImagemEditor[];
  cenasSugeridas: string[];
  podeEditar: boolean;
  podeAprovar: boolean;
  editarHref: string;
  voltarHref: string;
  notaPrevia: string;
  /** Mensagem da situação atual (aprovada, agendada, rejeitada), no lugar dos botões de decisão. */
  children?: ReactNode;
}) {
  const id = useId();
  const router = useRouter();
  const [r, setR] = useState<Rascunho>(() => rascunhoDe(base));
  const [baseId, setBaseId] = useState(base.id);
  const [pedido, setPedido] = useState('');
  const [ajuste, setAjuste] = useState<{ mudancas: string[]; aviso?: string; antes?: Rascunho }>({ mudancas: [] });
  const [agendando, setAgendando] = useState(false);
  const [salvo, salvar, salvando] = useActionState(editarVersao, VAZIO);
  const [decisao, decidir, decidindo] = useActionState(aprovarEAgendar, VAZIO);
  const formSalvar = useFocoNoErro(salvo);
  const formDecidir = useFocoNoErro(decisao);

  // Versão nova salva, ou outra versão escolhida: os campos passam a mostrar essa versão.
  if (baseId !== base.id) {
    setBaseId(base.id);
    setR(rascunhoDe(base));
    setAjuste({ mudancas: [] });
  }

  useEffect(() => {
    if (salvo.message) router.replace(modo === 'revisao' ? voltarHref : editarHref, { scroll: false });
  }, [salvo, router, modo, voltarHref, editarHref]);

  const completo = modo === 'edicao';
  const mudou = JSON.stringify(r) !== JSON.stringify(rascunhoDe(base));
  const video = r.formato === 'video_vertical';
  const formato = FORMATOS.find((f) => f.value === r.formato) ?? FORMATOS[0]!;
  const escolhida = imagens.find((i) => i.id === r.imagem) ?? imagens[0];
  const cenasPrevia = video ? cenasDaPrevia(r.cenas, imagens, r.imagem) : escolhida ? [{ src: escolhida.src, label: escolhida.label }] : [];
  const social = r.formato !== 'anuncio';
  const canaisVisiveis = CANAIS.filter((c) => completo || c.social === social || r.canais.includes(c.value) || base.canais.includes(c.value));

  function mudar(parte: Partial<Rascunho>) {
    setR((x) => ({ ...x, ...parte }));
  }

  /** O enquadramento é da foto que saiu: a nova começa pelo recorte padrão. No vídeo ele vale para todas as cenas e fica. */
  function mudarFoto(imagem: string) {
    if (imagem !== r.imagem) mudar(video ? { imagem } : { imagem, enquadramentos: undefined });
  }

  function mudarFormato(valor: string) {
    if (valor !== 'video_vertical') mudar({ formato: valor, duracao: '', cenas: '' });
    else mudar({ formato: valor, duracao: base.duracao || '15', cenas: base.cenas || cenasSugeridas.join('\n') });
  }

  function aplicarAjuste(e: FormEvent) {
    e.preventDefault();
    if (!pedido.trim()) return setAjuste({ mudancas: [], aviso: 'Escreva o que quer mudar.' });
    const res = interpretarAjuste(pedido, r, escolhida?.src);
    if (res.mudancas.length) {
      setR(res.rascunho);
      setPedido('');
    }
    // O que não entrou aparece sempre, mesmo quando o resto do pedido foi aplicado.
    setAjuste({ mudancas: res.mudancas, aviso: res.aviso, antes: r });
  }

  function enviar(e: FormEvent<HTMLFormElement>, acao: (fd: FormData) => void) {
    e.preventDefault();
    const botao = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const fd = new FormData(e.currentTarget);
    if (botao?.name) fd.set(botao.name, botao.value);
    startTransition(() => acao(fd));
  }

  const erro = (campo: string) => (salvo.field === campo ? salvo.error : undefined);
  const erroDecisao = (campo: string) => (decisao.field === campo ? decisao.error : undefined);

  return (
    <div className={styles.editor}>
      <div>
        <Previa
          key={`${r.formato}-${base.id}`}
          cenas={cenasPrevia}
          duracao={Number(r.duracao) || 15}
          formato={r.formato}
          canais={r.canais}
          titulo={base.titulo ?? nome}
          descricao={base.descricao}
          proporcao={formato.proporcao}
          alt={`Prévia de ${nome}`}
          texto={r.texto.trim()}
          capa={r.capa.trim()}
          enquadramentos={r.enquadramentos}
          miniaturas={imagens.slice(0, 4).map((i) => ({ src: i.src, label: i.label }))}
          ativa={Math.max(0, imagens.findIndex((i) => i.id === r.imagem))}
          aoEscolher={podeEditar ? (i) => mudarFoto(imagens[i]?.id ?? r.imagem) : undefined}
        />
        <p className={styles.notaPrevia}>{notaPrevia}</p>
      </div>

      <div className={styles.ficha}>
        <h2 className={styles.fichaNome}>{nome}</h2>
        <p className={styles.fichaSituacao}>
          <span className={`${styles.situacao} ${pronta ? styles.situacaoOk : ''}`}>
            {pronta && <Icone nome="confere" />}
            {situacao}
          </span>
          <span>Versão {base.numero}</span>
        </p>

        <form ref={formSalvar} id={`${id}-salvar`} action={salvar} onSubmit={(e) => enviar(e, salvar)} noValidate>
          <input type="hidden" name="job" value={jobId} />
          <input type="hidden" name="base" value={base.id} />
          <input type="hidden" name="imagem" value={r.imagem} />
          <input type="hidden" name="enquadramentos" value={JSON.stringify(r.enquadramentos ?? {})} />
          {!completo && (
            <>
              <input type="hidden" name="texto" value={r.texto} />
              <input type="hidden" name="capa" value={r.capa} />
              <input type="hidden" name="duracao" value={r.duracao} />
              <input type="hidden" name="cenas" value={r.cenas} />
            </>
          )}
          <fieldset disabled={!podeEditar} className={styles.grupo}>
            <fieldset className={styles.grupo} aria-describedby={erro('canais') ? `${id}-canais-erro` : undefined}>
              <legend className={styles.rotulo}>Canais</legend>
              <div className={styles.canais}>
                {canaisVisiveis.map((c) => (
                  <label key={c.value} className={styles.canal}>
                    <input
                      type="checkbox"
                      name="canais"
                      value={c.value}
                      checked={r.canais.includes(c.value)}
                      onChange={(e) =>
                        mudar({ canais: e.target.checked ? [...r.canais, c.value] : r.canais.filter((x) => x !== c.value) })
                      }
                    />
                    <MarcaCanal canal={c.value} />
                    <span>{c.label}</span>
                    <span className={styles.canalMarca}>
                      <Icone nome="confere" />
                    </span>
                  </label>
                ))}
              </div>
              {erro('canais') && (
                <p id={`${id}-canais-erro`} className="field-error">
                  {erro('canais')}
                </p>
              )}
            </fieldset>

            <div className={styles.campo}>
              <label htmlFor={`${id}-formato`} className={styles.rotulo}>
                Formato
              </label>
              <span className={styles.selecao}>
                <select id={`${id}-formato`} name="formato" value={r.formato} onChange={(e) => mudarFormato(e.target.value)}>
                  {FORMATOS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <Icone nome="baixo" />
              </span>
              {erro('formato') && <p className="field-error">{erro('formato')}</p>}
            </div>

            <div className={styles.campo}>
              <label htmlFor={`${id}-legenda`} className={styles.rotulo}>
                Legenda
              </label>
              <span className={styles.legenda}>
                <textarea
                  id={`${id}-legenda`}
                  name="legenda"
                  maxLength={LIMITE_LEGENDA}
                  rows={2}
                  value={r.legenda}
                  onChange={(e) => mudar({ legenda: e.target.value })}
                  aria-invalid={erro('legenda') ? true : undefined}
                  aria-describedby={`${id}-contador${erro('legenda') ? ` ${id}-legenda-erro` : ''}`}
                />
                <span id={`${id}-contador`} className={styles.contador}>
                  <span aria-hidden="true">
                    {r.legenda.length} / {LIMITE_LEGENDA.toLocaleString('pt-BR')}
                  </span>
                  <span className="sr-only">
                    {r.legenda.length} de {LIMITE_LEGENDA.toLocaleString('pt-BR')} caracteres
                  </span>
                </span>
              </span>
              {erro('legenda') && (
                <p id={`${id}-legenda-erro`} className="field-error">
                  {erro('legenda')}
                </p>
              )}
            </div>

            {completo && (
              <div className={styles.extras}>
                {imagens.length > 1 && (
                  <fieldset className={styles.grupo}>
                    <legend className={styles.rotulo}>{video ? 'Foto da peça' : 'Foto'}</legend>
                    <div className={styles.fotos}>
                      {imagens.map((i) => (
                        <button
                          key={i.id}
                          type="button"
                          className={styles.foto}
                          aria-pressed={i.id === r.imagem}
                          aria-label={i.label}
                          onClick={() => mudarFoto(i.id)}
                        >
                          <FotoPeca src={i.src} alt="" proporcao="1 / 1" sizes="80px" />
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}
                {escolhida && (
                  <CamposDeEnquadramento
                    quadros={quadrosDaPeca(r.formato, r.canais)}
                    valores={r.enquadramentos}
                    src={escolhida.src}
                    fotos={video ? imagens.map((i) => i.medida) : [escolhida.medida]}
                    naTela={imagens.filter((i) => cenasPrevia.some((c) => c.src === i.src)).map((i) => i.medida)}
                    erro={erro('enquadramento')}
                    aoMudar={(enquadramentos) => mudar({ enquadramentos })}
                  />
                )}
                <TextField id={`${id}-texto`} name="texto" label="Texto na peça (opcional)" maxLength={500} value={r.texto} onChange={(e) => mudar({ texto: e.target.value })} error={erro('texto')} />
                <TextField id={`${id}-capa`} name="capa" label="Texto da capa (opcional)" maxLength={80} value={r.capa} onChange={(e) => mudar({ capa: e.target.value })} error={erro('capa')} />
                {video ? (
                  <>
                    <TextField
                      id={`${id}-duracao`}
                      name="duracao"
                      type="number"
                      inputMode="numeric"
                      min={3}
                      max={180}
                      step={1}
                      label="Duração em segundos"
                      hint="De 3 a 180 segundos, divididos por igual entre as cenas."
                      value={r.duracao}
                      onChange={(e) => mudar({ duracao: e.target.value })}
                      error={erro('duracao')}
                    />
                    <AreaTexto
                      id={`${id}-cenas`}
                      name="cenas"
                      label="Ordem das cenas"
                      hint="Uma cena por linha, na ordem em que aparecem. Até 12 cenas."
                      rows={5}
                      value={r.cenas}
                      onChange={(e) => mudar({ cenas: e.target.value })}
                      error={erro('cenas')}
                    />
                  </>
                ) : (
                  <>
                    <input type="hidden" name="duracao" value="" />
                    <input type="hidden" name="cenas" value="" />
                  </>
                )}
              </div>
            )}
          </fieldset>
        </form>

        {podeEditar && (
          <form className={styles.campo} onSubmit={aplicarAjuste}>
            <label htmlFor={`${id}-ajuste`} className={styles.rotulo}>
              Ajustar com assistente
            </label>
            <span className={styles.assistente}>
              <input
                id={`${id}-ajuste`}
                type="text"
                maxLength={360}
                placeholder="Descreva a alteração"
                value={pedido}
                onChange={(e) => setPedido(e.target.value)}
                aria-describedby={`${id}-ajuste-retorno`}
              />
              <button type="submit" aria-label="Aplicar alteração na prévia">
                <Icone nome="enviar" />
              </button>
            </span>
            <p id={`${id}-ajuste-retorno`} className={styles.retornoAjuste} aria-live="polite">
              {ajuste.mudancas.length > 0 && (
                <>
                  Na prévia: {ajuste.mudancas.join('; ')}.{' '}
                  <button
                    type="button"
                    className={styles.linkBotao}
                    onClick={() => {
                      if (ajuste.antes) setR(ajuste.antes);
                      setAjuste({ mudancas: [] });
                    }}
                  >
                    Desfazer
                  </button>
                </>
              )}
              {ajuste.aviso && <span className={styles.ajusteAviso}>{ajuste.aviso}</span>}
            </p>
          </form>
        )}

        {salvo.error && !salvo.field && <Retorno state={salvo} />}
        {salvo.message && !mudou && !decisao.message && <Retorno state={salvo} />}
        {salvo.error && salvo.field && !completo && ['texto', 'capa', 'duracao', 'cenas', 'enquadramento'].includes(salvo.field) && <Retorno state={{ error: salvo.error }} />}

        {completo ? (
          <div className={styles.acoes}>
            <Link href={voltarHref} className={`btn ${styles.acao}`}>
              Voltar à revisão
            </Link>
            <button type="submit" form={`${id}-salvar`} className={`btn btn--primary ${styles.acao}`} disabled={salvando}>
              {salvando ? 'Salvando…' : 'Salvar nova versão'}
            </button>
          </div>
        ) : mudou ? (
          <>
            <div className={styles.acoes}>
              <button
                type="button"
                className={`btn ${styles.acao}`}
                onClick={() => {
                  setR(rascunhoDe(base));
                  setAjuste({ mudancas: [] });
                }}
              >
                Descartar mudanças
              </button>
              <button type="submit" form={`${id}-salvar`} className={`btn btn--primary ${styles.acao}`} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar nova versão'}
              </button>
            </div>
            <p className="hint">Salve antes de aprovar. A versão {base.numero} continua guardada.</p>
          </>
        ) : (
          (podeEditar || podeAprovar) && (
            <div className={styles.acoes}>
              {podeEditar && (
                <Link href={editarHref} className={`btn ${styles.acao}`}>
                  <Icone nome="editar" />
                  Editar
                </Link>
              )}
              {podeAprovar && (
                <button type="button" className={`btn btn--primary ${styles.acao}`} aria-expanded={agendando} aria-controls={`${id}-agenda`} onClick={() => setAgendando((x) => !x)}>
                  <Icone nome="calendario" />
                  Aprovar e agendar
                </button>
              )}
            </div>
          )
        )}

        {podeAprovar && !mudou && (
          <form ref={formDecidir} id={`${id}-agenda`} hidden={!agendando} className={styles.agenda} action={decidir} onSubmit={(e) => enviar(e, decidir)} noValidate>
            <input type="hidden" name="job" value={jobId} />
            <input type="hidden" name="versao" value={base.id} />
            <div className={styles.dupla}>
              <TextField id={`${id}-data`} name="data" type="date" label="Data" error={erroDecisao('data')} />
              <TextField id={`${id}-horario`} name="horario" type="time" label="Horário de Brasília" error={erroDecisao('horario')} />
            </div>
            <p className="hint">
              Você aprova a versão {base.numero}. Agendar não publica: a peça espera a conexão do canal e a autorização do responsável.
            </p>
            {decisao.error && !decisao.field && <Retorno state={decisao} />}
            <div className={styles.linhaAcoes}>
              <button type="submit" className="btn btn--primary" disabled={decidindo}>
                {decidindo ? 'Salvando…' : 'Confirmar aprovação e horário'}
              </button>
              <button type="submit" name="so_aprovar" value="1" className="btn btn--ghost" disabled={decidindo}>
                Aprovar sem horário
              </button>
            </div>
          </form>
        )}
        {decisao.message && (
          <p role="status" className="sr-only">
            {decisao.message}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
