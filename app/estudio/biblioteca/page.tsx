import Link from 'next/link';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { formatDateTime, libraryRows } from '@/lib/services/content';
import { fotosDasVersoes } from '../dados';
import styles from '../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

export default async function BibliotecaPage() {
  await requireRole(['estudio'], '/estudio');
  const [rows, fotos] = await Promise.all([libraryRows(), fotosDasVersoes()]);

  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Biblioteca</h1>
      </header>
      <p className={styles.apoio}>Todas as versões geradas, da mais recente para a mais antiga.</p>

      {rows.length === 0 ? (
        <p className={styles.nada}>
          Nenhuma peça ainda. <Link href="/estudio/criar">Criar conteúdo</Link>
        </p>
      ) : (
        <ul className={styles.galeria}>
          {rows.map((r) => (
            <li key={r.versionId}>
              <Link href={`/estudio/aprovacoes/${encodeURIComponent(r.jobId)}?versao=${encodeURIComponent(r.versionId)}`}>
                <FotoPeca src={fotos.get(r.versionId)?.src} alt="" proporcao="4 / 5" sizes="(min-width: 1200px) 20vw, (min-width: 700px) 30vw, 45vw" />
                <h2>{r.productName}</h2>
                <p>
                  {r.channelsLabel} · versão {r.versionNumber}
                </p>
                <p>{formatDateTime(r.createdAt)}</p>
                <p>
                  <span className={`badge ${r.aprovada ? 'badge--ok' : ''}`}>{r.aprovada ? 'Versão aprovada' : r.jobStatusLabel}</span>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
