import Link from 'next/link';
import { Icone } from '@/components/studio/Icones';
import { ActionForm, AgendarForm } from '@/components/studio/StudioForms';
import { canPublish } from '@/lib/domain/content';
import { publishGate } from '@/lib/integrations/status';
import { cancelarAgendamento, pausarAgendamento, publicarPeca, retomarAgendamento } from '@/app/actions/estudio';
import { channelSituations, listJobs, toSaoPauloInput } from '@/lib/services/content';
import { fotosDasTarefas } from '../dados';
import { Envios } from '../Envios';
import { Tarefa } from '../Tarefa';
import styles from '../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

export default async function CalendarioPage() {
  await requireRole(['estudio'], '/estudio');
  const [jobs, fotos] = await Promise.all([listJobs(), fotosDasTarefas()]);
  const env = process.env;
  const agora = Date.now();
  const porHorario = (a: { scheduledAt?: string }, b: { scheduledAt?: string }) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? '');
  const agendadas = jobs.filter((j) => j.status === 'agendado' && j.scheduledAt).sort(porHorario);
  const pausadas = jobs.filter((j) => j.status === 'pausado' && j.scheduledAt).sort(porHorario);
  const aprovadas = jobs.filter((j) => j.status === 'aprovado');
  const abrir = (id: string, nome: string) => (
    <Link href={`/estudio/aprovacoes/${encodeURIComponent(id)}`} className={styles.link} aria-label={`Ver a peça ${nome}`}>
      Ver a peça
    </Link>
  );

  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Calendário</h1>
      </header>
      <p className={styles.apoio}>
        Horários de Brasília (UTC−03). Agendar não publica: a peça espera a conexão do canal e a autorização do responsável.
      </p>

      <section aria-labelledby="agendadas-titulo" className={styles.secaoPrimeira}>
        <h2 id="agendadas-titulo">Agendadas</h2>
        {agendadas.length === 0 ? (
          <p className={styles.nada}>Nenhuma peça agendada.</p>
        ) : (
          <ul className={styles.lista}>
            {agendadas.map((j) => {
              const gate = canPublish(j, publishGate(j.channels, env));
              const canais = channelSituations(j.channels, env);
              const { date, time } = toSaoPauloInput(j.scheduledAt!);
              const falhou = j.publicacoes.some((p) => p.situacao === 'falhou');
              return (
                <Tarefa
                  key={j.id}
                  id={j.id}
                  nome={j.productName}
                  foto={fotos.get(j.id)?.src}
                  dados={[j.scheduledLabel, j.channelsLabel, j.formatLabel, j.approvedVersionNumber !== undefined && `versão ${j.approvedVersionNumber}`]}
                  situacao={falhou ? 'Agendado, publicação não concluída' : gate.ok ? j.statusLabel : 'Agendado, publicação pendente'}
                  tom={falhou ? 'erro' : gate.ok ? 'ok' : 'alerta'}
                  acao={abrir(j.id, j.productName)}
                >
                  <ul className={styles.textos}>
                    {canais.map((c) => (
                      <li key={c.channel}>
                        {c.label}: {c.connected ? 'conta conectada' : 'conta de destino não conectada'}.
                        {c.pendencias.length > 0 && ` Falta: ${c.pendencias.join('; ')}.`}
                      </li>
                    ))}
                  </ul>
                  <Envios publicacoes={j.publicacoes} />
                  <div className={styles.acoes}>
                    <ActionForm action={publicarPeca} hidden={{ job: j.id }} label={falhou ? 'Tentar publicar de novo' : 'Publicar'} pendingText="Enviando…" disabled={!gate.ok} reason={gate.ok ? undefined : gate.reason} />
                    <ActionForm action={pausarAgendamento} hidden={{ job: j.id }} label="Pausar" />
                  </div>
                  <details className={styles.abre}>
                    <summary>
                      Reagendar ou cancelar
                      <Icone nome="baixo" />
                    </summary>
                    <AgendarForm key={j.scheduledAt} jobId={j.id} date={date} time={time} label="Salvar novo horário" />
                    <ActionForm action={cancelarAgendamento} hidden={{ job: j.id }} label="Cancelar agendamento" variant="link" />
                  </details>
                </Tarefa>
              );
            })}
          </ul>
        )}
      </section>

      {pausadas.length > 0 && (
        <section className={styles.secao} aria-labelledby="pausadas-titulo">
          <h2 id="pausadas-titulo">Pausadas</h2>
          <ul className={styles.lista}>
            {pausadas.map((j) => {
              const passou = new Date(j.scheduledAt!).getTime() <= agora;
              const { date, time } = toSaoPauloInput(j.scheduledAt!);
              return (
                <Tarefa
                  key={j.id}
                  id={j.id}
                  nome={j.productName}
                  foto={fotos.get(j.id)?.src}
                  dados={[j.scheduledLabel, j.channelsLabel]}
                  situacao={passou ? 'Pausado, horário já passou' : j.statusLabel}
                  tom={passou ? 'alerta' : undefined}
                  acao={abrir(j.id, j.productName)}
                >
                  <div className={styles.acoes}>
                    {!passou && <ActionForm action={retomarAgendamento} hidden={{ job: j.id }} label="Retomar" />}
                    <ActionForm action={cancelarAgendamento} hidden={{ job: j.id }} label="Cancelar agendamento" variant="link" />
                  </div>
                  <details className={styles.abre} open={passou}>
                    <summary>
                      Retomar com novo horário
                      <Icone nome="baixo" />
                    </summary>
                    <AgendarForm jobId={j.id} date={passou ? undefined : date} time={time} label="Retomar neste horário" />
                  </details>
                </Tarefa>
              );
            })}
          </ul>
        </section>
      )}

      <section className={styles.secao} aria-labelledby="aprovadas-titulo">
        <h2 id="aprovadas-titulo">Aprovadas, sem horário</h2>
        {aprovadas.length === 0 ? (
          <p className={styles.nada}>
            Nenhuma peça esperando horário. <Link href="/estudio/aprovacoes">Ver as aprovações</Link>
          </p>
        ) : (
          <ul className={styles.lista}>
            {aprovadas.map((j) => (
              <Tarefa
                key={j.id}
                id={j.id}
                nome={j.productName}
                foto={fotos.get(j.id)?.src}
                dados={[j.channelsLabel, j.approvedVersionNumber !== undefined && `versão ${j.approvedVersionNumber}`, `aprovada por ${j.approvedBy ?? 'responsável'}`]}
                situacao={j.statusLabel}
                tom="ok"
                acao={abrir(j.id, j.productName)}
              >
                <AgendarForm jobId={j.id} label="Agendar" />
              </Tarefa>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
