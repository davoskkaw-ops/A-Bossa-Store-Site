import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { ListaComFiltros } from '@/components/admin/Lista';
import { Aviso, Badge, PageHead } from '@/components/admin/ui';
import { SalesChart } from '@/components/admin/SalesChart';
import { reais } from '@/components/admin/format';
import { CsvButton } from '@/components/admin/CsvButton';
import { SelectField } from '@/components/store/Field';
import { regraLucroTexto } from '@/lib/domain/finance';
import styles from '@/app/admin/admin.module.css';
import { read } from '@/lib/data/repository';
import { enderecoDaLista, naPagina, opcaoDoFiltro, type Parametro } from '@/lib/domain/listas';
import { resumoPeriodo, serieDiaria, totaisPorSituacao } from '@/lib/services/admin-catalog';
import { filtrarDias } from '@/lib/services/listas-da-gestao';
import { FULFILLMENT_LABEL, PAYMENT_LABEL, rotuloDoFiltro } from '@/lib/domain/orders';
import type { FulfillmentStatus, PaymentStatus } from '@/lib/data/types';

export const metadata = { title: 'Relatórios' };

const PERIODOS = [7, 30, 90] as const;

export default async function Relatorios({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await exigirGestao();
  const sp = await searchParams;
  const dias = (PERIODOS as readonly number[]).includes(Number(sp.periodo)) ? Number(sp.periodo) : 30;
  const mostrar = opcaoDoFiltro(sp.mostrar, ['movimento'] as const);
  // Quem filtra ou troca de página encontra os valores de cada dia ainda abertos.
  const aberto = sp.ver === 'dias';
  const agora = new Date();
  const dados = await read((s) => ({
    resumo: resumoPeriodo(s, agora, dias, s.settings.feesPercent ?? 0),
    taxas: s.settings.feesPercent ?? 0,
    serie: serieDiaria(s, agora, dias),
    situacao: totaisPorSituacao(s),
    temRetirada: s.orders.some((o) => o.pickup),
  }));
  const { resumo, serie, situacao, taxas, temRetirada } = dados;
  const porDia = filtrarDias(serie, { comMovimento: mostrar === 'movimento', pagina: Number(sp.pagina) });

  return (
    <>
      <PageHead titulo="Relatórios">
        <CsvButton
          nome={`vendas-${dias}-dias.csv`}
          cabecalho={['Dia', 'Pedidos', 'Vendas pagas (R$)']}
          linhas={[...porDia.todas].reverse().map((p) => [p.dia, p.pedidos, (p.vendasCents / 100).toFixed(2).replace('.', ',')])}
        />
        <Link href="/admin/financeiro#conciliacao-titulo" className={styles.linkAcao}>Conferir divergências</Link>
      </PageHead>
      <nav aria-label="Período" className={styles.navRow}>
        {PERIODOS.map((d) => (
          <Link key={d} href={enderecoDaLista('/admin/relatorios', { periodo: String(d), ver: aberto ? 'dias' : '', mostrar })} aria-current={d === dias ? 'true' : undefined}>Últimos {d} dias</Link>
        ))}
      </nav>

      <section aria-labelledby="resumo-rel">
        <h2 id="resumo-rel" className="sr-only">Resumo dos últimos {dias} dias</h2>
        <dl className={styles.indicadores} data-quatro="" style={{ margin: 0 }}>
          <div className={styles.indicador}><dt className={styles.indicadorRotulo}>Vendas</dt><dd className={styles.indicadorValor}>{reais(resumo.vendasCents)}</dd></div>
          <div className={styles.indicador}><dt className={styles.indicadorRotulo}>Pedidos ({resumo.pagos} {resumo.pagos === 1 ? 'pago' : 'pagos'})</dt><dd className={styles.indicadorValor}>{resumo.pedidos}</dd></div>
          <div className={styles.indicador}><dt className={styles.indicadorRotulo}>Ticket médio</dt><dd className={styles.indicadorValor}>{resumo.ticketMedioCents === null ? 'Sem vendas' : reais(resumo.ticketMedioCents)}</dd></div>
          <div className={styles.indicador}><dt className={styles.indicadorRotulo}>Lucro estimado</dt><dd className={styles.indicadorValor}>{reais(resumo.lucroCents)}</dd>{resumo.lucroIncompleto ? <dd style={{ margin: 0 }}><Badge tom="alerta">Incompleto</Badge></dd> : null}</div>
        </dl>
        <p className={styles.nota}>{regraLucroTexto(taxas)}</p>
        {resumo.lucroIncompleto ? (
          <div style={{ marginTop: 14 }}><Aviso titulo="Lucro incompleto">Falta o custo de: {resumo.produtosSemCusto.join(', ')}. O total é parcial.</Aviso></div>
        ) : null}
      </section>

      <section className={styles.quadro} style={{ marginTop: 24 }} aria-labelledby="vendas-dia">
        <div className={styles.quadroTopo}><h2 id="vendas-dia">Vendas por dia</h2></div>
        <SalesChart pontos={serie} titulo={`Vendas nos últimos ${dias} dias`} />
        <details className={styles.dias} id="valores-por-dia" open={aberto}>
          <summary>Ver os valores de cada dia</summary>
          <ListaComFiltros
            base="/admin/relatorios"
            ancora="valores-por-dia"
            lista={porDia}
            escolhas={{ periodo: String(dias), ver: 'dias', mostrar, pagina: naPagina(porDia) }}
            filtros={['mostrar']}
            unidade={['dia', 'dias']}
            campos={
              <SelectField id="rel-mostrar" name="mostrar" label="Mostrar" defaultValue={mostrar}>
                <option value="">Todos os dias</option>
                <option value="movimento">Só dias com pedidos, vendas ou devoluções</option>
              </SelectField>
            }
            semDados="Nenhum dia neste período."
            semResultado="Nenhum pedido, venda ou devolução neste período."
            verTodos="Ver todos os dias"
          >
            <table className={styles.tabela} data-compacta="true">
              <caption className="sr-only">Vendas por dia, detalhadas</caption>
              <thead><tr><th scope="col">Dia</th><th scope="col" className="num">Pedidos</th><th scope="col" className="num">Vendas pagas</th></tr></thead>
              <tbody>
                {porDia.itens.map((p) => (
                  <tr key={p.dia}><td>{p.dia.split('-').reverse().join('/')}</td><td className="num">{p.pedidos}</td><td className="num">{reais(p.vendasCents)}</td></tr>
                ))}
              </tbody>
            </table>
          </ListaComFiltros>
        </details>
      </section>

      <section className={styles.secao} aria-labelledby="situacao-rel">
        <h2 id="situacao-rel">Pedidos por situação</h2>
        <div className={styles.metades}>
          <table className={styles.tabela} data-compacta="true">
            <caption className="sr-only">Pedidos por etapa da expedição</caption>
            <thead><tr><th scope="col">Expedição</th><th scope="col" className="num">Pedidos</th></tr></thead>
            <tbody>
              {(Object.keys(FULFILLMENT_LABEL) as FulfillmentStatus[]).map((k) => (
                <tr key={k}><td><Link href={`/admin/pedidos?expedicao=${k}`}>{rotuloDoFiltro(k, temRetirada)}</Link></td><td className="num">{situacao.porExpedicao[k] ?? 0}</td></tr>
              ))}
            </tbody>
          </table>
          <table className={styles.tabela} data-compacta="true">
            <caption className="sr-only">Pedidos por situação do pagamento</caption>
            <thead><tr><th scope="col">Pagamento</th><th scope="col" className="num">Pedidos</th></tr></thead>
            <tbody>
              {(Object.keys(PAYMENT_LABEL) as PaymentStatus[]).map((k) => (
                <tr key={k}><td><Link href={`/admin/pedidos?pagamento=${k}`}>{PAYMENT_LABEL[k]}</Link></td><td className="num">{situacao.porPagamento[k] ?? 0}</td></tr>
              ))}
              <tr><td><Link href="/admin/pedidos?pagamento=conciliacao">Em conciliação</Link></td><td className="num">{situacao.conciliacao}</td></tr>
            </tbody>
          </table>
        </div>
        <p className={styles.nota}>Conta todos os pedidos, sem limite de período. Resultados de campanhas ficam no Estúdio de conteúdo.</p>
      </section>
    </>
  );
}
