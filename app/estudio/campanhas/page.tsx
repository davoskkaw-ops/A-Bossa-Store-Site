import Link from 'next/link';
import { ListaComFiltros } from '@/components/admin/Lista';
import { TextField } from '@/components/store/Field';
import { Icone } from '@/components/studio/Icones';
import { CampanhaForm } from '@/components/studio/StudioForms';
import { getSessionUser, requireRole } from '@/lib/auth/session';
import { CAMPAIGN_STATUS_LABEL } from '@/lib/domain/content';
import { comVolta, naPagina, opcaoDoFiltro, textoDoFiltro, type Escolhas, type Parametro } from '@/lib/domain/listas';
import { formatBRL } from '@/lib/domain/money';
import { canAuthorizeBudget, CHANNEL_NAME, listCampaigns } from '@/lib/services/campaigns';
import { CANAIS_DE_ANUNCIO, filtrarCampanhas, SITUACOES_DE_CAMPANHA } from '@/lib/services/listas-do-estudio';
import { dadosDaCriacao, fotoDeConteudo } from '../dados';
import { Escolha } from '../Escolha';
import { Tarefa } from '../Tarefa';
import styles from '../estudio.module.css';

export default async function CampanhasPage({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await requireRole(['estudio'], '/estudio');
  const [sp, rows, { pecas, campanhas }, user] = await Promise.all([searchParams, listCampaigns(), dadosDaCriacao(), getSessionUser()]);
  const podeAutorizar = canAuthorizeBudget(user?.roles ?? []);
  // "peca" vem do estúdio para preencher o formulário; não é filtro da lista.
  const peca = textoDoFiltro(sp.peca);
  const inicial = pecas.find((p) => p.id === peca);
  const q = textoDoFiltro(sp.q);
  const canal = opcaoDoFiltro(sp.canal, CANAIS_DE_ANUNCIO);
  const situacao = opcaoDoFiltro(sp.situacao, SITUACOES_DE_CAMPANHA);
  const lista = filtrarCampanhas(rows, { q, canal, situacao, pagina: Number(sp.pagina) });
  const escolhas: Escolhas = { q, canal, situacao, pagina: naPagina(lista) };
  const foto = (id: string) => fotoDeConteudo(pecas.find((p) => p.id === campanhas.find((c) => c.id === id)?.productId))?.src;

  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Campanhas</h1>
        <a href="#nova-campanha" className={`btn btn--primary ${styles.nova}`}>
          <Icone nome="mais" />
          Nova campanha
        </a>
      </header>
      <p className={styles.apoio}>
        Google Ads e Meta Ads, em rascunho. As contas de anúncio não estão conectadas: nada é enviado, ativado ou cobrado daqui.
      </p>

      <ListaComFiltros
        base="/estudio/campanhas"
        lista={lista}
        escolhas={{ peca, ...escolhas }}
        filtros={['q', 'canal', 'situacao']}
        unidade={['campanha', 'campanhas']}
        campos={
          <>
            <TextField id="filtro-q" name="q" type="search" label="Campanha ou peça" defaultValue={q} />
            <Escolha nome="canal" rotulo="Canal" todas="Todos" valor={canal} opcoes={CHANNEL_NAME} />
            <Escolha nome="situacao" rotulo="Situação" todas="Todas" valor={situacao} opcoes={CAMPAIGN_STATUS_LABEL} />
          </>
        }
        semDados="Nenhuma campanha criada."
        semResultado="Nenhuma campanha com estes filtros."
        verTodos="Ver todas as campanhas"
        classeVazio={styles.nada}
      >
        <ul className={styles.lista}>
          {lista.itens.map((c) => (
            <Tarefa
              key={c.id}
              id={c.id}
              nome={c.name}
              foto={foto(c.id)}
              dados={[
                c.channelName,
                c.productName ?? 'Sem peça específica',
                c.dailyBudgetCents > 0 ? `${formatBRL(c.dailyBudgetCents)} por dia` : 'Orçamento a definir',
                c.totalCents !== undefined && `${formatBRL(c.totalCents)} no período`,
                c.verba,
              ]}
              situacao={c.statusLabel}
              tom={c.authorized ? 'ok' : undefined}
              acao={
                <Link href={comVolta(`/estudio/campanhas/${encodeURIComponent(c.id)}`, escolhas)} className="btn" aria-label={`Abrir a campanha ${c.name}`}>
                  Abrir
                </Link>
              }
            />
          ))}
        </ul>
      </ListaComFiltros>
      {!podeAutorizar && rows.length > 0 && (
        <p className={styles.miudo}>Quem edita cria a campanha e pede aprovação. Só o responsável, no papel de gestão, autoriza a verba.</p>
      )}

      <section id="nova-campanha" className={styles.secao} aria-labelledby="nova-campanha-titulo">
        <h2 id="nova-campanha-titulo">Nova campanha</h2>
        <CampanhaForm
          key={inicial?.id ?? ''}
          produtos={pecas.map((p) => ({ id: p.id, name: p.name }))}
          produtoInicial={inicial?.id}
          destinoInicial={inicial ? `/produto/${inicial.slug}` : undefined}
        />
      </section>
    </>
  );
}
