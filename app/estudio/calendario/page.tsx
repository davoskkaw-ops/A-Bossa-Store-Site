import { ActionForm, AgendarForm } from '@/components/studio/StudioForms';
import { canPublish } from '@/lib/domain/content';
import { publishGate } from '@/lib/integrations/status';
import { cancelarAgendamento, pausarAgendamento, publicarPeca, retomarAgendamento } from '@/app/actions/estudio';
import { channelSituations, listJobs, toSaoPauloInput } from '@/lib/services/content';
import styles from '../estudio.module.css';

export default async function CalendarioPage() {
  const jobs = await listJobs();
  const env = process.env;
  const agendadas = jobs
    .filter((j) => j.status === 'agendado' && j.scheduledAt)
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''));
  const pausadas = jobs
    .filter((j) => j.status === 'pausado' && j.scheduledAt)
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''));
  const aprovadas = jobs.filter((j) => j.status === 'aprovado');

  return (
    <>
      <header className={styles.pageHead}>
        <h1>Calendário</h1>
        <p className="lead">
          Horários em Brasília (America/Sao_Paulo, UTC−03). Agendar não publica: a publicação fica bloqueada até a autorização do
          responsável e a conexão do canal.
        </p>
      </header>

      <section aria-labelledby="agendadas-titulo">
        <h2 id="agendadas-titulo">Agendadas</h2>
        {agendadas.length === 0 ? (
          <p className={styles.empty}>Nenhuma peça agendada.</p>
        ) : (
          <div className={styles.stack}>
            {agendadas.map((j) => {
              const gate = canPublish(j, publishGate(j.channels, env));
              const canais = channelSituations(j.channels, env);
              const { date, time } = toSaoPauloInput(j.scheduledAt!);
              return (
                <article key={j.id} className={styles.card} aria-labelledby={`ag-${j.id}`}>
                  <h3 id={`ag-${j.id}`} className={styles.cardTitle}>
                    {j.productName}
                  </h3>
                  <p className={styles.meta}>
                    <span>{j.channelsLabel}</span>
                    <span>{j.formatLabel}</span>
                    <span>{j.scheduledLabel}</span>
                    <span className="badge">{j.statusLabel}</span>
                    {j.approvedVersionNumber && <span>Versão aprovada: {j.approvedVersionNumber}</span>}
                    {j.simulado && <span className="badge">Simulado</span>}
                  </p>
                  {!gate.ok && <p className="notice notice--alerta">Pendente: {gate.reason}</p>}
                  {canais.some((c) => c.pendencias.length > 0) && (
                    <ul className={styles.checkList}>
                      {canais.map((c) =>
                        c.pendencias.length ? (
                          <li key={c.channel}>
                            {c.label} falta: {c.pendencias.join('; ')}
                          </li>
                        ) : null,
                      )}
                    </ul>
                  )}
                  <ActionForm
                    action={publicarPeca}
                    hidden={{ job: j.id }}
                    label="Publicar"
                    variant="secondary"
                    disabled={!gate.ok}
                    reason={gate.ok ? undefined : gate.reason}
                  />
                  <ActionForm action={pausarAgendamento} hidden={{ job: j.id }} label="Pausar agendamento" variant="secondary" />
                  <details className={styles.details}>
                    <summary className={styles.linkButton}>Reagendar ou cancelar</summary>
                    <div className={styles.stack}>
                      <AgendarForm jobId={j.id} date={date} time={time} label="Salvar novo horário" />
                      <ActionForm action={cancelarAgendamento} hidden={{ job: j.id }} label="Cancelar agendamento" />
                    </div>
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className={styles.section} aria-labelledby="pausadas-titulo">
        <h2 id="pausadas-titulo">Pausadas</h2>
        {pausadas.length === 0 ? (
          <p className={styles.empty}>Nenhuma peça pausada. Pausar não publica nem apaga o horário.</p>
        ) : (
          <div className={styles.stack}>
            {pausadas.map((j) => (
              <article key={j.id} className={styles.card} aria-labelledby={`pa-${j.id}`}>
                <h3 id={`pa-${j.id}`} className={styles.cardTitle}>
                  {j.productName}
                </h3>
                <p className={styles.meta}>
                  <span>{j.channelsLabel}</span>
                  <span>{j.scheduledLabel}</span>
                  <span className="badge">{j.statusLabel}</span>
                </p>
                <div className={styles.stack}>
                  <ActionForm action={retomarAgendamento} hidden={{ job: j.id }} label="Retomar agendamento" variant="secondary" />
                  <ActionForm action={cancelarAgendamento} hidden={{ job: j.id }} label="Cancelar agendamento" />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={styles.section} aria-labelledby="aprovadas-titulo">
        <h2 id="aprovadas-titulo">Aprovadas, sem horário</h2>
        {aprovadas.length === 0 ? (
          <p className={styles.empty}>Nenhuma peça aprovada aguardando agendamento.</p>
        ) : (
          <div className={styles.stack}>
            {aprovadas.map((j) => (
              <article key={j.id} className={styles.card} aria-labelledby={`ap-${j.id}`}>
                <h3 id={`ap-${j.id}`} className={styles.cardTitle}>
                  {j.productName}
                </h3>
                <p className={styles.meta}>
                  <span>{j.channelsLabel}</span>
                  <span>Aprovada por {j.approvedBy ?? 'responsável'}</span>
                  {j.approvedVersionNumber && <span>Versão aprovada: {j.approvedVersionNumber}</span>}
                </p>
                <AgendarForm jobId={j.id} label="Agendar" />
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
