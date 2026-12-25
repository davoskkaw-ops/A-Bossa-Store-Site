import Link from 'next/link';
import { ListaComFiltros } from '@/components/admin/Lista';
import { TextField } from '@/components/store/Field';
import { CHANNEL_LABEL } from '@/lib/domain/content';
import { comVolta, naPagina, opcaoDoFiltro, textoDoFiltro, type Escolhas, type Parametro } from '@/lib/domain/listas';
import { CONTENT_CHANNELS, CONTENT_FORMATS, FORMAT_LABEL, JOB_STATUS_LABEL, listJobs } from '@/lib/services/content';
import { EM_APROVACAO, filtrarAprovacoes } from '@/lib/services/listas-do-estudio';
import { fotosDasTarefas } from '../dados';
import { Escolha } from '../Escolha';
import { Tarefa } from '../Tarefa';
import styles from '../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

const SITUACOES = Object.fromEntries(EM_APROVACAO.map((s) => [s, JOB_STATUS_LABEL[s]]));

export default async function AprovacoesPage({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await requireRole(['estudio'], '/estudio');
  const [sp, jobs, fotos] = await Promise.all([searchParams, listJobs(), fotosDasTarefas()]);
  const q = textoDoFiltro(sp.q);
  const situacao = opcaoDoFiltro(sp.situacao, EM_APROVACAO);
  const canal = opcaoDoFiltro(sp.canal, CONTENT_CHANNELS);
  const formato = opcaoDoFiltro(sp.formato, CONTENT_FORMATS);
  const lista = filtrarAprovacoes(jobs, { q, situacao, canal, formato, pagina: Number(sp.pagina) });
  const escolhas: Escolhas = { q, situacao, canal, formato, pagina: naPagina(lista) };

  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Aprovações</h1>
      </header>
      <p className={styles.apoio}>Abra cada peça, compare as versões e decida. Aprovar aqui não publica nem autoriza verba.</p>

      <ListaComFiltros
        base="/estudio/aprovacoes"
        lista={lista}
        escolhas={escolhas}
        filtros={['q', 'situacao', 'canal', 'formato']}
        unidade={['peça', 'peças']}
        campos={
          <>
            <TextField id="filtro-q" name="q" type="search" label="Peça" defaultValue={q} />
            <Escolha nome="situacao" rotulo="Situação" todas="Todas" valor={situacao} opcoes={SITUACOES} />
            <Escolha nome="canal" rotulo="Canal" todas="Todos" valor={canal} opcoes={CHANNEL_LABEL} />
            <Escolha nome="formato" rotulo="Formato" todas="Todos" valor={formato} opcoes={FORMAT_LABEL} />
          </>
        }
        semDados={
          <>
            Nenhuma peça esperando revisão. <Link href="/estudio/criar">Criar conteúdo</Link>
          </>
        }
        semResultado="Nenhuma peça com estes filtros."
        verTodos="Ver todas as peças"
        classeVazio={styles.nada}
      >
        <ul className={styles.lista}>
          {lista.itens.map((j) => (
            <Tarefa
              key={j.id}
              id={j.id}
              nome={j.productName}
              foto={fotos.get(j.id)}
              dados={[
                j.channelsLabel,
                j.formatLabel,
                `Origem: ${j.origemLabel.toLowerCase()}`,
                j.versionCount === 1 ? '1 versão' : `${j.versionCount} versões`,
              ]}
              situacao={j.statusLabel}
              tom={j.status === 'falhou' ? 'erro' : j.status === 'rejeitado' ? 'alerta' : 'ok'}
              acao={
                <Link href={comVolta(`/estudio/aprovacoes/${encodeURIComponent(j.id)}`, escolhas)} className="btn" aria-label={`Abrir peça de ${j.productName}, ${j.channelsLabel}`}>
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
      </ListaComFiltros>
    </>
  );
}
