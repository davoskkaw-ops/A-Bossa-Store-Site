'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import cls from './admin.module.css';
import styles from '@/app/admin/admin.module.css';
import { SelectField, TextField } from '@/components/store/Field';
import { CenaDaAbertura } from './CenaDaAbertura';
import { Marcar } from './campos';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { salvarVitrineAction } from '@/app/actions/admin';
import { POSICAO_FOTO_PADRAO } from '@/lib/domain/framing';
import type { PosicaoFoto, RecorteDaAbertura } from '@/lib/data/types';

export interface MomentoEditavel {
  id: string;
  productId: string;
  productName: string;
  alt: string;
  publicado: boolean;
  /** Recorte por tela, de 0 a 100 (50 = no eixo). */
  enquadramento: PosicaoFoto;
}
export interface ProdutoOpcao {
  id: string;
  name: string;
  status: string;
  /** Foto recortada, sem fundo. Sem ela, a peça não entra na abertura. */
  recorte?: RecorteDaAbertura;
}

const limite = (v: string) => Math.min(100, Math.max(0, Number(v) || 0));

/** Ordem dos quatro momentos da abertura: botões de subir e descer (sem arrastar), 44 px de alvo. */
export function HeroEditor({ momentos: inicial, produtos }: { momentos: MomentoEditavel[]; produtos: ProdutoOpcao[] }) {
  const acao = useAcao();
  const [itens, setItens] = useState<MomentoEditavel[]>(inicial);
  /** Destaques com texto alternativo escrito nesta edição. */
  const altEscrito = useRef(new Set<string>());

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
  /** O recorte por tela e o texto alternativo são da peça que saiu: voltam ao padrão da nova, salvo texto escrito nesta edição. */
  const trocarPeca = (i: number, productId: string) => {
    const nome = produtos.find((p) => p.id === productId)?.name ?? itens[i].productName;
    const antes = inicial.find((x) => x.productId === productId);
    alterar(i, { productId, productName: nome, enquadramento: antes?.enquadramento ?? POSICAO_FOTO_PADRAO, ...(altEscrito.current.has(itens[i].id) ? {} : { alt: antes?.alt ?? nome }) });
  };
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
          return (
            <li key={m.id} className={`${cls.item} ${cls.comFoto}`}>
              <div className={cls.telas}>
                {(['desktop', 'mobile'] as const).map((tela) => (
                  <CenaDaAbertura key={tela} tela={tela} peca={produto?.recorte} alt={tela === 'desktop' ? m.alt : ''} recorte={m.enquadramento} />
                ))}
              </div>
              <div>
                <p className={cls.itemTitulo}>{i + 1}. {m.productName}</p>
                <div className={styles.formGrid} data-duas="">
                  <SelectField id={`prod-${m.id}`} label="Peça" value={m.productId} onChange={(e) => trocarPeca(i, e.target.value)}>
                    {produtos.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status === 'publicado' ? '' : ` (${p.status})`}{p.recorte ? '' : ' (sem recorte)'}</option>)}
                  </SelectField>
                  <TextField id={`alt-${m.id}`} label="Texto alternativo *" value={m.alt} onChange={(e) => {
                    altEscrito.current.add(m.id);
                    alterar(i, { alt: e.target.value });
                  }} maxLength={160} error={m.alt.trim() ? undefined : 'Descreva a foto.'} />
                </div>
                <fieldset className={styles.fieldset} data-menor="true">
                  <legend>Recorte por tela, de 0 a 100</legend>
                  <p className="hint" style={{ margin: '0 0 12px' }}>50 deixa a peça no eixo. Menos leva para a esquerda ou para cima; mais, para a direita ou para baixo.</p>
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
                {produto && !produto.recorte ? (
                  <p className={cls.erro} role="alert">{produto.name} não tem foto recortada, sem fundo, e por isso não entra na abertura. Escolha outra peça.</p>
                ) : null}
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
            salvarVitrineAction(itens.map((m, i) => ({ id: m.id, productId: m.productId, ordem: i + 1, alt: m.alt, publicado: m.publicado, enquadramento: m.enquadramento }))),
          )
        }
      >
        {acao.pendente ? 'Salvando…' : 'Salvar abertura'}
      </button>
    </div>
  );
}
