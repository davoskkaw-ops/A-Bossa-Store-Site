import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProductArt } from '@/components/ui/ProductArt';
import { ActionForm, AprovarForm, RejeitarForm } from '@/components/studio/StudioForms';
import { refazerPeca } from '@/app/actions/estudio';
import { canRegenerate, CHANNEL_LABEL } from '@/lib/domain/content';
import { formatBRL } from '@/lib/domain/money';
import {
  channelSituations,
  draftText,
  findJob,
  formatDateTime,
  FORMAT_LABEL,
  JOB_STATUS_LABEL,
  toJobRow,
  type ContentFormat,
} from '@/lib/services/content';
import styles from '../../estudio.module.css';

export default async function RevisaoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await findJob(id);
  if (!found) notFound();
  const { job, product } = found;
  const env = process.env;
  const row = toJobRow(job, product?.name ?? 'Produto removido');
  const versions = job.versions;
  const latest = versions[versions.length - 1];
  const situations = channelSituations(job.channels, env);
  const allConnected = situations.every((s) => s.connected);
  const regen = canRegenerate(job);
  const canApprove = job.status === 'pronto_para_revisao';
  const canReject = job.status === 'pronto_para_revisao';
  const canRedo = job.status === 'pronto_para_revisao' || job.status === 'rejeitado' || job.status === 'falhou';

  return (
    <>
      <header className={styles.pageHead}>
        <p className="eyebrow">Revisão da peça</p>
        <h1>{row.productName}</h1>
        <p className={styles.meta}>
          <span>{row.channelsLabel}</span>
          <span>{row.formatLabel}</span>
          <span className="badge">{row.statusLabel}</span>
          {job.approvedBy && <span>Aprovada por {job.approvedBy}</span>}
          {product && <span>Preço vigente: {formatBRL(product.priceCents)}</span>}
        </p>
      </header>

      <section aria-labelledby="versoes-titulo">
        <h2 id="versoes-titulo">Versões</h2>
        {versions.length === 0 ? (
          <p className={styles.empty}>Esta tarefa ainda não tem versão gerada.</p>
        ) : (
          <div className={styles.versions}>
            {versions.map((v, i) => (
              <article key={v.id} className={styles.version} aria-labelledby={`v-${v.id}`}>
                <h3 id={`v-${v.id}`} className={styles.cardTitle}>
                  Versão {i + 1}
                </h3>
                <div style={{ width: '100%', maxWidth: 260 }}>
                  <ProductArt art={v.art} alt={v.assetAlt} className={styles.versionArt} />
                </div>
                <p className={styles.caption}>{v.caption}</p>
                <p className={styles.meta}>
                  <span>Criada em {formatDateTime(v.createdAt)}</span>
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={styles.section} aria-labelledby="decisao-titulo">
        <h2 id="decisao-titulo">Decisão</h2>
        <div className={styles.stack}>
          {canApprove && <AprovarForm jobId={job.id} versoes={versions.map((v, i) => ({ id: v.id, label: `Versão ${i + 1}` }))} />}
          {job.status === 'aprovado' && (
            <p className="notice notice--ok">
              Peça aprovada{job.approvedBy ? ` por ${job.approvedBy}` : ''}. Agende no <Link href="/estudio/calendario">calendário</Link>.
            </p>
          )}
          {job.status === 'rejeitado' && (
            <p className="notice notice--alerta">Peça rejeitada. Você pode refazer uma única vez, se ainda estiver disponível.</p>
          )}
          {canRedo && (
            <ActionForm
              action={refazerPeca}
              hidden={{ job: job.id }}
              label="Refazer (uma única vez)"
              disabled={!regen.ok}
              reason={regen.ok ? 'Gera uma nova versão. A refação só pode ser usada uma vez.' : regen.reason}
            />
          )}
          {canReject && <RejeitarForm jobId={job.id} />}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="canais-titulo">
        <h2 id="canais-titulo">Canais</h2>
        <div className={styles.stack}>
          {situations.map((s) => (
            <article key={s.channel} className={styles.card} aria-labelledby={`canal-${s.channel}`}>
              <h3 id={`canal-${s.channel}`} className={styles.cardTitle}>
                {CHANNEL_LABEL[s.channel]}
              </h3>
              <p className="badge">{s.connected ? 'Conectado' : 'Não conectado'}</p>
              {s.pendencias.length > 0 && (
                <>
                  <p className={styles.meta}>Falta para ativar este canal:</p>
                  <ul className={styles.checkList}>
                    {s.pendencias.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </>
              )}
            </article>
          ))}
          {!allConnected && latest && (
            <p className="notice">
              Canal desconectado: a peça não sai do rascunho. Você pode exportar o texto do rascunho e levar para o canal.{' '}
              <a
                className={styles.linkButton}
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(
                  draftText(job, { name: row.productName }, latest, env),
                )}`}
                download={`rascunho-${job.id}.txt`}
              >
                Exportar rascunho (texto)
              </a>
            </p>
          )}
        </div>
        <p className={styles.meta} style={{ marginTop: 12 }}>
          Formato: {FORMAT_LABEL[job.format as ContentFormat] ?? job.format}. Situação: {JOB_STATUS_LABEL[job.status]}.
        </p>
      </section>
    </>
  );
}
