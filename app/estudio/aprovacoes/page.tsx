import Link from 'next/link';
import { listJobs } from '@/lib/services/content';
import { fotosDasTarefas } from '../dados';
import { Tarefa } from '../Tarefa';
import styles from '../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

const EM_REVISAO = ['pronto_para_revisao', 'rejeitado', 'falhou'] as const;

export default async function AprovacoesPage() {
  await requireRole(['estudio'], '/estudio');
  const [todas, fotos] = await Promise.all([listJobs(), fotosDasTarefas()]);
  const jobs = todas.filter((j) => (EM_REVISAO as readonly string[]).includes(j.status));

  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Aprovações</h1>
      </header>
      <p className={styles.apoio}>Abra cada peça, compare as versões e decida. Aprovar aqui não publica nem autoriza verba.</p>

      {jobs.length === 0 ? (
        <p className={styles.nada}>
          Nenhuma peça esperando revisão. <Link href="/estudio/criar">Criar conteúdo</Link>
        </p>
      ) : (
        <ul className={styles.lista}>
          {jobs.map((j) => (
            <Tarefa
              key={j.id}
              id={j.id}
              nome={j.productName}
              foto={fotos.get(j.id)?.src}
              dados={[
                j.channelsLabel,
                j.formatLabel,
                `Origem: ${j.origemLabel.toLowerCase()}`,
                j.versionCount === 1 ? '1 versão' : `${j.versionCount} versões`,
              ]}
              situacao={j.statusLabel}
              tom={j.status === 'falhou' ? 'erro' : j.status === 'rejeitado' ? 'alerta' : 'ok'}
              acao={
                <Link href={`/estudio/aprovacoes/${encodeURIComponent(j.id)}`} className="btn" aria-label={`Abrir peça de ${j.productName}, ${j.channelsLabel}`}>
                  {j.status === 'pronto_para_revisao' ? 'Revisar' : 'Abrir'}
                </Link>
              }
            >
              {j.rejeicao && (
                <p className="notice notice--alerta">
                  Rejeitada por {j.rejeicao.por}. Motivo: {j.rejeicao.motivo}
                </p>
              )}
              {j.failureReason && <p className="notice notice--erro">{j.failureReason}</p>}
            </Tarefa>
          ))}
        </ul>
      )}
    </>
  );
}
