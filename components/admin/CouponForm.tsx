'use client';

import { useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import cls from './admin.module.css';
import { SelectField, TextField } from '@/components/store/Field';
import { Marcar } from './campos';
import { ListaComFiltros } from './Lista';
import { Badge } from './ui';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { salvarCupomAction } from '@/app/actions/admin';
import { computeTotals, validateCoupon } from '@/lib/domain/pricing';
import { baseMargemCents, margemSimulada, taxasSobrePreco } from '@/lib/domain/finance';
import { parseBRLToCents } from '@/lib/domain/money';
import { reais } from './format';
import { opcoesDeParcelas, textoDaParcela } from '@/lib/domain/parcelas';
import type { Coupon, SiteSettings } from '@/lib/data/types';
import type { Escolhas, ListaFiltrada } from '@/lib/domain/listas';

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
  /** Os cupons da página, já filtrados pelo servidor. */
  cupons: CupomLinha[];
  lista: Pick<ListaFiltrada<CupomLinha>, 'total' | 'deTotal' | 'pagina' | 'paginas'>;
  escolhas: Escolhas;
  pixDescontoPercent: number;
  acumula: boolean;
  entregaCents: number;
  /** Taxas sobre a venda, em percentual (Configurações). Saem antes da margem da simulação. */
  taxasPercent: number;
  /** Regra de parcelas no cartão (Configurações). */
  parcelas?: SiteSettings['installments'];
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
export function CouponForm({ cupons, lista, escolhas, pixDescontoPercent, acumula, entregaCents, taxasPercent, parcelas, agoraIso, categorias }: CouponFormProps) {
  const acao = useAcao();
  const [erros, setErros] = useState<Record<string, string>>({});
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
  const maiorParcelamento = total && !simPix ? opcoesDeParcelas(total.totalCents, parcelas).at(-1) : undefined;
  // Margem (P-43): base sem frete (subtotal menos descontos), menos o custo informado e as taxas sobre essa base.
  const custo = simCusto.trim() ? parseBRLToCents(simCusto) : null;
  const base = total ? baseMargemCents({ subtotalCents: total.subtotalCents, descontoCents: total.discountCents }) : 0;
  const taxas = total ? taxasSobrePreco(base, taxasPercent) : 0;
  const margem = total ? margemSimulada({ totalCents: base, custoCents: custo ?? undefined, feesPercent: taxasPercent }) : null;

  return (
    <div>
      <StatusMsg aviso={acao.aviso} />

      <section className={styles.secao} style={{ marginTop: 0 }} aria-labelledby="cupons-titulo">
        <h2 id="cupons-titulo">Cupons</h2>
        <ListaComFiltros
          base="/admin/promocoes"
          lista={lista}
          escolhas={escolhas}
          filtros={['q', 'tipo', 'situacao']}
          unidade={['cupom', 'cupons']}
          campos={
            <>
              <TextField id="cupons-busca" name="q" type="search" label="Código" defaultValue={escolhas.q} />
              <SelectField id="cupons-tipo" name="tipo" label="Desconto" defaultValue={escolhas.tipo}>
                <option value="">Todos</option>
                <option value="percentual">Percentual</option>
                <option value="valor">Valor fixo</option>
              </SelectField>
              <SelectField id="cupons-situacao" name="situacao" label="Situação" defaultValue={escolhas.situacao}>
                <option value="">Todas</option>
                <option value="ativo">Ativo</option>
                <option value="inativo">Inativo</option>
              </SelectField>
            </>
          }
          semDados="Nenhum cupom criado."
          semResultado="Nenhum cupom com estes filtros."
          verTodos="Ver todos os cupons"
        >
          <table className={styles.tabela}>
            <caption className="sr-only">Cupons</caption>
            <thead>
              <tr><th scope="col">Código</th><th scope="col">Desconto</th><th scope="col" className="num">Compra mínima</th><th scope="col">Validade</th><th scope="col">Situação</th><th scope="col">Ação</th></tr>
            </thead>
            <tbody>
              {cupons.map((x) => (
                <tr key={x.code}>
                  <td>{x.code}</td>
                  <td data-rotulo="Desconto">{x.percent !== undefined ? `${x.percent}%` : reais(x.fixedCents ?? 0)}</td>
                  <td className="num" data-rotulo="Compra mínima">{x.minSubtotalCents ? reais(x.minSubtotalCents) : 'sem mínimo'}</td>
                  <td data-rotulo="Validade">{x.validade.split('-').reverse().join('/')}</td>
                  <td data-rotulo="Situação"><span><Badge tom={x.active ? 'ok' : 'neutro'}>{x.active ? 'Ativo' : 'Inativo'}</Badge></span></td>
                  <td><button type="button" className={styles.linkAcao} onClick={() => carregar(x)} aria-label={`Editar o cupom ${x.code}`}>Editar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </ListaComFiltros>
      </section>

      <form
        className={styles.grid2}
        style={{ marginTop: 40 }}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setErros({});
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
            undefined,
            (r) => setErros(r?.erros ?? {}),
          );
        }}
      >
        <div>
          <fieldset className={styles.fieldset}>
            <legend>Criar ou editar cupom</legend>
            <div className={styles.formGrid}>
              <TextField id="cupom-codigo" error={erros.code} label="Código *" value={c.code} onChange={(e) => set('code', e.target.value)} maxLength={20} autoComplete="off" hint="4 a 20 letras ou números." />
              <SelectField id="cupom-tipo" label="Tipo de desconto" value={c.tipo} onChange={(e) => set('tipo', e.target.value as Campos['tipo'])}>
                <option value="percentual">Percentual</option>
                <option value="valor">Valor fixo</option>
              </SelectField>
              <TextField id="cupom-valor" error={erros.valor} label={c.tipo === 'percentual' ? 'Percentual, de 1 a 100 *' : 'Valor em reais *'} inputMode="decimal" value={c.valor} onChange={(e) => set('valor', e.target.value)} />
              <TextField id="cupom-minimo" error={erros.minimo} label="Compra mínima em reais" inputMode="decimal" value={c.minimo} onChange={(e) => set('minimo', e.target.value)} />
              <TextField id="cupom-inicio" error={erros.inicio} label="Válido a partir de" type="date" value={c.inicio} onChange={(e) => set('inicio', e.target.value)} />
              <TextField id="cupom-validade" error={erros.validade} label="Válido até *" type="date" value={c.validade} onChange={(e) => set('validade', e.target.value)} hint="Até o fim do dia, horário de Recife." />
              <TextField id="cupom-limite" error={erros.limitePorCliente} label="Usos por pessoa" inputMode="numeric" value={c.limitePorCliente} onChange={(e) => set('limitePorCliente', e.target.value)} hint="Vazio não limita." />
            </div>
            <fieldset className={styles.fieldset} data-menor="true">
              <legend>Categorias que aceitam o cupom. Nenhuma marcada vale para todas.</legend>
              <div className="chips">
                {categorias.map((k) => (
                  <button
                    key={k.chave}
                    type="button"
                    className="chip"
                    aria-pressed={c.categorias.includes(k.chave)}
                    onClick={() => set('categorias', c.categorias.includes(k.chave) ? c.categorias.filter((x) => x !== k.chave) : [...c.categorias, k.chave])}
                  >
                    {k.rotulo}
                  </button>
                ))}
              </div>
            </fieldset>
            <Marcar checked={c.ativo} onChange={(e) => set('ativo', e.target.checked)}>Cupom ativo</Marcar>
          </fieldset>
          <button type="submit" className="btn btn--primary" disabled={acao.pendente}>{acao.pendente ? 'Salvando…' : 'Salvar cupom'}</button>
        </div>

        <section className={styles.quadro} aria-labelledby="simulacao-titulo">
          <h2 id="simulacao-titulo" style={{ marginBottom: 18 }}>Simulação</h2>
          <TextField id="sim-subtotal" label="Subtotal da compra em reais" inputMode="decimal" value={simSubtotal} onChange={(e) => setSimSubtotal(e.target.value)} />
          <TextField id="sim-custo" label="Custo das peças em reais" inputMode="decimal" value={simCusto} onChange={(e) => setSimCusto(e.target.value)} hint="Some as despesas por unidade, como a embalagem." />
          <TextField id="sim-frete" label="Frete em reais" inputMode="decimal" value={simFrete} onChange={(e) => setSimFrete(e.target.value)} hint="Vazio usa o valor da entrega local." />
          <Marcar checked={simPix} onChange={(e) => setSimPix(e.target.checked)}>Pagamento por Pix</Marcar>
          {total === null ? (
            <p style={{ margin: '12px 0 0' }}>Informe um subtotal para simular.</p>
          ) : (
            <dl className={styles.kv} aria-live="polite">
              <dt>Subtotal</dt><dd>{reais(total.subtotalCents)}</dd>
              <dt>Desconto Pix</dt><dd>- {reais(total.pixDiscountCents)}</dd>
              <dt>Cupom{erroCupom ? ` (não se aplica: ${erroCupom})` : ''}</dt><dd>- {reais(total.couponDiscountCents)}</dd>
              <dt>Frete</dt><dd>{reais(total.shippingCents)}</dd>
              <dt>Total</dt><dd><strong style={{ fontWeight: 500, fontSize: 18 }}>{reais(total.totalCents)}</strong></dd>
              {maiorParcelamento && maiorParcelamento.n > 1 ? (
                <>
                  <dt>Cartão, em até</dt><dd>{textoDaParcela(maiorParcelamento)}</dd>
                </>
              ) : null}
              <dt>Taxas ({taxasPercent.toLocaleString('pt-BR')}% do subtotal com desconto)</dt><dd>- {reais(taxas)}</dd>
              <dt>Margem depois das taxas</dt>
              <dd>{margem === null ? 'informe o custo' : reais(margem)}</dd>
            </dl>
          )}
          <p className={styles.nota}>
            {acumula ? 'Pix e cupom somam.' : 'Pix e cupom não somam: vale o maior desconto.'} A regra e as taxas ficam em Configurações.
            {rascunho?.categories?.length ? ' Com categorias, o desconto real depende das peças na sacola.' : ''}
          </p>
        </section>
      </form>
    </div>
  );
}
