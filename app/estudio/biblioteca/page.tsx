import Link from 'next/link';
import { ListaComFiltros } from '@/components/admin/Lista';
import { diasDoPeriodo, lerPeriodo, PERIODO_LABEL } from '@/components/admin/periodo';
import { TextField } from '@/components/store/Field';
import { CHANNEL_LABEL } from '@/lib/domain/content';
import { comVolta, naPagina, opcaoDoFiltro, textoDoFiltro, type Escolhas, type Parametro } from '@/lib/domain/listas';
import { CONTENT_CHANNELS, formatDateTime, libraryRows } from '@/lib/services/content';
import { filtrarBiblioteca, SITUACAO_DA_VERSAO, type SituacaoDaVersao } from '@/lib/services/listas-do-estudio';
import { fotosDasVersoes } from '../dados';
import { Escolha } from '../Escolha';
import { MiniaturaDaPeca } from '../MiniaturaDaPeca';
import styles from '../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

const SITUACOES = Object.keys(SITUACAO_DA_VERSAO) as SituacaoDaVersao[];

export default async function BibliotecaPage({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await requireRole(['estudio'], '/estudio');
  const [sp, rows, fotos] = await Promise.all([searchParams, libraryRows(), fotosDasVersoes()]);
  const q = textoDoFiltro(sp.q);
  const situacao = opcaoDoFiltro(sp.situacao, SITUACOES);
  const canal = opcaoDoFiltro(sp.canal, CONTENT_CHANNELS);
  const periodo = lerPeriodo(textoDoFiltro(sp.periodo));
  const lista = filtrarBiblioteca(rows, { q, situacao, canal, dias: periodo && diasDoPeriodo(periodo), agora: new Date(), pagina: Number(sp.pagina) });
  const escolhas: Escolhas = { q, situacao, canal, periodo, pagina: naPagina(lista) };

  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Biblioteca</h1>
      </header>
      <p className={styles.apoio}>Todas as versões geradas, da mais recente para a mais antiga.</p>

      <ListaComFiltros
        base="/estudio/biblioteca"
        lista={lista}
        escolhas={escolhas}
        filtros={['q', 'situacao', 'canal', 'periodo']}
        unidade={['versão', 'versões']}
        campos={
          <>
            <TextField id="filtro-q" name="q" type="search" label="Peça" defaultValue={q} />
            <Escolha nome="situacao" rotulo="Situação" todas="Todas" valor={situacao} opcoes={SITUACAO_DA_VERSAO} />
            <Escolha nome="canal" rotulo="Canal" todas="Todos" valor={canal} opcoes={CHANNEL_LABEL} />
            <Escolha nome="periodo" rotulo="Período" todas="Todo o período" valor={periodo ?? ''} opcoes={PERIODO_LABEL} />
          </>
        }
        semDados={
          <>
            Nenhuma peça ainda. <Link href="/estudio/criar">Criar conteúdo</Link>
          </>
        }
        semResultado="Nenhuma versão com estes filtros."
        verTodos="Ver todas as versões"
        classeVazio={styles.nada}
      >
        <ul className={styles.galeria}>
          {lista.itens.map((r) => (
            <li key={r.versionId}>
              <Link href={comVolta(`/estudio/aprovacoes/${encodeURIComponent(r.jobId)}?versao=${encodeURIComponent(r.versionId)}&de=biblioteca`, escolhas)}>
                <MiniaturaDaPeca foto={fotos.get(r.versionId)} alt="" sizes="(min-width: 1200px) 20vw, (min-width: 700px) 30vw, 45vw" />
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
      </ListaComFiltros>
    </>
  );
}
