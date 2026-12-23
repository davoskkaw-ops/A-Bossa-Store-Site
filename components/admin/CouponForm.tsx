'use client';

import { useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import cls from './admin.module.css';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { salvarCupomAction } from '@/app/actions/admin';
import { computeTotals } from '@/lib/domain/pricing';
import { validateCoupon } from '@/lib/domain/pricing';
import { parseBRLToCents } from '@/lib/domain/money';
import { reais } from './format';
import type { Coupon } from '@/lib/data/types';

export interface CupomLinha { code: string; percent?: number; fixedCents?: number; minSubtotalCents: number; expiresAt: string; active: boolean; validade: string }

export interface CouponFormProps {
  cupons: CupomLinha[];
  pixDescontoPercent: number;
  acumula: boolean;
  entregaCents: number;
  agoraIso: string;
}

interface Campos { code: string; tipo: 'percentual' | 'valor'; valor: string; minimo: string; validade: string; ativo: boolean }
const VAZIO: Campos = { code: '', tipo: 'percentual', valor: '', minimo: '', validade: '', ativo: false };

/** Cupom com simulação do total antes de ativar. A simulação usa o mesmo cálculo do checkout. */
export function CouponForm({ cupons, pixDescontoPercent, acumula, entregaCents, agoraIso }: CouponFormProps) {
  const acao = useAcao();
  const [c, setC] = useState<Campos>(VAZIO);
  const [simSubtotal, setSimSubtotal] = useState('');
  const [simPix, setSimPix] = useState(false);
  const [simFrete, setSimFrete] = useState('');
  const agora = new Date(agoraIso);

  const set = <K extends keyof Campos>(k: K, v: Campos[K]) => setC((atual) => ({ ...atual, [k]: v }));

  function carregar(x: CupomLinha) {
    setC({
      code: x.code,
      tipo: x.percent !== undefined ? 'percentual' : 'valor',
      valor: x.percent !== undefined ? String(x.percent) : ((x.fixedCents ?? 0) / 100).toFixed(2).replace('.', ','),
      minimo: x.minSubtotalCents ? (x.minSubtotalCents / 100).toFixed(2).replace('.', ',') : '',
      validade: x.validade,
      ativo: x.active,
    });
  }

  // Simulação: supõe cupom ativo para mostrar o efeito antes de ativar.
  const subtotal = parseBRLToCents(simSubtotal);
  const frete = simFrete.trim() ? parseBRLToCents(simFrete) : entregaCents;
  let rascunho: Coupon | null = null;
  if (c.code.trim()) {
    const valorNum = c.tipo === 'percentual' ? Number(c.valor.replace(',', '.')) : parseBRLToCents(c.valor) ?? 0;
    const minimo = c.minimo.trim() ? parseBRLToCents(c.minimo) ?? 0 : 0;
    const t = Date.parse(`${c.validade || '2000-01-01'}T23:59:59-03:00`);
    rascunho = {
      code: c.code.trim().toUpperCase(),
      minSubtotalCents: minimo,
      expiresAt: new Date(Number.isNaN(t) ? 0 : t).toISOString(),
      active: true,
      ...(c.tipo === 'percentual' ? { percent: valorNum } : { fixedCents: valorNum }),
    };
  }
  const erroCupom = rascunho && subtotal !== null ? validateCoupon(rascunho, subtotal, agora) : null;
  const total = subtotal !== null && frete !== null
    ? computeTotals({
        subtotalCents: subtotal,
        shippingCents: frete,
        method: simPix ? 'pix' : 'cartao',
        coupon: rascunho,
        couponCode: rascunho?.code,
        settings: { pixDiscountPercent: pixDescontoPercent, discountsAccumulate: acumula },
        now: agora,
      })
    : null;

  return (
    <div className={cls.stack}>
      <StatusMsg aviso={acao.aviso} />

      {cupons.length === 0 ? (
        <p className="panel muted" style={{ margin: 0 }}>Nenhum cupom criado. Cupons não são criados por padrão.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Cupons</caption>
            <thead>
              <tr><th scope="col">Código</th><th scope="col">Desconto</th><th scope="col" className="num">Compra mínima</th><th scope="col">Validade</th><th scope="col">Situação</th><th scope="col">Ação</th></tr>
            </thead>
            <tbody>
              {cupons.map((x) => (
                <tr key={x.code}>
                  <td>{x.code}</td>
                  <td>{x.percent !== undefined ? `${x.percent}%` : reais(x.fixedCents ?? 0)}</td>
                  <td className="num">{x.minSubtotalCents ? reais(x.minSubtotalCents) : '—'}</td>
                  <td>{x.validade}</td>
                  <td>{x.active ? 'Ativo' : 'Inativo'}</td>
                  <td><button type="button" className="btn btn--small" onClick={() => carregar(x)}>Editar {x.code}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form
        className={cls.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          acao.executar(() => salvarCupomAction({ code: c.code, tipo: c.tipo, valor: c.valor, minimo: c.minimo, validade: c.validade, ativo: c.ativo }));
        }}
      >
        <fieldset className={styles.fieldset}>
          <legend>Cupom</legend>
          <div className={styles.formGrid}>
            <div className="field">
              <label className="label" htmlFor="cupom-codigo">Código (obrigatório)</label>
              <input id="cupom-codigo" className="input" value={c.code} onChange={(e) => set('code', e.target.value)} maxLength={20} autoComplete="off" />
              <span className="hint">4 a 20 letras ou números.</span>
            </div>
            <div className="field">
              <label className="label" htmlFor="cupom-tipo">Tipo de desconto</label>
              <select id="cupom-tipo" className="select" value={c.tipo} onChange={(e) => set('tipo', e.target.value as Campos['tipo'])}>
                <option value="percentual">Percentual</option>
                <option value="valor">Valor fixo</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="cupom-valor">{c.tipo === 'percentual' ? 'Percentual (1 a 100)' : 'Valor fixo em reais'}</label>
              <input id="cupom-valor" className="input" inputMode="decimal" value={c.valor} onChange={(e) => set('valor', e.target.value)} />
            </div>
            <div className="field">
              <label className="label" htmlFor="cupom-minimo">Compra mínima em reais (opcional)</label>
              <input id="cupom-minimo" className="input" inputMode="decimal" value={c.minimo} onChange={(e) => set('minimo', e.target.value)} />
            </div>
            <div className="field">
              <label className="label" htmlFor="cupom-validade">Válido até (obrigatório)</label>
              <input id="cupom-validade" className="input" type="date" value={c.validade} onChange={(e) => set('validade', e.target.value)} />
              <span className="hint">Até o fim do dia, horário de Recife.</span>
            </div>
          </div>
          <label className={cls.checkboxLine}>
            <input type="checkbox" checked={c.ativo} onChange={(e) => set('ativo', e.target.checked)} />
            Ativo (só ative depois de simular)
          </label>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend>Simulação do total</legend>
          <div className={styles.formGrid}>
            <div className="field">
              <label className="label" htmlFor="sim-subtotal">Subtotal da compra em reais</label>
              <input id="sim-subtotal" className="input" inputMode="decimal" value={simSubtotal} onChange={(e) => setSimSubtotal(e.target.value)} />
            </div>
            <div className="field">
              <label className="label" htmlFor="sim-frete">Frete em reais (vazio = entrega local)</label>
              <input id="sim-frete" className="input" inputMode="decimal" value={simFrete} onChange={(e) => setSimFrete(e.target.value)} />
            </div>
            <label className={cls.checkboxLine}>
              <input type="checkbox" checked={simPix} onChange={(e) => setSimPix(e.target.checked)} />
              Pagamento por Pix
            </label>
          </div>
          {total === null ? (
            <p className="muted" style={{ margin: 0 }}>Informe um subtotal para simular.</p>
          ) : (
            <dl className={styles.kv} aria-live="polite">
              <dt>Subtotal</dt><dd>{reais(total.subtotalCents)}</dd>
              <dt>Desconto Pix</dt><dd>- {reais(total.pixDiscountCents)}</dd>
              <dt>Cupom</dt><dd>- {reais(total.couponDiscountCents)}{erroCupom ? ` (não aplica: ${erroCupom})` : ''}</dd>
              <dt>Frete</dt><dd>{reais(total.shippingCents)}</dd>
              <dt>Total</dt><dd><strong>{reais(total.totalCents)}</strong></dd>
            </dl>
          )}
          <p className="hint" style={{ margin: '8px 0 0' }}>Descontos não acumulam por padrão. Configurações definem a regra.</p>
        </fieldset>

        <div className={cls.actions}>
          <button type="submit" className="btn btn--primary" disabled={acao.pendente}>Salvar cupom</button>
        </div>
      </form>
    </div>
  );
}
