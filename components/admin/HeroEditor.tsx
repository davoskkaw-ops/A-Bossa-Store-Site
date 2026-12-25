'use client';

import Link from 'next/link';
import { useState } from 'react';
import cls from './admin.module.css';
import styles from '@/app/admin/admin.module.css';
import { SelectField, TextField } from '@/components/store/Field';
import { CenaDaAbertura } from './CenaDaAbertura';
import { OutraVersao, OutraVersaoAoPublicar, RecarregarPagina, type MudancaDaVersao } from './OutraVersao';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import {
  descartarRascunhoVitrineAction,
  publicarVitrineAction,
  restaurarVersaoVitrineAction,
  salvarVitrineAction,
} from '@/app/actions/admin';
import { pendenciasDaAbertura, type AvisoDaAbertura, type PecaDaAbertura } from '@/lib/domain/abertura';
import { POSICAO_FOTO_PADRAO } from '@/lib/domain/framing';
import type { PosicaoFoto } from '@/lib/data/types';

export interface MomentoEditavel {
  id: string;
  productId: string;
  alt: string;
  /** Recorte por tela, de 0 a 100 (50 = no eixo). */
  enquadramento: PosicaoFoto;
}

const TELAS = ['desktop', 'mobile'] as const;
const limite = (v: string) => Math.min(100, Math.max(0, Number(v) || 0));

/**
 * Os quatro destaques da abertura, na ordem de exibição: rascunho, comparação com a loja, publicação e restauração.
 * A ordem muda por botões de subir e descer (sem arrastar), com 44 px de alvo.
 */
