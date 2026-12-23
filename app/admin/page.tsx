import Link from 'next/link';
import { read } from '@/lib/data/repository';
import { exigirGestao } from '@/components/admin/access';
import { Aviso, Badge, PageHead } from '@/components/admin/ui';
import { SalesChart } from '@/components/admin/SalesChart';
import { dataHora, reais } from '@/components/admin/format';
import { regraLucroTexto } from '@/lib/domain/finance';
import {
  contagensParaResolver,
  resumoPeriodo,
  serieDiaria,
} from '@/lib/services/admin-catalog';
import styles from './admin.module.css';

export const metadata = { title: 'Início' };

const PERIODOS = [7, 30, 90] as const;

export default async function VisaoGeral({ searchParams }: { searchParams: Promise<{ periodo?: string; comparar?: string }> }) {
  await exigirGestao();
  const sp = await searchParams;
  const dias = (PERIODOS as readonly number[]).includes(Number(sp.periodo)) ? Number(sp.periodo) : 7;
  const comparar = sp.comparar === '1';
  const agora = new Date();

  const dados = await read((s) => ({
    resumo: resumoPeriodo(s, agora, dias, s.settings.feesPercent ?? 0),
    taxas: s.settings.feesPercent ?? 0,
    serie: serieDiaria(s, agora, 7),
    serieAnterior: serieDiaria(s, new Date(agora.getTime() - 7 * 86_400_000), 7),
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
  const linkPedidos = (extra = '') => `/admin/pedidos?periodo=${dias}${extra}`;

  return (
    <>
      <PageHead
        titulo="O que exige minha atenção hoje?"
        texto="Ações urgentes primeiro. Os indicadores do período ficam abaixo e cada contagem abre a fila correspondente."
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
          <Link href={linkPedidos()} className="kpi">
            <span className="kpi__value">{resumo.pedidos}</span>
            <span className="kpi__label">Pedidos criados</span>
          </Link>
          <Link href={linkPedidos('&pagamento=aprovado')} className="kpi">
            <span className="kpi__value">{reais(resumo.vendasCents)}</span>
            <span className="kpi__label">Vendas (pagos: {resumo.pagos})</span>
          </Link>
          <Link href={linkPedidos('&pagamento=aprovado')} className="kpi">
            <span className="kpi__value">{resumo.ticketMedioCents === null ? '—' : reais(resumo.ticketMedioCents)}</span>
            <span className="kpi__label">Ticket médio</span>
          </Link>
          <Link href={linkPedidos('&pagamento=aprovado')} className="kpi">
            <span className="kpi__value">{reais(resumo.lucroCents)}</span>
            <span className="kpi__label">
              Lucro estimado {resumo.lucroIncompleto ? <Badge tom="alerta">incompleto</Badge> : null}
            </span>
          </Link>
        </div>
        <p className="muted" style={{ fontSize: 13 }}>{regraLucroTexto(dados.taxas)}</p>
        {resumo.lucroIncompleto ? (
          <Aviso tipo="alerta" titulo="Lucro incompleto">
            Falta custo unitário em: {resumo.produtosSemCusto.join(', ')}. O valor mostrado é parcial. Preencha o custo em
            Produtos para fechar o cálculo. As taxas e a margem ficam em Financeiro.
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
          <Link href="/admin/atendimento?status=aberta" className={styles.resolverItem}>
            <span>
              <strong>Mensagens sem resposta</strong>
              <span className="muted" style={{ display: 'block', fontSize: 14 }}>Mensagens de clientes aguardando a equipe.</span>
            </span>
            <span className={styles.resolverNum} aria-label={`${para.mensagensSemResposta} mensagens`}>{para.mensagensSemResposta}</span>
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
        <p>
          <Link href={comparar ? `/admin?periodo=${dias}` : `/admin?periodo=${dias}&comparar=1`} className="btn btn--small">
            {comparar ? 'Ocultar período anterior' : 'Comparar com os 7 dias anteriores'}
          </Link>
        </p>
        <SalesChart pontos={serie} titulo="Vendas por dia" anterior={comparar ? dados.serieAnterior : undefined} />
      </section>

      <p className="muted" style={{ marginTop: 24, fontSize: 13 }}>
        Atualizado em {dataHora(dados.atualizado)}. Horário de Recife.
      </p>
    </>
  );
}
