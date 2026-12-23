import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Pendencia } from '@/components/admin/ui';
import { CsvButton } from '@/components/admin/CsvButton';
import { reais } from '@/components/admin/format';
import styles from '@/app/admin/admin.module.css';
import { linhasFinanceiro, lerTaxas } from '@/lib/services/admin-catalog';
import { read } from '@/lib/data/repository';
import { conciliarPedidos, DIVERGENCIA_LABEL, regraLucroTexto, resumoLancamentos, type PriceSuggestion } from '@/lib/domain/finance';
import { diaLocal } from '@/lib/services/admin-catalog';
import { LancamentoForm } from '@/components/admin/LancamentoForm';
import { TIPO_LANCAMENTO_LABEL } from '@/lib/services/financeiro';
import Link from 'next/link';

export const metadata = { title: 'Financeiro' };

type SP = { taxas?: string; margem?: string };

const um = (v: string | undefined) => v ?? '';

function textoSugestao(s: PriceSuggestion): string {
  if (s.status === 'ok') return reais(s.priceCents);
  return s.message;
}

export default async function Financeiro({ searchParams }: { searchParams: Promise<SP> }) {
  await exigirGestao();
  const sp = await searchParams;
  // Taxas e margens salvas em Configurações valem quando o formulário não traz valores.
  const salvas = await read((s) => ({
    taxas: s.settings.feesPercent ?? 0,
    margens: s.settings.marginByCategory ?? {},
  }));
  const taxasTexto = um(sp.taxas) || String(salvas.taxas).replace('.', ',');
  const margemTexto = um(sp.margem);
  const lido = lerTaxas(taxasTexto, margemTexto || '0');
  const taxas = lido.ok ? lido.taxas : 0;
  const margemGlobal = margemTexto && lido.ok ? lido.margem : undefined;

  const linhas = await read((s) =>
    linhasFinanceiro(
      s.products.filter((p) => p.status !== 'arquivado'),
      taxas,
      margemGlobal,
      margemTexto ? undefined : salvas.margens,
    ),
  );
  const dados = await read((s) => ({
    lancamentos: resumoLancamentos(s.financeEntries),
    recentes: [...s.financeEntries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 20),
    divergencias: conciliarPedidos(s.orders),
    numeros: Object.fromEntries(s.orders.map((o) => [o.id, o.number])),
    hoje: diaLocal(new Date()),
  }));
  const bloqueado = !lido.ok;
  const exibidas = linhas.map((l) => ({
    ...l,
    sugestao: bloqueado ? { status: 'invalido' as const, message: lido.ok ? '' : lido.erro } : l.sugestao,
  }));
  const incompletas = linhas.filter((l) => !l.completo).length;

  return (
    <>
      <PageHead titulo="Financeiro" texto="Preço sugerido = (custo + despesas unitárias) ÷ (1 − taxas − margem da categoria). Sem custo ou margem, nada é calculado.">
        <CsvButton
          nome="financeiro-bossa.csv"
          cabecalho={['Produto', 'Status', 'Custo (R$)', 'Preço (R$)', 'Preço sugerido (R$)', 'Lucro estimado (R$)', 'Situação']}
          linhas={exibidas.map((l) => [
            l.nome,
            l.status,
            l.custoCents === null ? '' : (l.custoCents / 100).toFixed(2).replace('.', ','),
            (l.precoCents / 100).toFixed(2).replace('.', ','),
            l.sugestao.status === 'ok' ? (l.sugestao.priceCents / 100).toFixed(2).replace('.', ',') : l.sugestao.status === 'incompleto' ? 'sem custo' : 'bloqueado',
            l.lucroCents === null ? 'incompleto' : (l.lucroCents / 100).toFixed(2).replace('.', ','),
            l.completo ? 'completo' : 'incompleto',
          ])}
        />
      </PageHead>

      <form method="get" className={styles.toolbar} aria-label="Taxas e margem-alvo">
        <div className="field">
          <label className="label" htmlFor="taxas">Taxas somadas (%)</label>
          <input id="taxas" name="taxas" className="input" inputMode="decimal" defaultValue={taxasTexto} aria-describedby="taxas-ajuda" />
          <span className="hint" id="taxas-ajuda">Pagamento, plataforma e impostos, se houver. Informe o percentual real.</span>
        </div>
        <div className="field">
          <label className="label" htmlFor="margem">Margem-alvo (%)</label>
          <input id="margem" name="margem" className="input" inputMode="decimal" defaultValue={margemTexto} aria-describedby="margem-ajuda" />
          <span className="hint" id="margem-ajuda">Taxas e margem somadas precisam ser menores que 100%.</span>
        </div>
        <button type="submit" className="btn btn--primary">Recalcular</button>
      </form>

      {!lido.ok ? <div className="notice notice--erro" role="alert" style={{ marginBottom: 16 }}>{lido.erro} Os preços sugeridos ficaram bloqueados.</div> : null}

      {incompletas > 0 ? (
        <Pendencia>{incompletas} produto(s) sem custo. Lucro e preço sugerido ficam marcados como incompletos, sem estimativa.</Pendencia>
      ) : null}

      <div className="table-wrap" style={{ marginTop: 12 }}>
        <table className="table">
          <caption className="sr-only">Financeiro por produto</caption>
          <thead>
            <tr>
              <th scope="col">Produto</th>
              <th scope="col" className="num">Custo</th>
              <th scope="col" className="num">Preço</th>
              <th scope="col">Preço sugerido</th>
              <th scope="col" className="num">Lucro estimado</th>
              <th scope="col">Situação</th>
            </tr>
          </thead>
          <tbody>
            {exibidas.map((l) => (
              <tr key={l.id}>
                <td>{l.nome}<span className="muted" style={{ display: 'block', fontSize: 13 }}>{l.status}</span></td>
                <td className="num">{l.custoCents === null ? 'não informado' : reais(l.custoCents)}</td>
                <td className="num">{reais(l.precoCents)}</td>
                <td>{textoSugestao(l.sugestao)}</td>
                <td className="num">{l.lucroCents === null ? 'incompleto' : reais(l.lucroCents)}</td>
                <td>{l.completo ? <Badge tom="ok">Completo</Badge> : <Badge tom="alerta">Incompleto</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
        {regraLucroTexto(taxas)} Pendência: integração com repasses e taxas reais do Mercado Pago.
      </p>

      <section aria-labelledby="lancamentos-titulo" style={{ marginTop: 32 }}>
        <h2 id="lancamentos-titulo">Custos fixos, variáveis, entradas, saídas e reservas</h2>
        <dl className="kpis">
          <div className="kpi"><dt className="kpi__label">Custos fixos</dt><dd className="kpi__value">{reais(dados.lancamentos.custosFixosCents)}</dd></div>
          <div className="kpi"><dt className="kpi__label">Custos variáveis</dt><dd className="kpi__value">{reais(dados.lancamentos.custosVariaveisCents)}</dd></div>
          <div className="kpi"><dt className="kpi__label">Entradas</dt><dd className="kpi__value">{reais(dados.lancamentos.entradasCents)}</dd></div>
          <div className="kpi"><dt className="kpi__label">Saídas</dt><dd className="kpi__value">{reais(dados.lancamentos.saidasCents)}</dd></div>
          <div className="kpi"><dt className="kpi__label">Reservas</dt><dd className="kpi__value">{reais(dados.lancamentos.reservasCents)}</dd></div>
          <div className="kpi"><dt className="kpi__label">Saldo livre</dt><dd className="kpi__value">{reais(dados.lancamentos.saldoLivreCents)}</dd></div>
        </dl>
        <LancamentoForm hoje={dados.hoje} />
        {dados.recentes.length === 0 ? (
          <p className="muted">Nenhum lançamento registrado.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Últimos lançamentos</caption>
              <thead>
                <tr><th scope="col">Data</th><th scope="col">Tipo</th><th scope="col">Descrição</th><th scope="col" className="num">Valor</th></tr>
              </thead>
              <tbody>
                {dados.recentes.map((e) => (
                  <tr key={e.id}>
                    <td>{e.date}</td>
                    <td>{TIPO_LANCAMENTO_LABEL[e.kind]}</td>
                    <td>{e.label}</td>
                    <td className="num">{reais(e.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="conciliacao-titulo" style={{ marginTop: 32 }}>
        <h2 id="conciliacao-titulo">Conciliação de pedidos</h2>
        {dados.divergencias.length === 0 ? (
          <p className="muted">Nenhuma divergência entre pedidos, valores e estornos.</p>
        ) : (
          <>
            <Pendencia>{dados.divergencias.length} divergência(s) para conferir.</Pendencia>
            <ul className={styles.stack} aria-label="Divergências de conciliação">
              {dados.divergencias.map((d, i) => (
                <li key={`${d.orderId}-${d.tipo}-${i}`}>
                  <Link href={`/admin/pedidos/${d.orderId}`}>Pedido #{d.number}</Link>: {DIVERGENCIA_LABEL[d.tipo]}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
