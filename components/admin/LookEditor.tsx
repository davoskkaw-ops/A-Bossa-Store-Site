'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from '@/app/admin/admin.module.css';
import cls from './admin.module.css';
import storeStyles from '@/components/store/store.module.css';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { ProductArt } from '@/components/ui/ProductArt';
import { restaurarVersaoLookAction, salvarLookAction } from '@/app/actions/admin';
import { avisosLook, ART_LABEL } from '@/lib/services/admin-catalog';
import {
  ENQUADRAMENTO_PADRAO,
  enquadramentoDaTela,
  pontoNaImagem,
  pontoNoPalco,
  transformDoEnquadramento,
} from '@/lib/domain/framing';
import type { ArtKind, Enquadramento, LookHotspot } from '@/lib/data/types';

export interface LookInicial {
  id: string;
  title: string;
  alt: string;
  art: ArtKind;
  published: boolean;
  hotspots: LookHotspot[];
  frame?: Enquadramento;
  frameMobile?: Enquadramento;
}
export interface ProdutoLook { id: string; name: string; status: string }

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const arred = (v: number) => Math.round(v * 10000) / 10000;
const entre = (valor: string, min: number, max: number) => Math.min(max, Math.max(min, Number(valor) || 0));
const percentual = (v: number) => Math.round(v * 100);

/**
 * Editor de look. No computador, toque na imagem para criar ou mover um número.
 * Na prévia de 390 px (mesma marcação da vitrine), toque com um número selecionado para ajustar a posição no celular.
 */
