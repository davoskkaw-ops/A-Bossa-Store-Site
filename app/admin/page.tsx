import Link from 'next/link';
import { read } from '@/lib/data/repository';
import { exigirGestao } from '@/components/admin/access';
import { Aviso, Badge, BadgeSituacao, LinhaResolver, METODO_LABEL, PageHead, Vazio } from '@/components/admin/ui';
import { PendenciasDosLinks } from '@/components/admin/PendenciasDosLinks';
import { SalesChart } from '@/components/admin/SalesChart';
import { SeletorPeriodo } from '@/components/admin/SeletorPeriodo';
import { Icone, type NomeIcone } from '@/components/admin/icones';
import { dataHora, reais } from '@/components/admin/format';
import { diasDoPeriodo, lerPeriodo, PERIODO_LABEL, PERIODOS } from '@/components/admin/periodo';
import { regraLucroTexto } from '@/lib/domain/finance';
import { pendenciasDosLinks } from '@/lib/domain/textos';
import { contagensParaResolver, resumoPeriodo, serieDiaria } from '@/lib/services/admin-catalog';
import { verbasAguardando } from '@/lib/services/campaigns';
import { alertasDeAcesso } from '@/lib/services/limite-de-acesso';
import { LINKS, publicado } from '@/lib/services/textos';
import styles from './admin.module.css';

export const metadata = { title: 'Visão geral' };

