'use client';

import { useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import cls from './admin.module.css';
import { OutraVersaoAoPublicar, RecarregarPagina, type MudancaDaVersao } from './OutraVersao';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { Foto, fotoInfo } from '@/components/ui/Foto';
import { SelectField, TextField } from '@/components/store/Field';
import { AreaField, Marcar } from './campos';
import { Miniatura } from './ui';
import {
  descartarRascunhoLookAction,
  publicarLookAction,
  restaurarVersaoLookAction,
  salvarLookAction,
  tirarLookDaLojaAction,
} from '@/app/actions/admin';
import { avisosLook } from '@/lib/services/admin-catalog';
import {
  ENQUADRAMENTO_PADRAO,
  enquadramentoDaTela,
  pontoNaImagem,
  pontoNoPalco,
  transformDoEnquadramento,
} from '@/lib/domain/framing';
import type { Enquadramento, LookHotspot, LookVersao } from '@/lib/data/types';

export interface LookEditavel {
  id: string;
  /** Fotografia do look (caminho-base). */
  src?: string;
  published: boolean;
  /** Versão em edição: o rascunho, quando existe; senão, a gravada. */
  edicao: LookVersao;
  /** Versão gravada: a que está na loja, ou a última salva quando o look está fora dela. */
  gravada: LookVersao;
  temRascunho: boolean;
}
export interface ProdutoLook { id: string; name: string; status: string; src?: string; cores: string[] }

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const arred = (v: number) => Math.round(v * 10000) / 10000;
const entre = (valor: string, min: number, max: number) => Math.min(max, Math.max(min, Number(valor) || 0));
const percentual = (v: number) => Math.round(v * 100);

/**
 * Editor de look sobre a fotografia publicada. Na vista de computador, o toque cria ou move um número;
 * na de celular, ajusta a posição do número selecionado. Salvar guarda um rascunho; a loja só muda ao publicar.
 */
export function LookEditor({ look: { edicao, gravada, ...look }, produtos, temVersao, reposicao, versao, recusa }: {
  look: LookEditavel;
  produtos: ProdutoLook[];
  temVersao: boolean;
  /** Muda a cada restauração ou descarte: os campos passam a mostrar a versão que ficou. */
  reposicao: string;
  /** Marca da versão gravada. */
  versao: string;
  /** O rascunho veio de uma publicação recusada: quem mudou o look antes, e quando. */
  recusa: MudancaDaVersao | null;
}) {
  const acao = useAcao();
  // A marca é a da versão que esta tela mostrou: só muda quando a própria tela grava ou repõe os campos.
  const [vista, setVista] = useState(versao);
  const [antiga, setAntiga] = useState(false);
  const [titulo, setTitulo] = useState(edicao.title);
  const [alt, setAlt] = useState(edicao.alt);
  // Começa desmarcada: a conferência vale para a versão que está sendo publicada agora.
  const [versaoMovel, setVersaoMovel] = useState(false);
  const [marcadores, setMarcadores] = useState<LookHotspot[]>(edicao.hotspots);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [modo, setModo] = useState<'adicionar' | 'mover'>('adicionar');
  const [enquadramento, setEnquadramento] = useState<Enquadramento>(edicao.frame ?? ENQUADRAMENTO_PADRAO);
  const [celularProprio, setCelularProprio] = useState(!!edicao.frameMobile);
  const [enquadramentoCelular, setEnquadramentoCelular] = useState<Enquadramento>(edicao.frameMobile ?? edicao.frame ?? ENQUADRAMENTO_PADRAO);
  const [tela, setTela] = useState<'computador' | 'celular'>('computador');
  const [vendoGravada, setVendoGravada] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [dica, setDica] = useState<string | null>(null);

  const [reposto, setReposto] = useState(reposicao);
  if (reposto !== reposicao) {
    setReposto(reposicao);
    setVista(versao);
    setAntiga(false);
    setTitulo(edicao.title);
    setAlt(edicao.alt);
    setVersaoMovel(false);
    setMarcadores(edicao.hotspots);
    setSelecionado(null);
    setModo('adicionar');
    setEnquadramento(edicao.frame ?? ENQUADRAMENTO_PADRAO);
    setCelularProprio(!!edicao.frameMobile);
    setEnquadramentoCelular(edicao.frameMobile ?? edicao.frame ?? ENQUADRAMENTO_PADRAO);
    setVendoGravada(false);
    setErros({});
    setDica(null);
  }

  const avisos = avisosLook(marcadores, produtos.map((p) => ({ id: p.id, name: p.name, status: p.status as 'rascunho' | 'publicado' | 'arquivado', variants: p.cores.map((color) => ({ color })) })));
  const nomeDo = (id: string) => produtos.find((p) => p.id === id)?.name ?? 'produto removido';
  // Sem enquadramento próprio no celular, vale o do computador (mesma regra do servidor e da vitrine).
  const enquadramentoNoCelular = enquadramentoDaTela({ frame: enquadramento, frameMobile: celularProprio ? enquadramentoCelular : undefined }, true);

  function adicionarEm(pos: { x: number; y: number }) {
    const proximo = marcadores.reduce((acc, m) => Math.max(acc, m.n), 0) + 1;
    setMarcadores((atual) => [...atual, { n: proximo, productId: produtos[0]?.id ?? '', ...pos }]);
    setSelecionado(proximo);
  }

  function aoTocar(e: React.MouseEvent<HTMLDivElement>) {
    if (vendoGravada) return;
    const r = e.currentTarget.getBoundingClientRect();
    const quadro = tela === 'celular' ? enquadramentoNoCelular : enquadramento;
    const img = pontoNaImagem({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }, quadro);
    const pos = { x: arred(clamp01(img.x)), y: arred(clamp01(img.y)) };
    if (tela === 'celular') {
      if (selecionado === null) return setDica('Selecione um número para ajustar a posição no celular.');
      setMarcadores((atual) => atual.map((m) => (m.n === selecionado ? { ...m, mobile: pos } : m)));
      return setDica(`Número ${selecionado}: posição no celular ajustada.`);
    }
    if (modo === 'mover' && selecionado !== null) {
      setMarcadores((atual) => atual.map((m) => (m.n === selecionado ? { ...m, ...pos } : m)));
      return setDica(`Número ${selecionado} movido.`);
    }
    adicionarEm(pos);
  }

  function atualizar(n: number, patch: Partial<LookHotspot>) {
    setMarcadores((atual) => atual.map((m) => (m.n === n ? { ...m, ...patch } : m)));
  }

  function ajustarCelular(n: number, eixo: 'x' | 'y', valor: string) {
    const v = arred(entre(valor, 0, 100) / 100);
    setMarcadores((atual) =>
      atual.map((m) => {
        if (m.n !== n) return m;
        const base = m.mobile ?? { x: m.x, y: m.y };
        return { ...m, mobile: eixo === 'x' ? { x: v, y: base.y } : { x: base.x, y: v } };
      }),
    );
  }

  function usarPosicaoDoComputador(n: number) {
    setMarcadores((atual) => atual.map((m) => (m.n === n ? { ...m, mobile: undefined } : m)));
  }

  function remover(n: number) {
    setMarcadores((atual) => atual.filter((m) => m.n !== n));
    setSelecionado(null);
  }

  function ajustarEnquadramento(alvo: 'computador' | 'celular', campo: 'zoom' | 'x' | 'y', valor: string) {
    const definir = alvo === 'computador' ? setEnquadramento : setEnquadramentoCelular;
    definir((atual) => {
      if (campo === 'zoom') return { ...atual, scale: entre(valor, 100, 300) / 100 };
      if (campo === 'x') return { ...atual, offsetX: entre(valor, -50, 50) / 100 };
      return { ...atual, offsetY: entre(valor, -50, 50) / 100 };
    });
  }

  function enviar(acaoDoLook: typeof salvarLookAction) {
    setErros({});
    acao.executar(
      () => acaoDoLook({
        id: look.id,
        title: titulo,
        alt,
        versaoMovelConferida: versaoMovel,
        versaoVista: vista,
        enquadramento,
        enquadramentoMovel: celularProprio ? enquadramentoCelular : null,
        hotspots: marcadores.map((m) => ({ n: m.n, productId: m.productId, x: m.x, y: m.y, ...(m.mobile ? { mobile: m.mobile } : {}), ...(m.color ? { color: m.color } : {}) })),
      }),
      // A conferência valia para a versão que acabou de ser publicada.
      (r) => {
        if (acaoDoLook === publicarLookAction) setVersaoMovel(false);
        if (r.id) setVista(r.id);
      },
      (r) => {
        setErros(r?.erros ?? {});
        setAntiga(!!r?.erros?.versao);
      },
    );
  }

  const info = fotoInfo(look.src);
  const celular = tela === 'celular';
  // A comparação mostra números e enquadramento da versão gravada, sem os ajustes desta tela.
  const vistos = vendoGravada ? gravada.hotspots : marcadores;
  const quadro = vendoGravada ? enquadramentoDaTela(gravada, celular) : celular ? enquadramentoNoCelular : enquadramento;

  function camposEnquadramento(alvo: 'computador' | 'celular', valor: Enquadramento) {
    const p = alvo === 'computador' ? 'enq' : 'enq-cel';
    return (
      <div className={styles.formGrid}>
        <TextField id={`${p}-zoom`} label="Zoom, de 100 a 300%" type="number" min={100} max={300} step={5} value={percentual(valor.scale)} onChange={(e) => ajustarEnquadramento(alvo, 'zoom', e.target.value)} />
        <TextField id={`${p}-x`} label="Horizontal, de -50 a 50%" type="number" min={-50} max={50} step={1} value={percentual(valor.offsetX)} onChange={(e) => ajustarEnquadramento(alvo, 'x', e.target.value)} />
        <TextField id={`${p}-y`} label="Vertical, de -50 a 50%" type="number" min={-50} max={50} step={1} value={percentual(valor.offsetY)} onChange={(e) => ajustarEnquadramento(alvo, 'y', e.target.value)} />
      </div>
    );
  }

  return (
    <div className={styles.grid2} data-editor="">
      <div className={cls.palcoBloco}>
        <div className={cls.alternar} role="group" aria-label="Tela da prévia">
          <button type="button" aria-pressed={!celular} onClick={() => setTela('computador')}>Computador</button>
          <button type="button" aria-pressed={celular} onClick={() => setTela('celular')}>Celular</button>
        </div>
        <div className={cls.palcoFundo}>
          <div
            className={cls.palco}
            data-tela={tela}
            data-leitura={vendoGravada}
            style={{ aspectRatio: info ? `${info.w} / ${info.h}` : '3 / 4' }}
            onClick={aoTocar}
            role="group"
            aria-label={`Fotografia do look, ${celular ? 'celular' : 'computador'}`}
          >
            <div className={cls.quadroFoto} style={{ transform: transformDoEnquadramento(quadro) }}>
              {look.src ? <Foto src={look.src} alt={alt} sizes="(min-width: 1180px) 30vw, 80vw" priority /> : <Miniatura />}
            </div>
            {vistos.map((m) => {
              const p = pontoNoPalco(celular && m.mobile ? m.mobile : { x: m.x, y: m.y }, quadro);
              return (
                <button
                  key={m.n}
                  type="button"
                  className={cls.marker}
                  style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
                  aria-pressed={selecionado === m.n}
                  aria-label={`Número ${m.n}: ${nomeDo(m.productId)}`}
                  onClick={(ev) => { ev.stopPropagation(); setSelecionado(m.n); }}
                >
                  <span className={cls.markerDot}>{m.n}</span>
                </button>
              );
            })}
          </div>
        </div>
        {!celular && !vendoGravada ? (
          <div className={cls.alternar} role="group" aria-label="Ao tocar na foto">
            <button type="button" aria-pressed={modo === 'adicionar'} onClick={() => setModo('adicionar')}>Marcar peça</button>
            <button type="button" aria-pressed={modo === 'mover'} disabled={selecionado === null} onClick={() => setModo('mover')}>Mover número {selecionado ?? ''}</button>
          </div>
        ) : null}
        <p className="hint" role="status" style={{ margin: 0 }}>
          {vendoGravada
            ? `Esta é a versão ${look.published ? 'que está na loja' : 'salva'}. Volte à edição para continuar.`
            : dica ?? (celular ? 'Selecione um número e toque na foto para posicioná-lo no celular.' : modo === 'adicionar' ? 'Toque na foto para marcar uma peça.' : `Toque na foto para mover o número ${selecionado ?? ''}.`)}
        </p>
        <div className={cls.actions}>
          <button type="button" className={cls.botaoFoto} aria-pressed={vendoGravada} onClick={() => setVendoGravada((x) => !x)}>
            {vendoGravada ? 'Voltar à edição' : look.published ? 'Comparar com a loja' : 'Comparar com a versão salva'}
          </button>
          {!vendoGravada ? <button type="button" className={cls.botaoFoto} onClick={() => adicionarEm({ x: 0.5, y: 0.5 })}>Marcar no centro</button> : null}
        </div>
        {avisos.length > 0 ? (
          <ul className="notice notice--alerta" style={{ margin: 0, paddingLeft: 36 }} aria-label="Avisos do look">
            {avisos.map((a) => <li key={a}>{a}</li>)}
          </ul>
        ) : null}
      </div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          enviar(salvarLookAction);
        }}
      >
        <fieldset className={styles.fieldset}>
          <legend>Peças marcadas</legend>
          {marcadores.length === 0 ? <p style={{ margin: 0 }}>Nenhuma peça marcada ainda.</p> : null}
          <ol className={cls.itens}>
            {marcadores.map((m) => {
              const cel = m.mobile ?? { x: m.x, y: m.y };
              const peca = produtos.find((p) => p.id === m.productId);
              const cores = peca?.cores ?? [];
              const corSumida = !!m.color && !cores.includes(m.color);
              return (
                <li key={m.n} className={cls.item} data-selecionado={selecionado === m.n}>
                  <div className={styles.peca} style={{ marginBottom: 14 }}>
                    <Miniatura src={peca?.src} />
                    <div>
                      <p className={cls.itemTitulo} style={{ margin: 0 }}>{m.n}. {nomeDo(m.productId)}</p>
                      <div className={cls.actions}>
                        <button type="button" className={cls.botaoFoto} onClick={() => setSelecionado(m.n)} aria-pressed={selecionado === m.n} aria-label={`Selecionar o número ${m.n}`}>Selecionar</button>
                        <button type="button" className={cls.botaoFoto} onClick={() => remover(m.n)} aria-label={`Remover o número ${m.n}`}>Remover</button>
                      </div>
                    </div>
                  </div>
                  <SelectField id={`num-${m.n}`} label={`Peça do número ${m.n}`} value={m.productId} onChange={(e) => atualizar(m.n, { productId: e.target.value, color: undefined })} onFocus={() => setSelecionado(m.n)}>
                    {produtos.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status === 'publicado' ? '' : ` (${p.status})`}</option>)}
                  </SelectField>
                  {cores.length > 1 || corSumida ? (
                    <SelectField id={`cor-num-${m.n}`} label={`Cor do número ${m.n} na foto`} value={m.color ?? ''} onChange={(e) => atualizar(m.n, { color: e.target.value || undefined })} onFocus={() => setSelecionado(m.n)} error={corSumida ? `A cor ${m.color} não existe mais nesta peça. Escolha outra.` : undefined}>
                      <option value="">{cores.length > 0 ? `Sem cor associada (abre em ${cores[0]})` : 'Sem cor associada'}</option>
                      {corSumida ? <option value={m.color}>{m.color} (não existe mais)</option> : null}
                      {cores.map((c) => <option key={c} value={c}>{c}</option>)}
                    </SelectField>
                  ) : null}
                  <div className={cls.posicoes}>
                    <TextField id={`x-${m.n}`} label="Horizontal, %" type="number" min={0} max={100} step={1} value={percentual(m.x)} onChange={(e) => atualizar(m.n, { x: entre(e.target.value, 0, 100) / 100 })} />
                    <TextField id={`y-${m.n}`} label="Vertical, %" type="number" min={0} max={100} step={1} value={percentual(m.y)} onChange={(e) => atualizar(m.n, { y: entre(e.target.value, 0, 100) / 100 })} />
                    <TextField id={`cx-${m.n}`} label="Celular, horizontal %" type="number" min={0} max={100} step={1} value={percentual(cel.x)} onChange={(e) => ajustarCelular(m.n, 'x', e.target.value)} />
                    <TextField id={`cy-${m.n}`} label="Celular, vertical %" type="number" min={0} max={100} step={1} value={percentual(cel.y)} onChange={(e) => ajustarCelular(m.n, 'y', e.target.value)} />
                  </div>
                  {m.mobile ? <button type="button" className={cls.botaoFoto} onClick={() => usarPosicaoDoComputador(m.n)}>Usar no celular a posição do computador</button> : null}
                </li>
              );
            })}
          </ol>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend>Textos</legend>
          <TextField id="look-titulo" label="Título do look *" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} error={erros.title} />
          <AreaField id="look-alt" label="Texto alternativo *" value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={200} error={erros.alt} hint="Descreva a foto para quem usa leitor de tela." />
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend>Enquadramento no computador</legend>
          {camposEnquadramento('computador', enquadramento)}
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend>Enquadramento no celular</legend>
          <Marcar checked={celularProprio} onChange={(e) => setCelularProprio(e.target.checked)}>Usar um enquadramento próprio no celular</Marcar>
          {celularProprio ? camposEnquadramento('celular', enquadramentoCelular) : null}
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend>Publicação</legend>
          <p style={{ margin: '0 0 10px' }}>
            {!look.published
              ? 'Este look está fora da loja.'
              : look.temRascunho
                ? 'Você está editando um rascunho. A loja continua com a versão publicada.'
                : 'Esta é a versão que está na loja.'}
          </p>
          <Marcar checked={versaoMovel} onChange={(e) => setVersaoMovel(e.target.checked)}>Conferi a versão do celular</Marcar>
          {!versaoMovel ? <p className="hint" style={{ margin: '4px 0 0' }}>Para publicar, veja a prévia em Celular e marque a opção acima.</p> : null}
        </fieldset>

        {recusa && look.temRascunho ? <OutraVersaoAoPublicar mudanca={recusa} oque="este look" /> : null}
        <StatusMsg aviso={acao.aviso} />
        {antiga && acao.aviso?.tipo === 'erro' ? <RecarregarPagina /> : null}
        <div className={cls.publicar}>
          <button type="button" className="btn btn--primary" disabled={acao.pendente} onClick={() => enviar(publicarLookAction)}>Publicar look</button>
          <button type="submit" className="btn" disabled={acao.pendente}>Salvar rascunho</button>
          {look.temRascunho || !look.published ? (
            <a className={styles.linkAcao} href={`/admin/vitrine/previa?look=${look.id}`} target="_blank" rel="noreferrer">
              Ver a prévia do rascunho salvo<span className="sr-only"> (abre em outra aba)</span>
            </a>
          ) : null}
          {look.temRascunho ? (
            <button type="button" className={cls.botaoFoto} disabled={acao.pendente} onClick={() => acao.executar(() => descartarRascunhoLookAction(look.id))}>
              Descartar rascunho
            </button>
          ) : null}
          {temVersao ? (
            <button type="button" className={cls.botaoFoto} disabled={acao.pendente} onClick={() => acao.executar(() => restaurarVersaoLookAction(look.id))}>
              Restaurar versão anterior
            </button>
          ) : null}
          {look.published ? (
            <button type="button" className={cls.botaoFoto} disabled={acao.pendente} onClick={() => acao.executar(() => tirarLookDaLojaAction(look.id), (r) => r.id && setVista(r.id))}>
              Tirar da loja
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