export function LookEditor({ look, produtos, temVersao }: { look: LookInicial; produtos: ProdutoLook[]; temVersao: boolean }) {
  const acao = useAcao();
  const router = useRouter();
  const [titulo, setTitulo] = useState(look.title);
  const [alt, setAlt] = useState(look.alt);
  const [publicado, setPublicado] = useState(look.published);
  // Começa desmarcada: a conferência vale para a versão que está sendo publicada agora.
  const [versaoMovel, setVersaoMovel] = useState(false);
  const [marcadores, setMarcadores] = useState<LookHotspot[]>(look.hotspots);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [modo, setModo] = useState<'adicionar' | 'mover'>('adicionar');
  const [enquadramento, setEnquadramento] = useState<Enquadramento>(look.frame ?? ENQUADRAMENTO_PADRAO);
  const [celularProprio, setCelularProprio] = useState(!!look.frameMobile);
  const [enquadramentoCelular, setEnquadramentoCelular] = useState<Enquadramento>(look.frameMobile ?? look.frame ?? ENQUADRAMENTO_PADRAO);
  const [dica, setDica] = useState<string | null>(null);

  const avisos = avisosLook(marcadores, produtos.map((p) => ({ id: p.id, name: p.name, status: p.status as 'rascunho' | 'publicado' | 'arquivado' })));
  const nomeDo = (id: string) => produtos.find((p) => p.id === id)?.name ?? 'produto removido';
  // Sem enquadramento próprio no celular, vale o do computador (mesma regra do servidor e da vitrine).
  const enquadramentoNoCelular = enquadramentoDaTela({ frame: enquadramento, frameMobile: celularProprio ? enquadramentoCelular : undefined }, true);

  function adicionarEm(pos: { x: number; y: number }) {
    const proximo = marcadores.reduce((acc, m) => Math.max(acc, m.n), 0) + 1;
    setMarcadores((atual) => [...atual, { n: proximo, productId: produtos[0]?.id ?? '', ...pos }]);
    setSelecionado(proximo);
  }

  function aoTocar(e: React.MouseEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const img = pontoNaImagem({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }, enquadramento);
    const pos = { x: arred(clamp01(img.x)), y: arred(clamp01(img.y)) };
    if (modo === 'mover' && selecionado !== null) {
      setMarcadores((atual) => atual.map((m) => (m.n === selecionado ? { ...m, ...pos } : m)));
      return;
    }
    adicionarEm(pos);
  }

  function aoTocarCelular(e: React.MouseEvent<HTMLDivElement>) {
    if (selecionado === null) {
      setDica('Selecione um número na lista para ajustar a posição no celular.');
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const img = pontoNaImagem({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }, enquadramentoNoCelular);
    const pos = { x: arred(clamp01(img.x)), y: arred(clamp01(img.y)) };
    setMarcadores((atual) => atual.map((m) => (m.n === selecionado ? { ...m, mobile: pos } : m)));
    setDica(`Número ${selecionado}: posição no celular ajustada.`);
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
    setMarcadores((atual) => atual.map((m) => (m.n === n ? { n: m.n, productId: m.productId, x: m.x, y: m.y } : m)));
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

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    acao.executar(() =>
      salvarLookAction({
        id: look.id,
        title: titulo,
        alt,
        published: publicado,
        versaoMovelConferida: versaoMovel,
        enquadramento,
        enquadramentoMovel: celularProprio ? enquadramentoCelular : null,
        hotspots: marcadores.map((m) => ({ n: m.n, productId: m.productId, x: m.x, y: m.y, ...(m.mobile ? { mobile: m.mobile } : {}) })),
      }),
    );
  }

  const selecionadoObj = marcadores.find((m) => m.n === selecionado) ?? null;

  function camposEnquadramento(alvo: 'computador' | 'celular', valor: Enquadramento) {
    const p = alvo === 'computador' ? 'enq' : 'enq-cel';
    return (
      <div className={styles.formGrid}>
        <div className="field">
          <label className="label" htmlFor={`${p}-zoom`}>Zoom da foto (100 a 300%)</label>
          <input id={`${p}-zoom`} className="input" type="number" min={100} max={300} step={5} value={percentual(valor.scale)} onChange={(e) => ajustarEnquadramento(alvo, 'zoom', e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor={`${p}-x`}>Deslocamento horizontal (-50 a 50%)</label>
          <input id={`${p}-x`} className="input" type="number" min={-50} max={50} step={1} value={percentual(valor.offsetX)} onChange={(e) => ajustarEnquadramento(alvo, 'x', e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor={`${p}-y`}>Deslocamento vertical (-50 a 50%)</label>
          <input id={`${p}-y`} className="input" type="number" min={-50} max={50} step={1} value={percentual(valor.offsetY)} onChange={(e) => ajustarEnquadramento(alvo, 'y', e.target.value)} />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.grid2} style={{ alignItems: 'start' }}>
      <div className={cls.stack}>
        <div className={cls.stage} onClick={aoTocar} role="presentation" aria-label="Imagem do look">
          <div className={cls.frame} style={{ transform: transformDoEnquadramento(enquadramento) }}>
            <ProductArt art={look.art} className="" />
          </div>
          {marcadores.map((m) => {
            const p = pontoNoPalco(m, enquadramento);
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
        <p className="hint" style={{ margin: 0 }}>
          Prévia do computador. Modo atual: {modo === 'adicionar' ? 'toque na imagem para adicionar um número' : `toque para mover o número ${selecionado ?? '—'}`}.
        </p>
        <div className={cls.actions}>
          <button type="button" className="btn btn--small" aria-pressed={modo === 'adicionar'} onClick={() => setModo('adicionar')}>Modo: adicionar ao tocar</button>
          <button type="button" className="btn btn--small" onClick={() => adicionarEm({ x: 0.5, y: 0.5 })}>Adicionar número no centro</button>
          <button type="button" className="btn btn--small" aria-pressed={modo === 'mover'} disabled={selecionado === null} onClick={() => setModo('mover')}>Mover número selecionado</button>
        </div>
        {avisos.length > 0 ? (
          <ul className="notice notice--alerta" style={{ margin: 0, paddingLeft: 36 }} aria-label="Avisos do look">
            {avisos.map((a) => <li key={a}>{a}</li>)}
          </ul>
        ) : (
          <p className="notice notice--ok" style={{ margin: 0 }}>Sem avisos de vínculo ou número.</p>
        )}
      </div>

      <form onSubmit={salvar} className={cls.stack} noValidate>
        <StatusMsg aviso={acao.aviso} />
        <div className="field">
          <label className="label" htmlFor="look-titulo">Título do look (obrigatório)</label>
          <input id="look-titulo" className="input" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} />
        </div>
        <div className="field">
          <label className="label" htmlFor="look-alt">Texto alternativo (obrigatório)</label>
          <textarea id="look-alt" className="textarea" value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={200} />
          <span className="hint">Descreva a imagem para quem usa leitor de tela. Ilustração provisória: {ART_LABEL[look.art]}.</span>
        </div>
        <label className={cls.checkboxLine}>
          <input type="checkbox" checked={publicado} onChange={(e) => setPublicado(e.target.checked)} />
          Publicado na vitrine (só publica se não houver avisos)
        </label>
        <label className={cls.checkboxLine}>
          <input type="checkbox" checked={versaoMovel} onChange={(e) => setVersaoMovel(e.target.checked)} />
          Versão móvel (390 px) conferida. Obrigatório para publicar.
        </label>
        {publicado && !versaoMovel ? (
          <p className="field-error" role="alert" style={{ margin: 0 }}>Para publicar, confirme que a versão móvel (390 px) foi conferida.</p>
        ) : null}

        <fieldset className={styles.fieldset}>
          <legend>Enquadramento no computador</legend>
          {camposEnquadramento('computador', enquadramento)}
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend>Enquadramento no celular</legend>
          <label className={cls.checkboxLine}>
            <input type="checkbox" checked={celularProprio} onChange={(e) => setCelularProprio(e.target.checked)} />
            Celular com enquadramento próprio. Sem ele, vale o do computador.
          </label>
          {celularProprio ? camposEnquadramento('celular', enquadramentoCelular) : null}
        </fieldset>

        <div aria-label="Prévia em 390 px" className={storeStyles.lookStage} style={{ position: 'relative', top: 'auto', width: 390, maxWidth: '100%' }}>
          <div className={storeStyles.lookSlide} onClick={aoTocarCelular} role="presentation">
            <div className={storeStyles.lookImage} style={{ transform: transformDoEnquadramento(enquadramentoNoCelular) }}>
              <ProductArt art={look.art} alt="" />
            </div>
            {marcadores.map((m) => {
              const p = pontoNoPalco(m.mobile ?? { x: m.x, y: m.y }, enquadramentoNoCelular);
              return (
                <span
                  key={m.n}
                  className={`${storeStyles.hotspot} ${selecionado === m.n ? storeStyles.hotspotOn : ''}`}
                  style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, ['--i' as string]: m.n - 1, pointerEvents: 'none' }}
                  aria-hidden="true"
                >
                  {m.n}
                </span>
              );
            })}
          </div>
        </div>
        <p className="hint" style={{ margin: 0 }}>
          Prévia em 390 px, com a mesma marcação da vitrine. Com um número selecionado, toque aqui para posicioná-lo no celular.
        </p>
        {dica ? <p className="hint" role="status" style={{ margin: 0 }}>{dica}</p> : null}

        <fieldset className={styles.fieldset}>
          <legend>Números do look</legend>
          {marcadores.length === 0 ? <p className="muted" style={{ margin: 0 }}>Nenhum número ainda. Toque na imagem para adicionar.</p> : null}
          <ul className={cls.hotspotList}>
            {marcadores.map((m) => {
              const cel = m.mobile ?? { x: m.x, y: m.y };
              return (
                <li key={m.n} className={cls.hotspotItem} data-selecionado={selecionado === m.n}>
                  <div className={styles.formGrid}>
                    <div className="field">
                      <label className="label" htmlFor={`num-${m.n}`}>Produto do número {m.n}</label>
                      <select id={`num-${m.n}`} className="select" value={m.productId} onChange={(e) => atualizar(m.n, { productId: e.target.value })} onFocus={() => setSelecionado(m.n)}>
                        {produtos.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.status})</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label className="label" htmlFor={`x-${m.n}`}>Posição horizontal do número {m.n} (%)</label>
                      <input id={`x-${m.n}`} className="input" type="number" min={0} max={100} step={1} value={percentual(m.x)} onChange={(e) => atualizar(m.n, { x: entre(e.target.value, 0, 100) / 100 })} />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor={`y-${m.n}`}>Posição vertical do número {m.n} (%)</label>
                      <input id={`y-${m.n}`} className="input" type="number" min={0} max={100} step={1} value={percentual(m.y)} onChange={(e) => atualizar(m.n, { y: entre(e.target.value, 0, 100) / 100 })} />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor={`cx-${m.n}`}>Celular: horizontal do número {m.n} (%)</label>
                      <input id={`cx-${m.n}`} className="input" type="number" min={0} max={100} step={1} value={percentual(cel.x)} onChange={(e) => ajustarCelular(m.n, 'x', e.target.value)} />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor={`cy-${m.n}`}>Celular: vertical do número {m.n} (%)</label>
                      <input id={`cy-${m.n}`} className="input" type="number" min={0} max={100} step={1} value={percentual(cel.y)} onChange={(e) => ajustarCelular(m.n, 'y', e.target.value)} />
                    </div>
                  </div>
                  <span className="hint">{m.mobile ? 'Celular com posição própria.' : 'Celular usa a posição do computador.'}</span>
                  <div className={cls.actions}>
                    <button type="button" className="btn btn--small" onClick={() => setSelecionado(m.n)} aria-pressed={selecionado === m.n}>Selecionar número {m.n}</button>
                    {m.mobile ? <button type="button" className="btn btn--small" onClick={() => usarPosicaoDoComputador(m.n)}>Usar posição do computador no celular</button> : null}
                    <button type="button" className="btn btn--small" onClick={() => remover(m.n)}>Remover número {m.n}</button>
                  </div>
                </li>
              );
            })}
          </ul>
          {selecionadoObj ? <p className="hint" style={{ margin: '8px 0 0' }}>Número {selecionadoObj.n} selecionado.</p> : null}
        </fieldset>

        <div className={cls.actions}>
          <button type="submit" className="btn btn--primary" disabled={acao.pendente}>Salvar look</button>
          {temVersao ? (
            <button type="button" className="btn" disabled={acao.pendente} onClick={() => acao.executar(() => restaurarVersaoLookAction(look.id), () => router.refresh())}>
              Restaurar versão anterior
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
