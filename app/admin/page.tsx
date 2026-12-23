import Link from 'next/link';
import { read } from '@/lib/data/repository';
import { exigirGestao } from '@/components/admin/access';
import { Aviso, Badge, PageHead } from '@/components/admin/ui';
import { SalesChart } from '@/components/admin/SalesChart';
import { dataHora, reais } from '@/components/admin/format';
import {
  contagensParaResolver,
  resumoPeriodo,
  serieDiaria,
} from '@/lib/services/admin-catalog';
import styles from './admin.module.css';

export const metadata = { title: 'Visão geral' };

const PERIODOS = [7, 30, 90] as const;

export default async function VisaoGeral({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  await exigirGestao();
  const sp = await searchParams;
  const dias = (PERIODOS as readonly number[]).includes(Number(sp.periodo)) ? Number(sp.periodo) : 7;
  const agora = new Date();

  const dados = await read((s) => ({
    resumo: resumoPeriodo(s, agora, dias, 0),
    serie: serieDiaria(s, agora, 7),
    para: contagensParaResolver(s),
    limiar: s.settings.lowStockThreshold,
    atualizado: agora.toISOString(),
  }));
  const { resumo, serie, para } = dados;
  const comunicacao = await read((s) => {
    const alertas = s.audit.filter((a) => a.area === 'integracoes');
    return {
      avisosComErro: alertas.length,
      ultimos: alertas.slice(-5).reverse(),
      pixAguardando: s.orders.filter((o) => o.payment.method === 'pix' && o.payment.status === 'pendente').length,
    };
  });

  return (
    <>
      <PageHead
        titulo="Visão geral"
        texto="Números do período e o que precisa de ação hoje. Cada contagem abre a mesma fila filtrada."
      >
        <nav aria-label="Período" className={styles.navRow}>
          {PERIODOS.map((d) => (
            <Link
              key={d}
              href={`/admin?periodo=${d}`}
              className="btn btn--small"
              aria-current={d === dias ? 'true' : undefined}
              data-periodo={d}
              style={d === dias ? { background: 'var(--cafe)', color: 'var(--marfim)' } : undefined}
            >
              Últimos {d} dias
            </Link>
          ))}
        </nav>
      </PageHead>

      <section aria-labelledby="kpi-titulo" className={styles.section} style={{ marginTop: 0 }}>
        <h2 id="kpi-titulo" className="sr-only">Indicadores do período</h2>
        <div className="kpis">
          <div className="kpi">
            <div className="kpi__value">{resumo.pedidos}</div>
            <div className="kpi__label">Pedidos criados</div>
          </div>
          <div className="kpi">
            <div className="kpi__value">{reais(resumo.vendasCents)}</div>
            <div className="kpi__label">Vendas (pagos: {resumo.pagos})</div>
          </div>
          <div className="kpi">
            <div className="kpi__value">{resumo.ticketMedioCents === null ? '—' : reais(resumo.ticketMedioCents)}</div>
            <div className="kpi__label">Ticket médio</div>
          </div>
          <div className="kpi">
            <div className="kpi__value">{reais(resumo.lucroCents)}</div>
            <div className="kpi__label">
              Lucro estimado{' '}
              {resumo.lucroIncompleto ? <Badge tom="alerta">incompleto</Badge> : null}
            </div>
          </div>
        </div>
        {resumo.lucroIncompleto ? (
          <Aviso tipo="alerta" titulo="Lucro incompleto">
            Falta custo unitário em: {resumo.produtosSemCusto.join(', ')}. O valor mostrado é parcial. Preencha o custo em
            Produtos para fechar o cálculo. Taxas não descontadas aqui (0%); ajuste em Financeiro.
          </Aviso>
        ) : null}
      </section>

      <section aria-labelledby="resolver-titulo" className={styles.section}>
        <h2 id="resolver-titulo">Para resolver hoje</h2>
        <div className={styles.resolver}>
          <Link href="/admin/expedicao" className={styles.resolverItem}>
            <span>
              <strong>Pedidos para enviar</strong>
              <span className="muted" style={{ display: 'block', fontSize: 14 }}>Pagos, sem conciliação, ainda não enviados.</span>
            </span>
            <span className={styles.resolverNum} aria-label={`${para.paraEnviar} pedidos`}>{para.paraEnviar}</span>
          </Link>
          <Link href="/admin/produtos?estoque=baixo" className={styles.resolverItem}>
            <span>
              <strong>Produtos com estoque baixo</strong>
              <span className="muted" style={{ display: 'block', fontSize: 14 }}>
                Disponível igual ou abaixo de {dados.limiar} unidades em alguma variação.
              </span>
            </span>
            <span className={styles.resolverNum} aria-label={`${para.estoqueBaixo} produtos`}>{para.estoqueBaixo}</span>
          </Link>
          <Link href="/admin/pedidos?pagamento=conciliacao" className={styles.resolverItem}>
            <span>
              <strong>Pagamentos em conciliação</strong>
              <span className="muted" style={{ display: 'block', fontSize: 14 }}>Chegaram depois da liberação do estoque ou com valor divergente.</span>
            </span>
            <span className={styles.resolverNum} aria-label={`${para.conciliacao} pedidos`}>{para.conciliacao}</span>
          </Link>
        </div>
      </section>

      <section aria-labelledby="pagamentos-titulo" className={styles.section}>
        <h2 id="pagamentos-titulo">Pagamentos e comunicação</h2>
        <div className={styles.resolver}>
          <Link href="/admin/pedidos?pagamento=pendente" className={styles.resolverItem}>
            <span>
              <strong>Pix aguardando pagamento</strong>
              <span className="muted" style={{ display: 'block', fontSize: 14 }}>Pedidos Pix ainda não pagos. Vencidos viram expirados.</span>
            </span>
            <span className={styles.resolverNum} aria-label={`${comunicacao.pixAguardando} pedidos`}>{comunicacao.pixAguardando}</span>
          </Link>
          <div className={styles.resolverItem}>
            <span>
              <strong>Avisos de pagamento com erro</strong>
              <span className="muted" style={{ display: 'block', fontSize: 14 }}>
                Assinatura inválida, consulta que falhou ou aviso sem pedido. Quando a consulta falha, o provedor reenvia.
              </span>
            </span>
            <span className={styles.resolverNum} aria-label={`${comunicacao.avisosComErro} avisos`}>{comunicacao.avisosComErro}</span>
          </div>
          <div className={styles.resolverItem}>
            <span>
              <strong>Envios de e-mail que falharam</strong>
              <span className="muted" style={{ display: 'block', fontSize: 14 }}>
                O envio de e-mail ainda não está ligado nesta prévia, então não há falhas para mostrar.
              </span>
            </span>
            <span className={styles.resolverNum} aria-label="0 envios">0</span>
          </div>
        </div>
        {comunicacao.ultimos.length > 0 ? (
          <ul className="muted" style={{ fontSize: 14 }}>
            {comunicacao.ultimos.map((a) => (
              <li key={`${a.at}-${a.text}`}>
                {dataHora(a.at)}: {a.text}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section aria-labelledby="grafico-titulo" className={styles.section}>
        <h2 id="grafico-titulo">Últimos 7 dias</h2>
        <SalesChart pontos={serie} titulo="Vendas por dia" />
      </section>

      <p className="muted" style={{ marginTop: 24, fontSize: 13 }}>
        Atualizado em {dataHora(dados.atualizado)}. Horário de Recife.
      </p>
    </>
  );
}
