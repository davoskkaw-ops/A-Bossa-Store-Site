import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EditorPecaForm } from '@/components/studio/StudioForms';
import { canEditVersion } from '@/lib/domain/content';
import { findJob, GERACAO_SIMULADA, JOB_STATUS_LABEL, toJobRow } from '@/lib/services/content';
import styles from '../../../estudio.module.css';

// Editor da peça (EST-13/EST-14). Só edita peças prontas para revisão; cada salvamento cria nova versão.
export default async function EditarPecaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await findJob(id);
  if (!found) notFound();
  const { job, product } = found;
  const row = toJobRow(job, product?.name ?? 'Produto removido');
  const gate = canEditVersion(job.status);
  const latest = job.versions[job.versions.length - 1];
  const voltar = `/estudio/aprovacoes/${encodeURIComponent(job.id)}`;

  return (
    <>
      <header className={styles.pageHead}>
        <p className="eyebrow">Editor da peça</p>
        <h1>{row.productName}</h1>
        <p className={styles.meta}>
          <span className="badge">{row.statusLabel}</span>
          {GERACAO_SIMULADA && <span className="badge">Simulado</span>}
          <span>{job.versions.length} versão(ões)</span>
        </p>
      </header>

      {!gate.ok || !latest || !product ? (
        <section className={styles.section} aria-labelledby="bloqueio-titulo">
          <h2 id="bloqueio-titulo">Edição indisponível</h2>
          <p className="notice notice--alerta">
            {!product
              ? 'O produto desta peça não existe mais. Não é possível editar.'
              : !latest
                ? 'Esta tarefa ainda não tem versão para editar.'
                : `${gate.reason} Situação atual: ${JOB_STATUS_LABEL[job.status]}.`}
          </p>
          <p>
            <Link href={voltar} className={styles.linkButton}>
              Voltar à revisão
            </Link>
          </p>
        </section>
      ) : (
        <>
          <p className="lead">
            Ajuste e veja o resultado antes de salvar. Salvar cria uma nova versão; as anteriores ficam guardadas na revisão.
          </p>
          <EditorPecaForm
            jobId={job.id}
            productName={product.name}
            base={{
              id: latest.id,
              caption: latest.caption,
              texto: latest.texto ?? '',
              capa: latest.capa ?? '',
              duracaoSeg: latest.duracaoSeg ?? null,
              ordemCenas: latest.ordemCenas ?? [],
              art: latest.art,
              formato: job.format,
              canais: job.channels,
            }}
            imagens={product.images.map((i) => ({ id: i.id, label: i.alt || i.id, art: i.art }))}
          />
          <p style={{ marginTop: 24 }}>
            <Link href={voltar} className={styles.linkButton}>
              Voltar à revisão
            </Link>
          </p>
        </>
      )}
    </>
  );
}