export function HeroEditor({ momentos: inicial, naLoja, produtos, temRascunho, temVersao, reposicao, versao, recusa, avisos }: {
  /** O rascunho, quando existe; senão, a abertura publicada. */
  momentos: MomentoEditavel[];
  naLoja: MomentoEditavel[];
  produtos: PecaDaAbertura[];
  temRascunho: boolean;
  temVersao: boolean;
  /** Muda a cada restauração ou descarte: os campos passam a mostrar a versão que ficou. */
  reposicao: string;
  /** Marca da abertura publicada. */
  versao: string;
  /** O rascunho veio de uma publicação recusada: quem mudou a loja antes, e quando. */
  recusa: MudancaDaVersao | null;
  /** Peças da abertura que está na loja e que mudaram depois da publicação. */
  avisos: AvisoDaAbertura[];
}) {
  const acao = useAcao();
  const [itens, setItens] = useState<MomentoEditavel[]>(inicial);
  const [comparando, setComparando] = useState(!!recusa);
  // A marca é a da abertura que esta tela mostrou: só muda quando a própria tela publica ou repõe os campos.
  const [vista, setVista] = useState(versao);
  const [antiga, setAntiga] = useState(false);
  /** Texto alternativo escrito nesta edição para cada peça: volta com ela se o destaque trocar de peça e desistir. */
  const [escritos, setEscritos] = useState<Record<string, string>>({});
  const [reposto, setReposto] = useState(reposicao);
  if (reposto !== reposicao) {
    setReposto(reposicao);
    setItens(inicial);
    setEscritos({});
    setComparando(false);
    setVista(versao);
    setAntiga(false);
  }

  const pecaDe = (id: string) => produtos.find((p) => p.id === id);
  const nomeDe = (id: string) => pecaDe(id)?.name ?? 'Peça removida';
  const faltas = pendenciasDaAbertura(itens, produtos);
  const envio = () => itens.map((m, i) => ({ ...m, ordem: i + 1 }));
  const publicar = () =>
    acao.executar(
      () => publicarVitrineAction(envio(), vista),
      (r) => r.id && setVista(r.id),
      (r) => setAntiga(!!r?.erros?.versao),
    );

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
  /** O recorte por tela e o texto alternativo são de cada peça: a que entra traz os dela, e a que volta encontra os seus. */
  const trocarPeca = (i: number, productId: string) => {
    const antes = [...inicial, ...naLoja].find((x) => x.productId === productId);
    alterar(i, {
      productId,
      enquadramento: antes?.enquadramento ?? POSICAO_FOTO_PADRAO,
      alt: (escritos[productId] || antes?.alt) ?? pecaDe(productId)?.texto ?? nomeDe(productId),
    });
  };
  const alterarFoco = (i: number, tela: 'desktop' | 'mobile', eixo: 'x' | 'y', valor: string) => {
    const { enquadramento } = itens[i];
    alterar(i, { enquadramento: { ...enquadramento, [tela]: { ...enquadramento[tela], [eixo]: limite(valor) } } });
  };

  return (
    <div>
      {recusa && temRascunho ? <OutraVersao mudanca={recusa} oque="a abertura" /> : null}
      {avisos.length > 0 ? (
        <div className={`notice notice--alerta ${cls.aviso}`}>
          <p style={{ margin: 0 }}>A abertura que está na loja pede atenção:</p>
          <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
            {avisos.map((a) => (
              <li key={a.detalhe}>
                {a.item}. {a.detalhe} {a.href === '/admin/vitrine' ? <a href="#destaques">{a.acao}</a> : <Link href={a.href}>{a.acao}</Link>}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className={cls.situacao}>
        <p>{temRascunho ? 'Você está editando um rascunho. A loja continua com a abertura publicada.' : 'Esta é a abertura que está na loja.'}</p>
        <button type="button" className={cls.botaoFoto} aria-expanded={comparando} aria-controls="abertura-na-loja" onClick={() => setComparando((x) => !x)}>
          {comparando ? 'Fechar a comparação' : 'Comparar com a loja'}
        </button>
      </div>
      <div id="abertura-na-loja" className={cls.comparacao} hidden={!comparando}>
        <h3>Na loja agora</h3>
        <ol>
          {naLoja.map((m, i) => (
            <li key={m.id}>
              <p>{i + 1}. {nomeDe(m.productId)}</p>
              <div className={cls.telas}>
                {TELAS.map((tela) => (
                  <CenaDaAbertura key={tela} tela={tela} peca={pecaDe(m.productId)?.recorte} alt={tela === 'desktop' ? m.alt : ''} recorte={m.enquadramento} />
                ))}
              </div>
            </li>
          ))}
        </ol>
      </div>

      <ol id="destaques" className={cls.itens} aria-label="Destaques da abertura, na ordem de exibição">
        {itens.map((m, i) => {
          const nome = nomeDe(m.productId);
          const peca = pecaDe(m.productId);
          return (
            <li key={m.id} className={`${cls.item} ${cls.comFoto}`}>
              <div className={cls.telas}>
                {TELAS.map((tela) => (
                  <CenaDaAbertura key={tela} tela={tela} peca={peca?.recorte} alt={tela === 'desktop' ? m.alt : ''} recorte={m.enquadramento} />
                ))}
              </div>
              <div>
                <p className={cls.itemTitulo}>{i + 1}. {nome}</p>
                <div className={styles.formGrid} data-duas="">
                  <SelectField id={`prod-${m.id}`} label="Peça" value={m.productId} onChange={(e) => trocarPeca(i, e.target.value)}>
                    {peca ? null : <option value={m.productId}>Escolha uma peça</option>}
                    {produtos.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status === 'publicado' ? '' : ` (${p.status})`}{p.recorte ? '' : ' (sem recorte)'}</option>)}
                  </SelectField>
                  <TextField
                    id={`alt-${m.id}`}
                    label="Texto alternativo *"
                    value={m.alt}
                    onChange={(e) => {
                      setEscritos((x) => ({ ...x, [m.productId]: e.target.value }));
                      alterar(i, { alt: e.target.value });
                    }}
                    maxLength={160}
                    error={m.alt.trim() ? undefined : 'Descreva a foto.'}
                  />
                </div>
                <fieldset className={styles.fieldset} data-menor="true">
                  <legend>Recorte por tela, de 0 a 100</legend>
                  <p className="hint" style={{ margin: '0 0 12px' }}>50 deixa a peça no eixo. Menos leva para a esquerda ou para cima; mais, para a direita ou para baixo.</p>
                  <div className={styles.formGrid} data-duas="">
                    {TELAS.flatMap((tela) =>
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
                {peca && !peca.recorte ? (
                  <p className={cls.erro} role="alert">
                    {nome} não tem foto recortada, sem fundo, e por isso não entra na abertura.{' '}
                    <Link href={`/admin/produtos/${peca.id}#recorte`}>Envie a foto recortada na ficha da peça</Link> ou escolha outra.
                  </p>
                ) : null}
                <div className={cls.actions}>
                  <button type="button" className={cls.botaoFoto} disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${nome}`}>Subir</button>
                  <button type="button" className={cls.botaoFoto} disabled={i === itens.length - 1} onClick={() => mover(i, 1)} aria-label={`Descer ${nome}`}>Descer</button>
                  {peca ? <Link href={`/admin/produtos/${peca.id}`} className={styles.linkAcao}>Abrir a peça</Link> : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {faltas.length > 0 ? (
        <div className={`notice notice--alerta ${cls.aviso}`}>
          <p style={{ margin: 0 }}>Para publicar a abertura, falta resolver:</p>
          <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>{faltas.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      ) : null}
      {recusa && temRascunho ? <OutraVersaoAoPublicar mudanca={recusa} oque="a abertura" /> : null}
      <StatusMsg aviso={acao.aviso} />
      {antiga && acao.aviso?.tipo === 'erro' ? <RecarregarPagina /> : null}
      <div className={cls.publicar}>
        <button type="button" className="btn btn--primary" disabled={acao.pendente} onClick={publicar}>
          Publicar abertura
        </button>
        <button type="button" className="btn" disabled={acao.pendente} onClick={() => acao.executar(() => salvarVitrineAction(envio()))}>
          Salvar rascunho
        </button>
        {temRascunho ? <a className={styles.linkAcao} href="/admin/vitrine/previa" target="_blank" rel="noreferrer">Ver a prévia do rascunho salvo<span className="sr-only"> (abre em outra aba)</span></a> : null}
        {temRascunho ? (
          <button type="button" className={cls.botaoFoto} disabled={acao.pendente} onClick={() => acao.executar(() => descartarRascunhoVitrineAction())}>
            Descartar rascunho
          </button>
        ) : null}
        {temVersao ? (
          <button type="button" className={cls.botaoFoto} disabled={acao.pendente} onClick={() => acao.executar(() => restaurarVersaoVitrineAction())}>
            Restaurar versão anterior
          </button>
        ) : null}
      </div>
      {temVersao ? <p className="hint">Restaurar devolve à loja a abertura publicada antes da atual.</p> : null}
    </div>
  );
}
