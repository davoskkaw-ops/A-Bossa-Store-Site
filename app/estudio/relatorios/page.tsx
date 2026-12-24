import Link from 'next/link';
import { ListaComFiltros } from '@/components/admin/Lista';
import { TextField } from '@/components/store/Field';
import { CAMPAIGN_STATUS_LABEL } from '@/lib/domain/content';
import { comVolta, naPagina, opcaoDoFiltro, textoDoFiltro, type Escolhas, type Parametro } from '@/lib/domain/listas';
import { campaignReport, CHANNEL_NAME, listCampaigns } from '@/lib/services/campaigns';
import { CANAIS_DE_ANUNCIO, filtrarCampanhas, SITUACOES_DE_CAMPANHA } from '@/lib/services/listas-do-estudio';
import { dadosDaCriacao, fotoDeConteudo } from '../dados';
import { Escolha } from '../Escolha';
import { Tarefa } from '../Tarefa';
import styles from '../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

// Relatórios: mostra só o que tem medição. Sem dados do canal, a tela diz isso.
export default async function RelatoriosPage({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await requireRole(['estudio'], '/estudio');
  const [sp, rows, { pecas, campanhas }] = await Promise.all([searchParams, listCampaigns(), dadosDaCriacao()]);
  const q = textoDoFiltro(sp.q);
  const canal = opcaoDoFiltro(sp.canal, CANAIS_DE_ANUNCIO);
  const situacao = opcaoDoFiltro(sp.situacao, SITUACOES_DE_CAMPANHA);
  const lista = filtrarCampanhas(rows, { q, canal, situacao, pagina: Number(sp.pagina) });
  const escolhas: Escolhas = { q, canal, situacao, pagina: naPagina(lista) };
  const env = process.env;
  const foto = (id: string) => fotoDeConteudo(pecas.find((p) => p.id === campanhas.find((c) => c.id === id)?.productId))?.src;

  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Relatórios</h1>
      </header>
      <p className={styles.apoio}>Investimento, alcance, cliques e vendas aparecem aqui quando a conta de anúncios enviar os dados.</p>

      <ListaComFiltros
        base="/estudio/relatorios"
        lista={lista}
        escolhas={escolhas}
        filtros={['q', 'canal', 'situacao']}
        unidade={['campanha', 'campanhas']}
        campos={
          <>
            <TextField id="filtro-q" name="q" type="search" label="Campanha ou peça" defaultValue={q} />
            <Escolha nome="canal" rotulo="Canal" todas="Todos" valor={canal} opcoes={CHANNEL_NAME} />
            <Escolha nome="situacao" rotulo="Situação" todas="Todas" valor={situacao} opcoes={CAMPAIGN_STATUS_LABEL} />
          </>
        }
        semDados={
          <>
            Sem campanhas para medir. <Link href="/estudio/campanhas">Criar campanha</Link>
          </>
        }
        semResultado="Nenhuma campanha com estes filtros."
        verTodos="Ver todas as campanhas"
        classeVazio={styles.nada}
      >
        <ul className={styles.lista}>
          {lista.itens.map((c) => {
            const rep = campaignReport(c, env);
            return (
              <Tarefa
                key={c.id}
                id={c.id}
                nome={c.name}
                foto={foto(c.id)}
                dados={[c.channelName]}
                situacao={c.statusLabel}
                acao={
                  <Link href={comVolta(`/estudio/campanhas/${encodeURIComponent(c.id)}?de=relatorios`, escolhas)} className="btn" aria-label={`Abrir a campanha ${c.name}`}>
                    Abrir
                  </Link>
                }
              >
                <dl className={styles.dados}>
                  <div>
                    <dt>Medição</dt>
                    <dd>{rep.message}</dd>
                  </div>
                  <div>
                    <dt>Fonte</dt>
                    <dd>{rep.source}</dd>
                  </div>
                  <div>
                    <dt>Período</dt>
                    <dd>{rep.period}</dd>
                  </div>
                </dl>
              </Tarefa>
            );
          })}
        </ul>
      </ListaComFiltros>
    </>
  );
}
