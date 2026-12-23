import Link from 'next/link';
import { studioOverview } from '@/lib/services/content';
import styles from './estudio.module.css';

export default async function VisaoGeralPage() {
  const o = await studioOverview();
  const publicacaoDesligada = process.env.PUBLISH_ENABLED !== 'true';
  const anunciosDesligados = process.env.ADS_ENABLED !== 'true';
  const pendencias: { href: string; text: string }[] = [];
  if (o.prontosParaRevisao > 0) pendencias.push({ href: '/estudio/aprovacoes', text: `${o.prontosParaRevisao} peça(s) pronta(s) para revisão.` });
  if (o.falhas > 0) pendencias.push({ href: '/estudio/aprovacoes', text: `${o.falhas} tarefa(s) com falha na geração.` });
  if (o.campanhasAguardando > 0) pendencias.push({ href: '/estudio/campanhas', text: `${o.campanhasAguardando} campanha(s) aguardando aprovação.` });

  return (
    <>
      <header className={styles.pageHead}>
        <h1>Visão geral</h1>
        <p className="lead">Acompanhe o que está pronto para revisão, o que falhou e o que está em produção.</p>
      </header>

      <section aria-labelledby="resumo-titulo">
        <h2 id="resumo-titulo" className="sr-only">
          Resumo
        </h2>
        <div className={styles.kpiGrid}>
          <div className="kpi">
            <p className="kpi__label">Pronto para revisão</p>
            <p className="kpi__value">{o.prontosParaRevisao}</p>
          </div>
          <div className="kpi">
            <p className="kpi__label">Falhas</p>
            <p className="kpi__value">{o.falhas}</p>
          </div>
          <div className="kpi">
            <p className="kpi__label">Em produção</p>
            <p className="kpi__value">{o.emProducao}</p>
          </div>
          <div className="kpi">
            <p className="kpi__label">Agendadas</p>
            <p className="kpi__value">{o.agendadas}</p>
          </div>
          <div className="kpi">
            <p className="kpi__label">Campanhas aguardando aprovação</p>
            <p className="kpi__value">{o.campanhasAguardando}</p>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="hoje-titulo">
        <h2 id="hoje-titulo">Para resolver hoje</h2>
        {pendencias.length === 0 ? (
          <p className={styles.empty}>Nada pendente agora.</p>
        ) : (
          <ul className={styles.linkList}>
            {pendencias.map((p) => (
              <li key={p.text}>
                <Link href={p.href} className={styles.linkButton}>
                  {p.text}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.section} aria-labelledby="avisos-titulo">
        <h2 id="avisos-titulo">Avisos</h2>
        <div className={styles.stack}>
          {publicacaoDesligada && (
            <p className="notice notice--alerta">Publicação desligada. Aguardando autorização do responsável.</p>
          )}
          {anunciosDesligados && (
            <p className="notice notice--alerta">
              Anúncios: integração não conectada. Campanhas ficam bloqueadas até a conexão e a autorização de verba.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
