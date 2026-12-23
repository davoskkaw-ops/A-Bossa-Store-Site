import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { Aviso, Badge, PageHead, Pendencia } from '@/components/admin/ui';
import { SalesChart } from '@/components/admin/SalesChart';
import { reais } from '@/components/admin/format';
import { CsvButton } from '@/components/admin/CsvButton';
import { regraLucroTexto } from '@/lib/domain/finance';
import styles from '@/app/admin/admin.module.css';
import { read } from '@/lib/data/repository';
import { resumoPeriodo, serieDiaria, totaisPorSituacao } from '@/lib/services/admin-catalog';
import { FULFILLMENT_LABEL, PAYMENT_LABEL } from '@/lib/domain/orders';
import type { FulfillmentStatus, PaymentStatus } from '@/lib/data/types';

export const metadata = { title: 'Relatórios' };

const PERIODOS = [7, 30, 90] as const;

export default async function Relatorios({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  await exigirGestao();
  const sp = await searchParams;
  const dias = (PERIODOS as readonly number[]).includes(Number(sp.periodo)) ? Number(sp.periodo) : 30;
  const agora = new Date();
  const dados = await read((s) => ({
    resumo: resumoPeriodo(s, agora, dias, s.settings.feesPercent ?? 0),
    taxas: s.settings.feesPercent ?? 0,
    serie: serieDiaria(s, agora, dias),
    situacao: totaisPorSituacao(s),
  }));
  const { resumo, serie, situacao, taxas } = dados;

  return (
    <>
      <PageHead titulo="Relatórios" texto="Vendas por dia, pedidos por situação e lucro estimado. Indique sempre o período.">
        <CsvButton
          nome={`vendas-${dias}-dias.csv`}
          cabecalho={['Dia', 'Pedidos', 'Vendas pagas (R$)']}
          linhas={serie.map((p) => [p.dia, p.pedidos, (p.vendasCents / 100).toFixed(2).replace('.', ',')])}
        />
        <Link href="/admin/financeiro#conciliacao-titulo" className="btn btn--small">Conferir divergências</Link>
      </PageHead>
      <nav aria-label="Período" className={styles.navRow}>
        {PERIODOS.map((d) => (
          <Link key={d} href={`/admin/relatorios?periodo=${d}`} className="btn btn--small" aria-current={d === dias ? 'true' : undefined}>
            Últimos {d} dias
          </Link>
        ))}
      </nav>

      <section className={styles.section} style={{ marginTop: 0 }} aria-labelledby="resumo-rel">
        <h2 id="resumo-rel" className="h3" style={{ fontSize: 22 }}>Resumo do período</h2>
        <div className="kpis" style={{ marginTop: 12 }}>
          <div className="kpi"><div className="kpi__value">{resumo.pedidos}</div><div className="kpi__label">Pedidos criados</div></div>
          <div className="kpi"><div className="kpi__value">{reais(resumo.vendasCents)}</div><div className="kpi__label">Vendas pagas ({resumo.pagos})</div></div>
          <div className="kpi"><div className="kpi__value">{resumo.ticketMedioCents === null ? '—' : reais(resumo.ticketMedioCents)}</div><div className="kpi__label">Ticket médio</div></div>
          <div className="kpi"><div className="kpi__value">{reais(resumo.lucroCents)}</div><div className="kpi__label">Lucro estimado {resumo.lucroIncompleto ? <Badge tom="alerta">incompleto</Badge> : null}</div></div>
        </div>
        <p className="muted" style={{ fontSize: 13 }}>{regraLucroTexto(taxas)}</p>
        {resumo.lucroIncompleto ? (
          <Aviso tipo="alerta" titulo="Dado incompleto">
            Lucro sem custo de: {resumo.produtosSemCusto.join(', ')}. O total é parcial. Frete não entra no cálculo.
          </Aviso>
        ) : null}
      </section>

      <section className={styles.section} aria-labelledby="vendas-dia">
        <h2 id="vendas-dia">Vendas por dia</h2>
        <SalesChart pontos={serie} titulo={`Vendas nos últimos ${dias} dias`} />
        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table className="table">
            <caption className="sr-only">Vendas por dia, detalhadas</caption>
            <thead>
              <tr><th scope="col">Dia</th><th scope="col" className="num">Pedidos criados</th><th scope="col" className="num">Vendas pagas</th></tr>
            </thead>
            <tbody>
              {serie.map((p) => (
                <tr key={p.dia}><td>{p.dia}</td><td className="num">{p.pedidos}</td><td className="num">{reais(p.vendasCents)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="situacao-rel">
        <h2 id="situacao-rel">Pedidos por situação</h2>
        <div className="grid2" style={{ display: 'grid', gap: 16 }}>
          <div className="table-wrap">
            <table className="table">
              <caption>Expedição</caption>
              <thead><tr><th scope="col">Situação</th><th scope="col" className="num">Pedidos</th></tr></thead>
              <tbody>
                {(Object.keys(FULFILLMENT_LABEL) as FulfillmentStatus[]).map((k) => (
                  <tr key={k}><td>{FULFILLMENT_LABEL[k]}</td><td className="num">{situacao.porExpedicao[k] ?? 0}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-wrap">
            <table className="table">
              <caption>Pagamento</caption>
              <thead><tr><th scope="col">Situação</th><th scope="col" className="num">Pedidos</th></tr></thead>
              <tbody>
                {(Object.keys(PAYMENT_LABEL) as PaymentStatus[]).map((k) => (
                  <tr key={k}><td>{PAYMENT_LABEL[k]}</td><td className="num">{situacao.porPagamento[k] ?? 0}</td></tr>
                ))}
                <tr><td>Em conciliação</td><td className="num">{situacao.conciliacao}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <Pendencia>Relatórios de campanhas e de atribuição de vendas ficam no Estúdio de conteúdo (ADMIN 02), quando houver medição.</Pendencia>
      </section>
    </>
  );
}
