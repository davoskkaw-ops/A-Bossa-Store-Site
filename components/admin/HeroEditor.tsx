'use client';

import { useState } from 'react';
import cls from './admin.module.css';
import styles from '@/app/admin/admin.module.css';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { salvarVitrineAction } from '@/app/actions/admin';
import type { PosicaoFoto } from '@/lib/data/types';

export interface MomentoEditavel {
  id: string;
  productId: string;
  productName: string;
  alt: string;
  publicado: boolean;
  titulo: string;
  subtitulo: string;
  /** Foco da foto por tela, em percentual (0 a 100). */
  enquadramento: PosicaoFoto;
}
export interface ProdutoOpcao { id: string; name: string; status: string }

const limite = (v: string) => Math.min(100, Math.max(0, Number(v) || 0));

/** Ordem dos quatro momentos da abertura: botões de subir e descer (sem arrastar), 44 px de alvo. */
export function HeroEditor({ momentos: inicial, produtos }: { momentos: MomentoEditavel[]; produtos: ProdutoOpcao[] }) {
  const acao = useAcao();
  const [itens, setItens] = useState<MomentoEditavel[]>(inicial);

  const mover = (i: number, d: -1 | 1) =>
    setItens((atual) => {
      const j = i + d;
      if (j < 0 || j >= atual.length) return atual;
      const copia = [...atual];
      [copia[i], copia[j]] = [copia[j], copia[i]];
      return copia;
    });
  const alterar = (i: number, patch: Partial<MomentoEditavel>) =>
    setItens((atual) => atual.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
  const alterarFoco = (i: number, tela: 'desktop' | 'mobile', eixo: 'x' | 'y', valor: string) =>
    setItens((atual) =>
      atual.map((x, idx) => {
        if (idx !== i) return x;
        const alvo = x.enquadramento[tela];
        return { ...x, enquadramento: { ...x.enquadramento, [tela]: { ...alvo, [eixo]: limite(valor) } } };
      }),
    );

  return (
    <div className={styles.stack}>
      <StatusMsg aviso={acao.aviso} />
      <ol className={cls.hotspotList} aria-label="Momentos da abertura, na ordem de exibição">
        {itens.map((m, i) => {
          const produto = produtos.find((p) => p.id === m.productId);
          return (
            <li key={m.id} className={cls.hotspotItem}>
              <p style={{ margin: '0 0 8px', fontWeight: 500 }}>Momento {i + 1} · {m.productName}</p>
              <div className={styles.formGrid}>
                <div className="field">
                  <label className="label" htmlFor={`prod-${m.id}`}>Produto</label>
                  <select id={`prod-${m.id}`} className="select" value={m.productId} onChange={(e) => {
                    const nome = produtos.find((p) => p.id === e.target.value)?.name ?? m.productName;
                    alterar(i, { productId: e.target.value, productName: nome, alt: nome });
                  }}>
                    {produtos.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.status})</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor={`alt-${m.id}`}>Texto alternativo</label>
                  <input id={`alt-${m.id}`} className="input" value={m.alt} onChange={(e) => alterar(i, { alt: e.target.value })} maxLength={160} />
                </div>
                <div className="field">
                  <label className="label" htmlFor={`titulo-${m.id}`}>Título na tela</label>
                  <input id={`titulo-${m.id}`} className="input" value={m.titulo} onChange={(e) => alterar(i, { titulo: e.target.value })} maxLength={120} />
                </div>
                <div className="field">
                  <label className="label" htmlFor={`subtitulo-${m.id}`}>Texto de apoio</label>
                  <input id={`subtitulo-${m.id}`} className="input" value={m.subtitulo} onChange={(e) => alterar(i, { subtitulo: e.target.value })} maxLength={240} />
                </div>
              </div>
              <fieldset className={styles.fieldset}>
                <legend>Enquadramento da foto (0 a 100%)</legend>
                <div className={styles.formGrid}>
                  {(['desktop', 'mobile'] as const).flatMap((tela) =>
                    (['x', 'y'] as const).map((eixo) => {
                      const rotulo = tela === 'desktop' ? 'Computador' : 'Celular';
                      const eixoTxt = eixo === 'x' ? 'horizontal' : 'vertical';
                      const id = `foco-${tela}-${eixo}-${m.id}`;
                      return (
                        <div className="field" key={id}>
                          <label className="label" htmlFor={id}>{rotulo}: foco {eixoTxt} (%)</label>
                          <input
                            id={id}
                            className="input"
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            value={m.enquadramento[tela][eixo]}
                            onChange={(e) => alterarFoco(i, tela, eixo, e.target.value)}
                          />
                        </div>
                      );
                    }),
                  )}
                </div>
                <span className="hint">50% é o centro da foto. Ajuste para não cortar o rosto ou o produto em cada tela.</span>
              </fieldset>
              <label className={cls.checkboxLine}>
                <input type="checkbox" checked={m.publicado} onChange={(e) => alterar(i, { publicado: e.target.checked })} />
                Publicado na abertura
              </label>
              {m.publicado && produto && produto.status !== 'publicado' ? (
                <p className="field-error" role="alert" style={{ margin: '4px 0 0' }}>{produto.name} não está publicado. Publique o produto ou despublique este momento.</p>
              ) : null}
              <div className={cls.actions} style={{ marginTop: 10 }}>
                <button type="button" className="btn btn--small" disabled={i === 0} onClick={() => mover(i, -1)}>Subir momento {i + 1}</button>
                <button type="button" className="btn btn--small" disabled={i === itens.length - 1} onClick={() => mover(i, 1)}>Descer momento {i + 1}</button>
              </div>
            </li>
          );
        })}
      </ol>
      <div>
        <button
          type="button"
          className="btn btn--primary"
          disabled={acao.pendente}
          onClick={() =>
            acao.executar(() =>
              salvarVitrineAction(itens.map((m, i) => ({ id: m.id, productId: m.productId, ordem: i + 1, alt: m.alt, publicado: m.publicado, titulo: m.titulo, subtitulo: m.subtitulo, enquadramento: m.enquadramento }))),
            )
          }
        >
          Salvar ordem e publicação
        </button>
      </div>
    </div>
  );
}
