'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from '@/app/admin/admin.module.css';
import cls from './admin.module.css';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { ProductArt } from '@/components/ui/ProductArt';
import { restaurarVersaoLookAction, salvarLookAction } from '@/app/actions/admin';
import { avisosLook, ART_LABEL } from '@/lib/services/admin-catalog';
import type { ArtKind, LookHotspot } from '@/lib/data/types';

export interface LookInicial {
  id: string;
  title: string;
  alt: string;
  art: ArtKind;
  published: boolean;
  hotspots: LookHotspot[];
}
export interface ProdutoLook { id: string; name: string; status: string }

/** Editor de look: toque na imagem para criar ou mover um número. Campos de posição para teclado. */
export function LookEditor({ look, produtos, temVersao }: { look: LookInicial; produtos: ProdutoLook[]; temVersao: boolean }) {
  const acao = useAcao();
  const router = useRouter();
  const [titulo, setTitulo] = useState(look.title);
  const [alt, setAlt] = useState(look.alt);
  const [publicado, setPublicado] = useState(look.published);
  const [versaoMovel, setVersaoMovel] = useState(false);
  const [marcadores, setMarcadores] = useState<LookHotspot[]>(look.hotspots);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [modo, setModo] = useState<'adicionar' | 'mover'>('adicionar');

  const avisos = avisosLook(marcadores, produtos.map((p) => ({ id: p.id, name: p.name, status: p.status as 'rascunho' | 'publicado' | 'arquivado' })));
  const nomeDo = (id: string) => produtos.find((p) => p.id === id)?.name ?? 'produto removido';

  function adicionarEm(pos: { x: number; y: number }) {
    const proximo = marcadores.reduce((acc, m) => Math.max(acc, m.n), 0) + 1;
    setMarcadores((atual) => [...atual, { n: proximo, productId: produtos[0]?.id ?? '', ...pos }]);
    setSelecionado(proximo);
  }

  function aoTocar(e: React.MouseEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    const pos = { x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 };
    if (modo === 'mover' && selecionado !== null) {
      setMarcadores((atual) => atual.map((m) => (m.n === selecionado ? { ...m, ...pos } : m)));
      return;
    }
    adicionarEm(pos);
  }

  function atualizar(n: number, patch: Partial<LookHotspot>) {
    setMarcadores((atual) => atual.map((m) => (m.n === n ? { ...m, ...patch } : m)));
  }

  function remover(n: number) {
    setMarcadores((atual) => atual.filter((m) => m.n !== n));
    setSelecionado(null);
  }

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    acao.executar(
      () => salvarLookAction({ id: look.id, title: titulo, alt, published: publicado, versaoMovelConferida: versaoMovel, hotspots: marcadores.map((m) => ({ n: m.n, productId: m.productId, x: m.x, y: m.y })) }),
    );
  }

  const selecionadoObj = marcadores.find((m) => m.n === selecionado) ?? null;

  return (
    <div className={styles.grid2} style={{ alignItems: 'start' }}>
      <div className={cls.stack}>
        <div className={cls.stage} onClick={aoTocar} role="presentation" aria-label="Imagem do look">
          <ProductArt art={look.art} className="" />
          {marcadores.map((m) => (
            <button
              key={m.n}
              type="button"
              className={cls.marker}
              style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
              aria-pressed={selecionado === m.n}
              aria-label={`Número ${m.n}: ${nomeDo(m.productId)}`}
              onClick={(ev) => { ev.stopPropagation(); setSelecionado(m.n); }}
            >
              <span className={cls.markerDot}>{m.n}</span>
            </button>
          ))}
        </div>
        <p className="hint" style={{ margin: 0 }}>
          Prévia do look. Modo atual: {modo === 'adicionar' ? 'toque na imagem para adicionar um número' : `toque para mover o número ${selecionado ?? '—'}`}.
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
        <div aria-label="Prévia em 390 px" style={{ width: 390, maxWidth: '100%', border: '1px dashed var(--cafe, #564036)', padding: 8 }}>
          <ProductArt art={look.art} className="" />
          <p className="hint" style={{ margin: '8px 0 0' }}>Prévia em 390 px. Confira os números sobre a foto antes de publicar.</p>
        </div>

        <fieldset className={styles.fieldset}>
          <legend>Números do look</legend>
          {marcadores.length === 0 ? <p className="muted" style={{ margin: 0 }}>Nenhum número ainda. Toque na imagem para adicionar.</p> : null}
          <ul className={cls.hotspotList}>
            {marcadores.map((m) => (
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
                    <input id={`x-${m.n}`} className="input" type="number" min={0} max={100} step={1} value={Math.round(m.x * 100)} onChange={(e) => atualizar(m.n, { x: Math.min(1, Math.max(0, Number(e.target.value) / 100)) })} />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor={`y-${m.n}`}>Posição vertical do número {m.n} (%)</label>
                    <input id={`y-${m.n}`} className="input" type="number" min={0} max={100} step={1} value={Math.round(m.y * 100)} onChange={(e) => atualizar(m.n, { y: Math.min(1, Math.max(0, Number(e.target.value) / 100)) })} />
                  </div>
                </div>
                <div className={cls.actions}>
                  <button type="button" className="btn btn--small" onClick={() => setSelecionado(m.n)} aria-pressed={selecionado === m.n}>Selecionar número {m.n}</button>
                  <button type="button" className="btn btn--small" onClick={() => remover(m.n)}>Remover número {m.n}</button>
                </div>
              </li>
            ))}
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
