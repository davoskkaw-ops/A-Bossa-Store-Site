'use client';

import { useState, useTransition } from 'react';
import cls from './admin.module.css';
import { SelectField, TextField } from '@/components/store/Field';
import { AreaField } from './campos';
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
    <div>
      <StatusMsg aviso={aviso} />

      <form onSubmit={ajustar}>
        <fieldset className={styles.fieldset}>
          <legend>Ajustar uma variação</legend>
          <div className={styles.formGrid}>
            <SelectField id="sku-ajuste" label="Variação" value={sku} onChange={(e) => setSku(e.target.value)}>
              {variantes.map((v) => <option key={v.sku} value={v.sku}>{v.label}</option>)}
            </SelectField>
            <SelectField id="tipo-ajuste" label="Tipo de movimento" value={tipo} onChange={(e) => setTipo(e.target.value as TipoMovimento)}>
              {(Object.keys(TIPO_MOVIMENTO_LABEL) as TipoMovimento[]).map((t) => <option key={t} value={t}>{TIPO_MOVIMENTO_LABEL[t]}</option>)}
            </SelectField>
            <TextField id="qtd-ajuste" label={tipo === 'ajuste' ? 'Quantidade (+ ou −)' : 'Quantidade'} type="number" inputMode="numeric" step={1} value={qtd} onChange={(e) => setQtd(e.target.value)} />
            <div className={styles.larga}>
              <TextField id="motivo-ajuste" label="Motivo *" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={3} maxLength={200} hint="Fica no histórico com o seu nome." />
            </div>
          </div>
          <button type="submit" className="btn btn--primary" disabled={pendente || motivo.trim().length < 3}>Registrar ajuste</button>
        </fieldset>
      </form>

      <fieldset className={styles.fieldset} style={{ marginTop: 28 }}>
        <legend>Ajuste em lote</legend>
        <AreaField id="texto-lote" label="Linhas do lote" value={texto} onChange={(e) => { setTexto(e.target.value); setPrevia(null); }} rows={4} hint="Uma linha por variação, com o código e a quantidade: CAM-LIN-MAR-M;+5. Use + para entrada e - para saída." />
        <TextField id="motivo-lote" label="Motivo do lote *" value={motivoLote} onChange={(e) => { setMotivoLote(e.target.value); setPrevia(null); }} maxLength={200} />
        <div className={cls.actions}>
          <button type="button" className="btn" disabled={pendente || !texto.trim()} onClick={gerarPrevia}>Gerar prévia</button>
          {previa ? <button type="button" className="btn btn--primary" disabled={pendente || !previa.pronto} onClick={confirmarLote}>Confirmar lote</button> : null}
        </div>
        {previa ? (
          <div style={{ marginTop: 18 }} aria-live="polite">
            {previa.erros.length > 0 ? (
              <ul className="notice notice--erro" style={{ margin: '0 0 12px', paddingLeft: 36 }} aria-label="Erros do lote">
                {previa.erros.map((er) => <li key={er}>{er}</li>)}
              </ul>
            ) : (
              <p style={{ margin: '0 0 12px' }}>Prévia sem erros. Confira e confirme.</p>
            )}
            {previa.linhas.length > 0 ? (
              <table className={styles.tabela}>
                <caption className="sr-only">Prévia do lote</caption>
                <thead>
                  <tr><th scope="col">Código</th><th scope="col">Produto</th><th scope="col" className="num">Antes</th><th scope="col" className="num">Ajuste</th><th scope="col" className="num">Depois</th></tr>
                </thead>
                <tbody>
                  {previa.linhas.map((l, i) => (
                    <tr key={`${l.sku}-${i}`}>
                      <td>{l.sku}</td>
                      <td data-rotulo="Produto">{l.produto}</td>
                      <td className="num" data-rotulo="Antes">{l.antes ?? '—'}</td>
                      <td className="num" data-rotulo="Ajuste">{l.delta > 0 ? `+${l.delta}` : l.delta}</td>
                      <td className="num" data-rotulo="Depois">{l.erro ?? l.depois}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        ) : null}
      </fieldset>
    </div>
  );
}
