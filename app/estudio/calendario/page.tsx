import Link from 'next/link';
import { FormDoFiltro, ListaComFiltros } from '@/components/admin/Lista';
import { TextField } from '@/components/store/Field';
import { Icone } from '@/components/studio/Icones';
import { ActionForm, AgendarForm } from '@/components/studio/StudioForms';
import { canPublish, CHANNEL_LABEL } from '@/lib/domain/content';
import { comVolta, naPagina, opcaoDoFiltro, textoDoFiltro, type Escolhas, type Parametro } from '@/lib/domain/listas';
import { publishGate } from '@/lib/integrations/status';
import { cancelarAgendamento, pausarAgendamento, publicarPeca, retomarAgendamento } from '@/app/actions/estudio';
import { channelSituations, CONTENT_CHANNELS, listJobs, toSaoPauloInput } from '@/lib/services/content';
import { filtrarAgenda } from '@/lib/services/listas-do-estudio';
import { fotosDasTarefas } from '../dados';
import { Envios } from '../Envios';
import { Escolha } from '../Escolha';
import { Tarefa } from '../Tarefa';
import styles from '../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

export default async function CalendarioPage({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await requireRole(['estudio'], '/estudio');
  const [sp, jobs, fotos] = await Promise.all([searchParams, listJobs(), fotosDasTarefas()]);
  const env = process.env;
  const agora = Date.now();
  // Um filtro só para as três listas; cada uma tem a sua página.
  const q = textoDoFiltro(sp.q);
  const canal = opcaoDoFiltro(sp.canal, CONTENT_CHANNELS);
  const { agendadas, pausadas, aprovadas } = filtrarAgenda(jobs, {
    q,
    canal,
    pagina: { agendadas: Number(sp.paginaAgendadas), pausadas: Number(sp.paginaPausadas), aprovadas: Number(sp.paginaAprovadas) },
  });
  const escolhas: Escolhas = { q, canal, paginaAgendadas: naPagina(agendadas), paginaPausadas: naPagina(pausadas), paginaAprovadas: naPagina(aprovadas) };
  const daTela = { base: '/estudio/calendario', escolhas, filtros: ['q', 'canal'], verTodos: 'Limpar o filtro', classeVazio: styles.nada };
  const abrir = (id: string, nome: string) => (
    <Link href={comVolta(`/estudio/aprovacoes/${encodeURIComponent(id)}?de=calendario`, escolhas)} className={styles.link} aria-label={`Ver a peça ${nome}`}>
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

      {agendadas.deTotal + pausadas.deTotal + aprovadas.deTotal > 0 && (
        <FormDoFiltro
          base="/estudio/calendario"
          escolhas={escolhas}
          filtros={['q', 'canal']}
          paginas={['paginaAgendadas', 'paginaPausadas', 'paginaAprovadas']}
          rotulo="Filtrar o calendário"
          campos={
            <>
              <TextField id="filtro-q" name="q" type="search" label="Peça" defaultValue={q} />
              <Escolha nome="canal" rotulo="Canal" todas="Todos" valor={canal} opcoes={CHANNEL_LABEL} />
            </>
          }
        />
      )}

      <section aria-labelledby="agendadas-titulo" className={styles.secaoPrimeira}>
        <h2 id="agendadas-titulo">Agendadas</h2>
        <ListaComFiltros
          {...daTela}
          ancora="agendadas-titulo"
          lista={agendadas}
          nomePagina="paginaAgendadas"
          unidade={['peça agendada', 'peças agendadas']}
          semDados="Nenhuma peça agendada."
          semResultado="Nenhuma peça agendada com este filtro."
        >
          <ul className={styles.lista}>
            {agendadas.itens.map((j) => {
              const gate = canPublish(j, publishGate(j.channels, env));
              const canais = channelSituations(j.channels, env);
              const { date, time } = toSaoPauloInput(j.scheduledAt!);
              const falhou = j.publicacoes.some((p) => p.situacao === 'falhou');
              return (
                <Tarefa
                  key={j.id}
                  id={j.id}
                  nome={j.productName}
                  foto={fotos.get(j.id)}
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
        </ListaComFiltros>
      </section>

      {pausadas.deTotal > 0 && (
        <section className={styles.secao} aria-labelledby="pausadas-titulo">
          <h2 id="pausadas-titulo">Pausadas</h2>
          <ListaComFiltros
            {...daTela}
            ancora="pausadas-titulo"
            lista={pausadas}
            nomePagina="paginaPausadas"
            unidade={['peça pausada', 'peças pausadas']}
            semDados={null}
            semResultado="Nenhuma peça pausada com este filtro."
          >
            <ul className={styles.lista}>
              {pausadas.itens.map((j) => {
                const passou = new Date(j.scheduledAt!).getTime() <= agora;
                const { date, time } = toSaoPauloInput(j.scheduledAt!);
                return (
                  <Tarefa
                    key={j.id}
                    id={j.id}
                    nome={j.productName}
                    foto={fotos.get(j.id)}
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
          </ListaComFiltros>
        </section>
      )}

      <section className={styles.secao} aria-labelledby="aprovadas-titulo">
        <h2 id="aprovadas-titulo">Aprovadas, sem horário</h2>
        <ListaComFiltros
          {...daTela}
          ancora="aprovadas-titulo"
          lista={aprovadas}
          nomePagina="paginaAprovadas"
          unidade={['peça sem horário', 'peças sem horário']}
          semDados={
            <>
              Nenhuma peça esperando horário. <Link href="/estudio/aprovacoes">Ver as aprovações</Link>
            </>
          }
          semResultado="Nenhuma peça sem horário com este filtro."
        >
          <ul className={styles.lista}>
            {aprovadas.itens.map((j) => (
              <Tarefa
                key={j.id}
                id={j.id}
                nome={j.productName}
                foto={fotos.get(j.id)}
                dados={[j.channelsLabel, j.approvedVersionNumber !== undefined && `versão ${j.approvedVersionNumber}`, `aprovada por ${j.approvedBy ?? 'responsável'}`]}
                situacao={j.statusLabel}
                tom="ok"
                acao={abrir(j.id, j.productName)}
              >
                <AgendarForm jobId={j.id} label="Agendar" />
              </Tarefa>
            ))}
          </ul>
        </ListaComFiltros>
      </section>
    </>
  );
}
