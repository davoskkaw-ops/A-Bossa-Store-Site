'use client';

import { useState, useTransition } from 'react';
import cls from './admin.module.css';
import { StatusMsg } from './StatusMsg';
import type { Aviso } from './useAcao';
import { aplicarLoteAction, ajustarEstoqueAction, previaLoteAction } from '@/app/actions/admin';
import { TIPO_MOVIMENTO_LABEL, type LinhaLote, type PreviaLote, type TipoMovimento } from '@/lib/services/admin-catalog';
import styles from '@/app/admin/admin.module.css';

export interface VarianteOpcao { productId: string; sku: string; label: string }

/** Ajuste simples (um SKU, motivo obrigatório) e ajuste em lote em duas etapas: prévia, depois confirmação. */
export function StockAdjust({ variantes }: { variantes: VarianteOpcao[] }) {
  const [aviso, setAviso] = useState<Aviso>(null);
  const [pendente, iniciar] = useTransition();

  const [sku, setSku] = useState(variantes[0]?.sku ?? '');
  const [tipo, setTipo] = useState<TipoMovimento>('entrada');
  const [qtd, setQtd] = useState('1');
  const [motivo, setMotivo] = useState('');

  const [texto, setTexto] = useState('');
  const [motivoLote, setMotivoLote] = useState('');
  const [previa, setPrevia] = useState<PreviaLote | null>(null);

  function ajustar(e: React.FormEvent) {
    e.preventDefault();
    const v = variantes.find((x) => x.sku === sku);
    const n = Number(qtd);
    if (!v || !Number.isInteger(n)) return setAviso({ tipo: 'erro', texto: 'Escolha a variação e informe uma quantidade inteira.' });
    const delta = tipo === 'saida' ? -Math.abs(n) : tipo === 'ajuste' ? n : Math.abs(n);
    setAviso(null);
    iniciar(async () => {
      try {
        const r = await ajustarEstoqueAction({ productId: v.productId, sku: v.sku, tipo, delta, motivo });
        if (r.ok) { setAviso({ tipo: 'ok', texto: r.mensagem }); setMotivo(''); }
        else setAviso({ tipo: 'erro', texto: r.erro });
      } catch {
        setAviso({ tipo: 'erro', texto: 'Falha de conexão. Nenhum ajuste foi registrado; tente de novo.' });
      }
    });
  }

  function gerarPrevia() {
    setAviso(null);
    iniciar(async () => {
      try {
        setPrevia(await previaLoteAction(texto, motivoLote));
      } catch {
        setAviso({ tipo: 'erro', texto: 'Não foi possível gerar a prévia agora.' });
      }
    });
  }

  function confirmarLote() {
    if (!previa?.pronto) return;
    const linhas: LinhaLote[] = previa.linhas.map((l) => ({ sku: l.sku, delta: l.delta, estoqueEsperado: l.antes ?? undefined }));
    setAviso(null);
    iniciar(async () => {
      try {
        const r = await aplicarLoteAction(linhas, motivoLote, true);
        if (r.ok) {
          setAviso({ tipo: 'ok', texto: r.mensagem });
          setPrevia(null);
          setTexto('');
          setMotivoLote('');
        } else {
          setAviso({ tipo: 'erro', texto: r.erro });
        }
      } catch {
        setAviso({ tipo: 'erro', texto: 'Falha de conexão. O lote não foi confirmado; gere a prévia de novo.' });
      }
    });
  }

  return (
    <div className={cls.stack}>
      <StatusMsg aviso={aviso} />

      <section aria-labelledby="ajuste-simples">
        <div className="panel">
          <h2 id="ajuste-simples" className="h3" style={{ fontSize: 22 }}>Ajuste de uma variação</h2>
          <p className="muted" style={{ margin: '4px 0 12px' }}>Cada ajuste vira uma linha no histórico, com tipo, quantidade, motivo e responsável.</p>
          <form onSubmit={ajustar} className={styles.formGrid}>
            <div className="field">
              <label className="label" htmlFor="sku-ajuste">Variação</label>
              <select id="sku-ajuste" className="select" value={sku} onChange={(e) => setSku(e.target.value)}>
                {variantes.map((v) => <option key={v.sku} value={v.sku}>{v.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="tipo-ajuste">Tipo de movimento</label>
              <select id="tipo-ajuste" className="select" value={tipo} onChange={(e) => setTipo(e.target.value as TipoMovimento)}>
                {(Object.keys(TIPO_MOVIMENTO_LABEL) as TipoMovimento[]).map((t) => <option key={t} value={t}>{TIPO_MOVIMENTO_LABEL[t]}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="qtd-ajuste">{tipo === 'ajuste' ? 'Quantidade (use + ou −)' : 'Quantidade'}</label>
              <input id="qtd-ajuste" className="input" type="number" inputMode="numeric" step={1} value={qtd} onChange={(e) => setQtd(e.target.value)} />
            </div>
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label className="label" htmlFor="motivo-ajuste">Motivo (obrigatório)</label>
              <input id="motivo-ajuste" className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={3} maxLength={200} />
            </div>
            <div><button type="submit" className="btn btn--primary" disabled={pendente || motivo.trim().length < 3}>Registrar ajuste</button></div>
          </form>
        </div>
      </section>

      <section className="panel" aria-labelledby="lote-titulo">
        <h2 id="lote-titulo" className="h3" style={{ fontSize: 22 }}>Ajuste em lote</h2>
        <p className="muted" style={{ margin: '4px 0 12px' }}>Uma linha por variação: <strong>SKU;quantidade</strong>, como CAM-LIN-MAR-M;+5. Primeiro gere a prévia; depois confirme.</p>
        <div className="field">
          <label className="label" htmlFor="texto-lote">Linhas do lote</label>
          <textarea id="texto-lote" className="textarea" value={texto} onChange={(e) => { setTexto(e.target.value); setPrevia(null); }} rows={5} aria-describedby="texto-lote-ajuda" />
          <span className="hint" id="texto-lote-ajuda">Use + para entrada e − ou sinal de menos para saída.</span>
        </div>
        <div className="field">
          <label className="label" htmlFor="motivo-lote">Motivo do lote (obrigatório)</label>
          <input id="motivo-lote" className="input" value={motivoLote} onChange={(e) => { setMotivoLote(e.target.value); setPrevia(null); }} maxLength={200} />
        </div>
        <div className={cls.actions}>
          <button type="button" className="btn" disabled={pendente || !texto.trim()} onClick={gerarPrevia}>Gerar prévia</button>
          <button type="button" className="btn btn--primary" disabled={pendente || !previa?.pronto} onClick={confirmarLote}>Confirmar lote</button>
        </div>
        {previa ? (
          <div style={{ marginTop: 16 }}>
            {previa.erros.length > 0 ? (
              <ul className="notice notice--erro" style={{ margin: '0 0 12px', paddingLeft: 36 }} aria-label="Erros do lote">
                {previa.erros.map((er) => <li key={er}>{er}</li>)}
              </ul>
            ) : (
              <p className="notice notice--ok" style={{ margin: '0 0 12px' }}>Prévia sem erros. Confira antes e confirme.</p>
            )}
            {previa.linhas.length > 0 ? (
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Prévia do lote</caption>
                  <thead>
                    <tr><th scope="col">SKU</th><th scope="col">Produto</th><th scope="col" className="num">Antes</th><th scope="col" className="num">Ajuste</th><th scope="col" className="num">Depois</th></tr>
                  </thead>
                  <tbody>
                    {previa.linhas.map((l, i) => (
                      <tr key={`${l.sku}-${i}`}>
                        <td>{l.sku}</td>
                        <td>{l.produto}</td>
                        <td className="num">{l.antes ?? '—'}</td>
                        <td className="num">{l.delta > 0 ? `+${l.delta}` : l.delta}</td>
                        <td className="num">{l.erro ? <span>{l.erro}</span> : l.depois}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
