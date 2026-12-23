import Link from 'next/link';
import { listJobs } from '@/lib/services/content';
import styles from '../estudio.module.css';

const EM_REVISAO = ['pronto_para_revisao', 'rejeitado', 'falhou'] as const;

export default async function AprovacoesPage() {
  const jobs = (await listJobs()).filter((j) => (EM_REVISAO as readonly string[]).includes(j.status));

  return (
    <>
      <header className={styles.pageHead}>
        <h1>Aprovações</h1>
        <p className="lead">Abra cada peça, compare as versões e decida. Só o responsável autoriza verba; aprovar aqui não gasta nada.</p>
      </header>

      {jobs.length === 0 ? (
        <p className={styles.empty}>Nenhuma peça aguardando revisão.</p>
      ) : (
        <div className={styles.stack}>
          {jobs.map((j) => (
            <article key={j.id} className={styles.card} aria-labelledby={`job-${j.id}`}>
              <h2 id={`job-${j.id}`} className={styles.cardTitle}>
                {j.productName}
              </h2>
              <p className={styles.meta}>
                <span>Origem: {j.origemLabel}</span>
                <span>{j.channelsLabel}</span>
                <span>{j.formatLabel}</span>
                <span>{j.versionCount} versão(ões)</span>
                <span className="badge">{j.statusLabel}</span>
                {j.simulado && <span className="badge">Simulado</span>}
              </p>
              {j.failureReason && <p className="notice notice--erro">Falha: {j.failureReason}</p>}
              <div>
                <Link href={`/estudio/aprovacoes/${encodeURIComponent(j.id)}`} className={styles.linkButton}>
                  Abrir peça de {j.productName}
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