export default async function VisaoGeral({ searchParams }: { searchParams: Promise<{ periodo?: string; comparar?: string }> }) {
  await exigirGestao();
  const sp = await searchParams;
  const periodo = lerPeriodo(sp.periodo) ?? 'hoje';
  const comparar = sp.comparar === '1';
  const agora = new Date();

  const dados = await read((s) => ({
    resumo: resumoPeriodo(s, agora, diasDoPeriodo(periodo, agora), s.settings.feesPercent ?? 0),
    taxas: s.settings.feesPercent ?? 0,
    serie: serieDiaria(s, agora, 7),
    serieAnterior: serieDiaria(s, new Date(agora.getTime() - 7 * 86_400_000), 7),
    para: contagensParaResolver(s),
    verbas: verbasAguardando(s),
    links: pendenciasDosLinks(publicado(s, LINKS)),
    acesso: alertasDeAcesso(s, agora).length,
    recentes: [...s.orders]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.number - a.number)
      .slice(0, 3)
      .map((o) => ({
        id: o.id,
        number: o.number,
        cliente: o.customerName,
        metodo: o.payment.method,
        pagamento: o.payment.status,
        expedicao: o.fulfillment,
        conciliacao: o.reconciliationNeeded,
        retirada: !!o.pickup,
        totalCents: o.totalCents,
      })),
  }));
  const { resumo, serie, para } = dados;
  const fila = (extra = '') => `/admin/pedidos?periodo=${periodo}${extra}`;
  const pagos = fila('&pagamento=vendas');
  const indicadores: { rotulo: string; valor: string; icone: NomeIcone; href: string; incompleto?: boolean }[] = [
    { rotulo: 'Vendas', valor: reais(resumo.vendasCents), icone: 'carrinho', href: pagos },
    { rotulo: 'Pedidos', valor: String(resumo.pedidos), icone: 'sacola', href: fila() },
    { rotulo: 'Ticket médio', valor: resumo.ticketMedioCents === null ? 'Sem vendas' : reais(resumo.ticketMedioCents), icone: 'barras', href: pagos },
    { rotulo: 'Lucro estimado', valor: reais(resumo.lucroCents), icone: 'moedas', href: pagos, incompleto: resumo.lucroIncompleto },
  ];

  return (
    <>
      <PageHead titulo="Visão geral">
        <SeletorPeriodo base="/admin" valor={periodo} opcoes={PERIODOS.map((p) => ({ valor: p, rotulo: PERIODO_LABEL[p] }))} />
        <Link className="btn btn--primary" href="/admin/produtos/novo"><Icone nome="mais" className={styles.mais} />Novo produto</Link>
      </PageHead>

      <section aria-labelledby="kpi-titulo">
        <h2 id="kpi-titulo" className="sr-only">Indicadores do período: {PERIODO_LABEL[periodo]}</h2>
        <div className={styles.indicadores} data-quatro="">
          {indicadores.map((i) => (
            <Link key={i.rotulo} href={i.href} className={styles.indicador}>
              <span className={styles.indicadorRotulo}><Icone nome={i.icone} />{i.rotulo}</span>
              <span className={styles.indicadorValor}>{i.valor}</span>
              {i.incompleto ? <span><Badge tom="alerta">Incompleto</Badge></span> : null}
            </Link>
          ))}
        </div>
        {resumo.lucroIncompleto ? (
          <div style={{ marginTop: 16 }}>
            <Aviso titulo="Lucro incompleto">
              Falta o custo de: {resumo.produtosSemCusto.join(', ')}. O valor mostrado é parcial. Preencha o custo em{' '}
              <Link href="/admin/produtos" className={styles.link}>Produtos</Link>.
            </Aviso>
          </div>
        ) : null}
      </section>

      <div className={styles.duasPartes}>
        <section aria-labelledby="grafico-titulo" className={styles.quadro}>
          <div className={styles.quadroTopo}>
            <h2 id="grafico-titulo">Vendas nos últimos 7 dias</h2>
            <Link href={`/admin?periodo=${periodo}${comparar ? '' : '&comparar=1'}`} scroll={false} className={styles.linkAcao}>
              {comparar ? 'Ocultar comparação' : 'Comparar períodos'}
            </Link>
          </div>
          <SalesChart pontos={serie} titulo="Vendas nos últimos 7 dias" anterior={comparar ? dados.serieAnterior : undefined} />
        </section>

        <section aria-labelledby="resolver-titulo" className={styles.quadro}>
          <h2 id="resolver-titulo">Para resolver hoje</h2>
          <ul className={styles.resolver} style={{ marginTop: 10 }}>
            <LinhaResolver numero={para.paraEnviar} unidade="pedidos" texto="Pedidos para enviar" href={`/admin/expedicao?periodo=${periodo}`} />
            <LinhaResolver numero={para.estoqueBaixo} unidade="produtos" texto="Produtos com estoque baixo" href={`/admin/produtos?estoque=baixo&periodo=${periodo}`} />
            <LinhaResolver numero={para.mensagensSemResposta} unidade="mensagens" texto="Mensagens sem resposta" href={`/admin/atendimento?status=aberta&periodo=${periodo}`} />
            {para.conciliacao > 0 ? (
              <LinhaResolver numero={para.conciliacao} unidade="pedidos" texto="Pagamentos em conciliação" href="/admin/pedidos?pagamento=conciliacao" />
            ) : null}
            {para.contestacoes > 0 ? (
              <LinhaResolver numero={para.contestacoes} unidade="pedidos" texto="Cobranças em contestação" href="/admin/pedidos?pagamento=contestacao" />
            ) : null}
            {dados.verbas > 0 ? (
              <LinhaResolver numero={dados.verbas} unidade="campanhas" texto="Verbas de campanha à espera" href={`/admin/financeiro/verbas?periodo=${periodo}`} />
            ) : null}
            <PendenciasDosLinks {...dados.links} />
            {dados.acesso > 0 ? (
              <LinhaResolver numero={dados.acesso} unidade="alertas" texto="Alertas de acesso" href="/admin/avisos#avisos-acesso" />
            ) : null}
          </ul>
        </section>
      </div>

      <section aria-labelledby="recentes-titulo" className={styles.quadro} style={{ marginTop: 20 }}>
        <div className={styles.quadroTopo}>
          <h2 id="recentes-titulo">Pedidos recentes</h2>
          <Link href="/admin/pedidos" className={styles.linkAcao}>Ver todos</Link>
        </div>
        {dados.recentes.length === 0 ? <Vazio>Nenhum pedido ainda.</Vazio> : (
          <table className={styles.tabela}>
            <thead>
              <tr>
                <th scope="col">Pedido</th>
                <th scope="col">Cliente</th>
                <th scope="col">Pagamento</th>
                <th scope="col">Situação</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {dados.recentes.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/admin/pedidos/${o.id}`} aria-label={`Pedido ${o.number}`}>#{o.number}</Link></td>
                  <td data-rotulo="Cliente">{o.cliente}</td>
                  <td data-rotulo="Pagamento">{METODO_LABEL[o.metodo]}</td>
                  <td data-rotulo="Situação"><span><BadgeSituacao pagamento={o.pagamento} expedicao={o.expedicao} conciliacao={o.conciliacao} retirada={o.retirada} /></span></td>
                  <td data-rotulo="Total" style={{ fontVariantNumeric: 'tabular-nums' }}>{reais(o.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className={styles.nota}>{regraLucroTexto(dados.taxas)} Atualizado em {dataHora(agora.toISOString())}, horário de Recife.</p>
    </>
  );
}
