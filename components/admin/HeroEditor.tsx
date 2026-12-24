'use client';

import Link from 'next/link';
import { useState } from 'react';
import cls from './admin.module.css';
import styles from '@/app/admin/admin.module.css';
import { SelectField, TextField } from '@/components/store/Field';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { Marcar } from './campos';
import { Miniatura } from './ui';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { salvarVitrineAction } from '@/app/actions/admin';
import type { PosicaoFoto } from '@/lib/data/types';

export interface MomentoEditavel {
  id: string;
  productId: string;
  /** Recorte próprio do momento. Vale enquanto a peça for a mesma. */
  src?: string;
  productName: string;
  alt: string;
  publicado: boolean;
  titulo: string;
  subtitulo: string;
  /** Foco da foto por tela, em percentual (0 a 100). */
  enquadramento: PosicaoFoto;
}
export interface ProdutoOpcao { id: string; name: string; status: string; src?: string }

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
    <div>
      <StatusMsg aviso={acao.aviso} />
      <ol className={cls.itens} aria-label="Destaques da abertura, na ordem de exibição">
        {itens.map((m, i) => {
          const produto = produtos.find((p) => p.id === m.productId);
          const original = inicial.find((x) => x.id === m.id);
          const src = (original?.productId === m.productId ? m.src : undefined) ?? produto?.src;
          return (
            <li key={m.id} className={`${cls.item} ${cls.comFoto}`}>
              <div className={cls.telas}>
                {src ? (['desktop', 'mobile'] as const).map((tela) => (
                  <figure key={tela} className={cls.tela} data-tela={tela}>
                    <FotoPeca
                      src={src}
                      alt={tela === 'desktop' ? m.alt : ''}
                      proporcao={tela === 'desktop' ? '16 / 11' : '9 / 16'}
                      sizes="180px"
                      foco={`${m.enquadramento[tela].x}% ${m.enquadramento[tela].y}%`}
                    />
                    <figcaption>{tela === 'desktop' ? 'Computador' : 'Celular'}</figcaption>
                  </figure>
                )) : <Miniatura />}
              </div>
              <div>
                <p className={cls.itemTitulo}>{i + 1}. {m.productName}</p>
                <div className={styles.formGrid} data-duas="">
                  <SelectField id={`prod-${m.id}`} label="Peça" value={m.productId} onChange={(e) => alterar(i, { productId: e.target.value, productName: produtos.find((p) => p.id === e.target.value)?.name ?? m.productName })}>
                    {produtos.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status === 'publicado' ? '' : ` (${p.status})`}</option>)}
                  </SelectField>
                  <TextField id={`alt-${m.id}`} label="Texto alternativo *" value={m.alt} onChange={(e) => alterar(i, { alt: e.target.value })} maxLength={160} error={m.alt.trim() ? undefined : 'Descreva a foto.'} />
                  <TextField id={`titulo-${m.id}`} label="Título na tela" value={m.titulo} onChange={(e) => alterar(i, { titulo: e.target.value })} maxLength={120} />
                  <TextField id={`subtitulo-${m.id}`} label="Texto de apoio" value={m.subtitulo} onChange={(e) => alterar(i, { subtitulo: e.target.value })} maxLength={240} />
                </div>
                <fieldset className={styles.fieldset} data-menor="true">
                  <legend>Recorte por tela, em % (50 é o centro)</legend>
                  <div className={styles.formGrid} data-duas="">
                    {(['desktop', 'mobile'] as const).flatMap((tela) =>
                      (['x', 'y'] as const).map((eixo) => {
                        const id = `foco-${tela}-${eixo}-${m.id}`;
                        return (
                          <TextField
                            key={id}
                            id={id}
                            label={`${tela === 'desktop' ? 'Computador' : 'Celular'}, ${eixo === 'x' ? 'horizontal' : 'vertical'}`}
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            value={m.enquadramento[tela][eixo]}
                            onChange={(e) => alterarFoco(i, tela, eixo, e.target.value)}
                          />
                        );
                      }),
                    )}
                  </div>
                </fieldset>
                <Marcar checked={m.publicado} onChange={(e) => alterar(i, { publicado: e.target.checked })}>Publicado na abertura</Marcar>
                {m.publicado && produto && produto.status !== 'publicado' ? (
                  <p className={cls.erro} role="alert">{produto.name} não está publicada na loja. Publique a peça ou desmarque este destaque.</p>
                ) : null}
                <div className={cls.actions}>
                  <button type="button" className={cls.botaoFoto} disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${m.productName}`}>Subir</button>
                  <button type="button" className={cls.botaoFoto} disabled={i === itens.length - 1} onClick={() => mover(i, 1)} aria-label={`Descer ${m.productName}`}>Descer</button>
                  {produto ? <Link href={`/admin/produtos/${produto.id}`} className={styles.linkAcao}>Abrir a peça</Link> : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="btn btn--primary"
        style={{ marginTop: 16 }}
        disabled={acao.pendente}
        onClick={() =>
          acao.executar(() =>
            salvarVitrineAction(itens.map((m, i) => ({ id: m.id, productId: m.productId, ordem: i + 1, alt: m.alt, publicado: m.publicado, titulo: m.titulo, subtitulo: m.subtitulo, enquadramento: m.enquadramento }))),
          )
        }
      >
        {acao.pendente ? 'Salvando…' : 'Salvar abertura'}
      </button>
    </div>
  );
}
