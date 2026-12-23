import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProductArt } from '@/components/ui/ProductArt';
import { ActionForm, AprovarForm, RejeitarForm } from '@/components/studio/StudioForms';
import { refazerPeca } from '@/app/actions/estudio';
import { canEditVersion, canRegenerate, CHANNEL_LABEL } from '@/lib/domain/content';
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
  const approved = versions.find((v) => v.id === job.approvedVersionId);
  // Exportar leva a versão aprovada quando existir; senão, a mais recente.
  const exportVersion = approved ?? latest;
  const situations = channelSituations(job.channels, env);
  const allConnected = situations.every((s) => s.connected);
  const regen = canRegenerate(job);
  const canApprove = job.status === 'pronto_para_revisao';
  const canReject = job.status === 'pronto_para_revisao';
  const canRedo = job.status === 'pronto_para_revisao' || job.status === 'rejeitado' || job.status === 'falhou';
  const canEdit = canEditVersion(job.status).ok;
  const fotosAutorizadas = latest?.fotosAutorizadas ?? 0;
  const exportar = Boolean(exportVersion) && (!allConnected || job.status === 'aprovado');

  return (
    <>
      <header className={styles.pageHead}>
        <p className="eyebrow">Revisão da peça</p>
        <h1>{row.productName}</h1>
        <p className={styles.meta}>
          <span>Origem: {row.origemLabel}</span>
          <span>{row.channelsLabel}</span>
          <span>{row.formatLabel}</span>
          <span className="badge">{row.statusLabel}</span>
          {row.simulado && <span className="badge">Simulado</span>}
          {job.approvedBy && <span>Aprovada por {job.approvedBy}</span>}
          {product && <span>Preço vigente: {formatBRL(product.priceCents)}</span>}
          {latest?.disponibilidade !== undefined && <span>Disponível agora: {latest.disponibilidade} unidade(s)</span>}
          {latest?.link && <span>Link: {latest.link}</span>}
        </p>
      </header>

      <p className="notice notice--alerta">
        Geração simulada: a legenda e a referência de arte não são imagem ou vídeo real. Confira o material antes de aprovar.
      </p>

      {fotosAutorizadas === 0 && latest && (
        <p className="notice">
          Nenhuma foto deste produto tem autorização de uso registrada. Registre a autorização no painel de gestão, em Produtos, antes de
          publicar.
        </p>
      )}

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
                {v.id === job.approvedVersionId && <p className="badge">Versão aprovada</p>}
                <div style={{ width: '100%', maxWidth: 260 }}>
                  <ProductArt art={v.art} alt={v.assetAlt} className={styles.versionArt} />
                </div>
                <p className={styles.caption}>{v.caption}</p>
                {v.texto && <p className={styles.meta}>Texto na peça: {v.texto}</p>}
                {v.capa && <p className={styles.meta}>Capa: {v.capa}</p>}
                {v.duracaoSeg !== undefined && <p className={styles.meta}>Duração: {v.duracaoSeg} s</p>}
                {v.ordemCenas && v.ordemCenas.length > 0 && (
                  <ol className={styles.checkList}>
                    {v.ordemCenas.map((c, n) => (
                      <li key={`${n}-${c}`}>{c}</li>
                    ))}
                  </ol>
                )}
                {v.titulo && (
                  <dl className={styles.meta}>
                    <dt>Título</dt>
                    <dd>{v.titulo}</dd>
                    <dt>Descrição</dt>
                    <dd>{v.descricao}</dd>
                    <dt>Chamada</dt>
                    <dd>{v.chamada}</dd>
                    <dt>Página de destino</dt>
                    <dd>{v.paginaDestino}</dd>
                  </dl>
                )}
                <p className={styles.meta}>
                  <span>Criada em {formatDateTime(v.createdAt)}</span>
                  {v.editadaPor && <span>Editada por {v.editadaPor}</span>}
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
          {canEdit && (
            <p>
              <Link href={`/estudio/pecas/${encodeURIComponent(job.id)}/editar`} className={styles.linkButton}>
                Corrigir no editor (cria nova versão)
              </Link>
            </p>
          )}
          {job.status === 'aprovado' && (
            <p className="notice notice--ok">
              Peça aprovada{job.approvedBy ? ` por ${job.approvedBy}` : ''}
              {row.approvedVersionNumber ? `, versão ${row.approvedVersionNumber}` : ''}. Agende no{' '}
              <Link href="/estudio/calendario">calendário</Link>.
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
          {exportar && exportVersion && (
            <p className="notice">
              {allConnected
                ? 'Peça aprovada: você pode exportar o texto para levar ao canal. Exportar não publica nada.'
                : 'Canal desconectado: a peça não sai do rascunho. Você pode exportar o texto do rascunho e levar para o canal.'}{' '}
              <a
                className={styles.linkButton}
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(draftText(job, { name: row.productName, slug: product?.slug }, exportVersion, env))}`}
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
