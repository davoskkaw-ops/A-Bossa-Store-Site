'use client';

import { useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import cls from './admin.module.css';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { salvarCupomAction } from '@/app/actions/admin';
import { computeTotals } from '@/lib/domain/pricing';
import { validateCoupon } from '@/lib/domain/pricing';
import { baseMargemCents, margemSimulada, taxasSobrePreco } from '@/lib/domain/finance';
import { parseBRLToCents } from '@/lib/domain/money';
import { reais } from './format';
import type { Coupon } from '@/lib/data/types';

export interface CupomLinha {
  code: string;
  percent?: number;
  fixedCents?: number;
  minSubtotalCents: number;
  expiresAt: string;
  active: boolean;
  validade: string;
  inicio: string;
  limitePorCliente: string;
  categorias: string[];
}

export interface CouponFormProps {
  cupons: CupomLinha[];
  pixDescontoPercent: number;
  acumula: boolean;
  entregaCents: number;
  /** Taxas sobre a venda, em percentual (Configurações). Saem antes da margem da simulação. */
  taxasPercent: number;
  agoraIso: string;
  categorias: { chave: string; rotulo: string }[];
}

interface Campos {
  code: string;
  tipo: 'percentual' | 'valor';
  valor: string;
  minimo: string;
  inicio: string;
  validade: string;
  limitePorCliente: string;
  categorias: string[];
  ativo: boolean;
}
const VAZIO: Campos = { code: '', tipo: 'percentual', valor: '', minimo: '', inicio: '', validade: '', limitePorCliente: '', categorias: [], ativo: false };

/** Cupom com simulação do total antes de ativar. A simulação usa o mesmo cálculo do checkout. */
export function CouponForm({ cupons, pixDescontoPercent, acumula, entregaCents, taxasPercent, agoraIso, categorias }: CouponFormProps) {
  const acao = useAcao();
  const [c, setC] = useState<Campos>(VAZIO);
  const [simSubtotal, setSimSubtotal] = useState('');
  const [simPix, setSimPix] = useState(false);
  const [simFrete, setSimFrete] = useState('');
  const [simCusto, setSimCusto] = useState('');
  const agora = new Date(agoraIso);

  const set = <K extends keyof Campos>(k: K, v: Campos[K]) => setC((atual) => ({ ...atual, [k]: v }));

  function carregar(x: CupomLinha) {
    setC({
      code: x.code,
      tipo: x.percent !== undefined ? 'percentual' : 'valor',
      valor: x.percent !== undefined ? String(x.percent) : ((x.fixedCents ?? 0) / 100).toFixed(2).replace('.', ','),
      minimo: x.minSubtotalCents ? (x.minSubtotalCents / 100).toFixed(2).replace('.', ',') : '',
      validade: x.validade,
      inicio: x.inicio,
      limitePorCliente: x.limitePorCliente,
      categorias: x.categorias,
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
      ...(c.categorias.length ? { categories: c.categorias } : {}),
      ...(c.limitePorCliente.trim() ? { perCustomerLimit: Number(c.limitePorCliente) } : {}),
      ...(c.tipo === 'percentual' ? { percent: valorNum } : { fixedCents: valorNum }),
    };
  }
  // Cupom com categorias não tem como ser validado sem os itens da sacola: a simulação avisa em vez de recusar.
  const erroCupom = rascunho && subtotal !== null && !rascunho.categories?.length ? validateCoupon(rascunho, subtotal, agora) : null;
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
  // Margem (P-43): base sem frete (subtotal menos descontos), menos o custo informado e as taxas sobre essa base.
  const custo = simCusto.trim() ? parseBRLToCents(simCusto) : null;
  const base = total ? baseMargemCents({ subtotalCents: total.subtotalCents, descontoCents: total.discountCents }) : 0;
  const taxas = total ? taxasSobrePreco(base, taxasPercent) : 0;
  const margem = total ? margemSimulada({ totalCents: base, custoCents: custo ?? undefined, feesPercent: taxasPercent }) : null;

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
          acao.executar(() =>
            salvarCupomAction({
              code: c.code,
              tipo: c.tipo,
              valor: c.valor,
              minimo: c.minimo,
              inicio: c.inicio,
              validade: c.validade,
              limitePorCliente: c.limitePorCliente,
              categorias: c.categorias,
              ativo: c.ativo,
            }),
          );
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
              <label className="label" htmlFor="cupom-inicio">Válido a partir de (opcional)</label>
              <input id="cupom-inicio" className="input" type="date" value={c.inicio} onChange={(e) => set('inicio', e.target.value)} />
            </div>
            <div className="field">
              <label className="label" htmlFor="cupom-limite">Limite de usos por pessoa (opcional)</label>
              <input id="cupom-limite" className="input" inputMode="numeric" value={c.limitePorCliente} onChange={(e) => set('limitePorCliente', e.target.value)} />
            </div>
            <fieldset className="field">
              <legend className="label">Categorias elegíveis (vazio = todas)</legend>
              {categorias.map((k) => (
                <label key={k.chave} className={cls.checkboxLine}>
                  <input
                    type="checkbox"
                    checked={c.categorias.includes(k.chave)}
                    onChange={(e) =>
                      set('categorias', e.target.checked ? [...c.categorias, k.chave] : c.categorias.filter((x) => x !== k.chave))
                    }
                  />
                  {k.rotulo}
                </label>
              ))}
            </fieldset>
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
              <label className="label" htmlFor="sim-custo">Custo dos itens simulados em reais (para a margem)</label>
              <input id="sim-custo" className="input" inputMode="decimal" value={simCusto} onChange={(e) => setSimCusto(e.target.value)} />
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
              <dt>Taxas configuradas ({taxasPercent.toLocaleString('pt-BR')}% do subtotal menos descontos)</dt><dd>- {reais(taxas)}</dd>
              <dt>Margem simulada (depois das taxas)</dt>
              <dd>{margem === null ? 'incompleta: informe o custo dos itens' : reais(margem)}</dd>
            </dl>
          )}
          <p className="hint" style={{ margin: '8px 0 0' }}>Descontos não acumulam por padrão. Configurações definem a regra e as taxas.</p>
          {rascunho?.categories?.length ? (
            <p className="hint" style={{ margin: '8px 0 0' }}>Cupom por categoria: a simulação não tem itens, então o desconto aparece na sacola e no checkout.</p>
          ) : null}
        </fieldset>

        <div className={cls.actions}>
          <button type="submit" className="btn btn--primary" disabled={acao.pendente}>Salvar cupom</button>
        </div>
      </form>
    </div>
  );
}
