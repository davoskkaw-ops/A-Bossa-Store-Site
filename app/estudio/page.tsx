import Link from 'next/link';
import { PaginasDaLista } from '@/components/admin/Lista';
import { Icone } from '@/components/studio/Icones';
import { CUSTO_PREVISTO_TEXTO, listJobs, listStudioProducts, studioOverview, type JobRow } from '@/lib/services/content';
import { progressoDaTarefa } from '@/lib/domain/content';
import { naPagina, textoDaContagem, type Escolhas, type Parametro } from '@/lib/domain/listas';
import { paginar, type Pagina } from '@/lib/domain/paginacao';
import { PECAS_POR_PAGINA } from '@/lib/services/listas-do-estudio';
import { fotosDasTarefas, fotosDosProdutos } from './dados';
import { Tarefa } from './Tarefa';
import styles from './estudio.module.css';
import { requireRole } from '@/lib/auth/session';

function versoes(n: number): string {
  return n === 1 ? '1 versão' : `${n} versões`;
}

export default async function VisaoGeralPage({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await requireRole(['estudio'], '/estudio');
  const [sp, o, jobs, fotos, { publicados, arquivadosNomes }, fotosPecas] = await Promise.all([
    searchParams,
    studioOverview(),
    listJobs(),
    fotosDasTarefas(),
    listStudioProducts(),
    fotosDosProdutos(),
  ]);
  // Cada seção já é uma situação e tem a sua página. A busca e os outros filtros ficam em Aprovações, para onde os números levam.
  const fatia = <T,>(linhas: T[], pagina: Parametro) => paginar(linhas, Number(pagina), PECAS_POR_PAGINA);
  const revisar = fatia(jobs.filter((j) => j.status === 'pronto_para_revisao'), sp.paginaRevisar);
  const rejeitadas = fatia(jobs.filter((j) => j.status === 'rejeitado'), sp.paginaRejeitadas);
  const falhas = fatia(jobs.filter((j) => j.status === 'falhou'), sp.paginaFalhas);
  const producao = fatia(jobs.filter((j) => j.status === 'na_fila' || j.status === 'gerando'), sp.paginaProducao);
  const comAviso = fatia(publicados.filter((p) => p.warnings.length > 0), sp.paginaFotos);
  const escolhas: Escolhas = {
    paginaRevisar: naPagina(revisar),
    paginaRejeitadas: naPagina(rejeitadas),
    paginaFalhas: naPagina(falhas),
    paginaProducao: naPagina(producao),
    paginaFotos: naPagina(comAviso),
  };
  const paginas = (nome: string, ancora: string, assunto: string, lista: Pagina<unknown>) => (
    <PaginasDaLista base="/estudio" ancora={ancora} rotulo={`Páginas de ${assunto}`} nome={nome} escolhas={escolhas} pagina={lista.pagina} paginas={lista.paginas} />
  );
  const publicacaoDesligada = process.env.PUBLISH_ENABLED !== 'true';
  const anunciosDesligados = process.env.ADS_ENABLED !== 'true';
  const numeros = [
    { valor: o.prontosParaRevisao, rotulo: 'Pronto para revisão', href: '/estudio/aprovacoes?situacao=pronto_para_revisao' },
    { valor: o.falhas, rotulo: 'Falhas', href: '/estudio/aprovacoes?situacao=falhou' },
    { valor: o.emProducao, rotulo: 'Em produção', href: '#producao' },
    { valor: o.agendadas, rotulo: 'Agendadas', href: '/estudio/calendario' },
    { valor: o.campanhasAguardando, rotulo: 'Campanhas à espera de verba', href: '/estudio/campanhas?situacao=aguardando_aprovacao' },
  ];
  const linha = (j: JobRow, acao: string, tom?: 'ok' | 'erro' | 'alerta') => (
    <Tarefa
      key={j.id}
      id={j.id}
      nome={j.productName}
      foto={fotos.get(j.id)}
      dados={[j.channelsLabel, j.formatLabel, `Origem: ${j.origemLabel.toLowerCase()}`, versoes(j.versionCount)]}
      situacao={j.statusLabel}
      tom={tom}
      acao={
        <Link href={`/estudio/aprovacoes/${encodeURIComponent(j.id)}`} className="btn" aria-label={`${acao}: ${j.productName}, ${j.channelsLabel}`}>
          {acao}
        </Link>
      }
    >
      {j.failureReason ? (
        <p className="notice notice--erro">{j.failureReason}</p>
      ) : (
        j.rejeicao && (
          <p className="notice notice--alerta">
            Rejeitada por {j.rejeicao.por}. Motivo: {j.rejeicao.motivo}
          </p>
        )
      )}
    </Tarefa>
  );

  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Visão geral</h1>
        <Link href="/estudio/criar" className={`btn btn--primary ${styles.nova}`}>
          <Icone nome="mais" />
          Nova criação
        </Link>
      </header>

      <ul className={styles.numeros} aria-label="Resumo">
        {numeros.map((n) => (
          <li key={n.rotulo}>
            <Link href={n.href}>
              <strong>{n.valor}</strong>
              <span>{n.rotulo}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section className={styles.secao} aria-labelledby="revisar-titulo">
        <h2 id="revisar-titulo">Pronto para revisão</h2>
        {revisar.total === 0 ? (
          <p className={styles.nada}>
            Nada esperando revisão. <Link href="/estudio/criar">Criar conteúdo</Link>
          </p>
        ) : (
          <ul className={styles.lista}>{revisar.itens.map((j) => linha(j, 'Revisar', 'ok'))}</ul>
        )}
        {paginas('paginaRevisar', 'revisar-titulo', 'peças para revisar', revisar)}
      </section>

      {rejeitadas.total > 0 && (
        <section className={styles.secao} aria-labelledby="rejeitadas-titulo">
          <h2 id="rejeitadas-titulo">Rejeitadas, para refazer</h2>
          <ul className={styles.lista}>{rejeitadas.itens.map((j) => linha(j, 'Refazer', 'alerta'))}</ul>
          {paginas('paginaRejeitadas', 'rejeitadas-titulo', 'peças rejeitadas', rejeitadas)}
        </section>
      )}

      {falhas.total > 0 && (
        <section className={styles.secao} aria-labelledby="falhas-titulo">
          <h2 id="falhas-titulo">Falhas</h2>
          <ul className={styles.lista}>{falhas.itens.map((j) => linha(j, 'Corrigir', 'erro'))}</ul>
          {paginas('paginaFalhas', 'falhas-titulo', 'falhas', falhas)}
        </section>
      )}

      <section id="producao" className={styles.secao} aria-labelledby="producao-titulo">
        <h2 id="producao-titulo">Em produção</h2>
        {producao.total === 0 ? (
          <p className={styles.nada}>Nenhuma tarefa na fila agora.</p>
        ) : (
          <ul className={styles.lista}>
            {producao.itens.map((j) => (
              <Tarefa
                key={j.id}
                id={j.id}
                nome={j.productName}
                foto={fotos.get(j.id)}
                dados={[j.channelsLabel, j.formatLabel]}
                situacao={j.statusLabel}
                acao={
                  <progress max={100} value={progressoDaTarefa(j.status)} className={styles.progresso}>
                    {progressoDaTarefa(j.status)}%
                  </progress>
                }
              />
            ))}
          </ul>
        )}
        {paginas('paginaProducao', 'producao-titulo', 'peças em produção', producao)}
        <p className={styles.miudo}>{CUSTO_PREVISTO_TEXTO}</p>
      </section>

      {(comAviso.total > 0 || arquivadosNomes.length > 0) && (
        <section className={styles.secao} aria-labelledby="fotos-titulo">
          <h2 id="fotos-titulo">Fotos e peças a corrigir</h2>
          {comAviso.total > 0 && (
            <details className={styles.abre} open={Boolean(sp.paginaFotos)}>
              <summary>
                {textoDaContagem(comAviso.total, comAviso.total, 'peça com aviso de foto', 'peças com aviso de foto')}
                <Icone nome="baixo" />
              </summary>
              <ul className={styles.lista}>
                {comAviso.itens.map((p) => (
                  <Tarefa key={p.id} id={`aviso-${p.id}`} nome={p.name} foto={fotosPecas.get(p.id)} dados={[p.warnings.join(' ')]} situacao="Conferir foto" tom="alerta" />
                ))}
              </ul>
              {paginas('paginaFotos', 'fotos-titulo', 'peças com aviso de foto', comAviso)}
            </details>
          )}
          {arquivadosNomes.length > 0 && (
            <p className={styles.nada}>
              Arquivadas, não geram conteúdo: {arquivadosNomes.map((p) => p.name).join(', ')}. Para usar uma delas, reative em Produtos, no
              painel de gestão.
            </p>
          )}
        </section>
      )}

      {(publicacaoDesligada || anunciosDesligados) && (
        <section className={styles.secao} aria-labelledby="canais-titulo">
          <h2 id="canais-titulo">Canais</h2>
          <ul className={styles.textos}>
            <li>A geração é simulada: legenda e montagem com as fotos da loja, sem imagem ou vídeo novos.</li>
            {publicacaoDesligada && <li>Publicação desligada até a autorização do responsável.</li>}
            {anunciosDesligados && <li>Anúncios sem conexão. As campanhas ficam em rascunho e não gastam verba.</li>}
          </ul>
          <p>
            <Link href="/estudio/configuracoes" className={styles.link}>
              Ver as conexões
            </Link>
          </p>
        </section>
      )}
    </>
  );
}
