import Link from 'next/link';
import { Icone } from '@/components/studio/Icones';
import { CUSTO_PREVISTO_TEXTO, listJobs, listStudioProducts, studioOverview, type JobRow } from '@/lib/services/content';
import { progressoDaTarefa } from '@/lib/domain/content';
import { fotosDasTarefas, fotosDosProdutos } from './dados';
import { Tarefa } from './Tarefa';
import styles from './estudio.module.css';
import { requireRole } from '@/lib/auth/session';

function versoes(n: number): string {
  return n === 1 ? '1 versão' : `${n} versões`;
}

export default async function VisaoGeralPage() {
  await requireRole(['estudio'], '/estudio');
  const [o, jobs, fotos, { publicados, arquivadosNomes }, fotosPecas] = await Promise.all([
    studioOverview(),
    listJobs(),
    fotosDasTarefas(),
    listStudioProducts(),
    fotosDosProdutos(),
  ]);
  const revisar = jobs.filter((j) => j.status === 'pronto_para_revisao');
  const rejeitadas = jobs.filter((j) => j.status === 'rejeitado');
  const falhas = jobs.filter((j) => j.status === 'falhou');
  const producao = jobs.filter((j) => j.status === 'na_fila' || j.status === 'gerando');
  const comAviso = publicados.filter((p) => p.warnings.length > 0);
  const publicacaoDesligada = process.env.PUBLISH_ENABLED !== 'true';
  const anunciosDesligados = process.env.ADS_ENABLED !== 'true';
  const numeros = [
    { valor: o.prontosParaRevisao, rotulo: 'Pronto para revisão', href: '/estudio/aprovacoes' },
    { valor: o.falhas, rotulo: 'Falhas', href: '/estudio/aprovacoes' },
    { valor: o.emProducao, rotulo: 'Em produção', href: '#producao' },
    { valor: o.agendadas, rotulo: 'Agendadas', href: '/estudio/calendario' },
    { valor: o.campanhasAguardando, rotulo: 'Campanhas à espera de verba', href: '/estudio/campanhas' },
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
        {revisar.length === 0 ? (
          <p className={styles.nada}>
            Nada esperando revisão. <Link href="/estudio/criar">Criar conteúdo</Link>
          </p>
        ) : (
          <ul className={styles.lista}>{revisar.map((j) => linha(j, 'Revisar', 'ok'))}</ul>
        )}
      </section>

      {rejeitadas.length > 0 && (
        <section className={styles.secao} aria-labelledby="rejeitadas-titulo">
          <h2 id="rejeitadas-titulo">Rejeitadas, para refazer</h2>
          <ul className={styles.lista}>{rejeitadas.map((j) => linha(j, 'Refazer', 'alerta'))}</ul>
        </section>
      )}

      {falhas.length > 0 && (
        <section className={styles.secao} aria-labelledby="falhas-titulo">
          <h2 id="falhas-titulo">Falhas</h2>
          <ul className={styles.lista}>{falhas.map((j) => linha(j, 'Corrigir', 'erro'))}</ul>
        </section>
      )}

      <section id="producao" className={styles.secao} aria-labelledby="producao-titulo">
        <h2 id="producao-titulo">Em produção</h2>
        {producao.length === 0 ? (
          <p className={styles.nada}>Nenhuma tarefa na fila agora.</p>
        ) : (
          <ul className={styles.lista}>
            {producao.map((j) => (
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
        <p className={styles.miudo}>{CUSTO_PREVISTO_TEXTO}</p>
      </section>

      {(comAviso.length > 0 || arquivadosNomes.length > 0) && (
        <section className={styles.secao} aria-labelledby="fotos-titulo">
          <h2 id="fotos-titulo">Fotos e peças a corrigir</h2>
          {comAviso.length > 0 && (
            <details className={styles.abre}>
              <summary>
                {comAviso.length === 1 ? '1 peça com aviso de foto' : `${comAviso.length} peças com aviso de foto`}
                <Icone nome="baixo" />
              </summary>
              <ul className={styles.lista}>
                {comAviso.map((p) => (
                  <Tarefa key={p.id} id={`aviso-${p.id}`} nome={p.name} foto={fotosPecas.get(p.id)} dados={[p.warnings.join(' ')]} situacao="Conferir foto" tom="alerta" />
                ))}
              </ul>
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
