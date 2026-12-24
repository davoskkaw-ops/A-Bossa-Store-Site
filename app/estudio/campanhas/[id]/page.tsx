import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PaginasDaLista } from '@/components/admin/Lista';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { Icone } from '@/components/studio/Icones';
import { ActionForm, AlterarVerbaForm, AutorizarVerbaForm, CampanhaForm } from '@/components/studio/StudioForms';
import { ativarCampanha, pausarCampanha, pedirAprovacaoCampanha, retirarPedidoDeVerba } from '@/app/actions/estudio';
import { getSessionUser, requireRole } from '@/lib/auth/session';
import { canActivateCampaign, canEditCampaign, canRequestCampaignApproval, CAMPAIGN_STATUS_LABEL, diasDaCampanha } from '@/lib/domain/content';
import { formatBRL } from '@/lib/domain/money';
import { paginar } from '@/lib/domain/paginacao';
import { adsGate } from '@/lib/integrations/status';
import { canAuthorizeBudget, campaignReport, CHANNEL_NAME, findCampaign, textoDosDias, totalDoPedido } from '@/lib/services/campaigns';
import { formatDateTime } from '@/lib/services/content';
import { listaDeOrigem } from '@/lib/services/listas-do-estudio';
import { dadosDaCriacao, fotoDeConteudo } from '../../dados';
import styles from '../../estudio.module.css';

export default async function CampanhaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ editar?: string; de?: string; volta?: string; pagina?: string }> }) {
  await requireRole(['estudio'], '/estudio');
  const [{ id }, { editar, de, volta, pagina }] = await Promise.all([params, searchParams]);
  const [found, { pecas }, user] = await Promise.all([findCampaign(id), dadosDaCriacao(), getSessionUser()]);
  if (!found) notFound();
  const origem = listaDeOrigem(de, volta, 'campanhas');
  const { campaign: c, productName, audit } = found;
  const env = process.env;
  const podeAutorizar = canAuthorizeBudget(user?.roles ?? []);
  const report = campaignReport(c, env);
  const pedido = formatBRL(c.dailyBudgetCents);
  const dias = diasDaCampanha(c);
  const total = totalDoPedido(c);
  // O pedido em uma frase: por dia, por quanto tempo e o máximo no período.
  const resumo = dias !== undefined && total !== undefined ? `${pedido} por dia, por ${textoDosDias(dias)}, no máximo ${formatBRL(total)}` : undefined;
  const reqGate = canRequestCampaignApproval(c);
  const actGate = canActivateCampaign(c, adsGate(c.channel, env));
  const edicao = canEditCampaign(c.status);
  const auth = c.budgetAuthorization;
  const recusa = c.budgetRefusal;
  const historico = paginar([...audit].reverse(), Number(pagina), 10);
  const src = fotoDeConteudo(pecas.find((p) => p.id === c.productId))?.src;
  const dados: [string, string | undefined][] = [
    ['Peça', productName ?? 'Sem peça específica'],
    ['Objetivo', c.objective],
    ['Público', c.audience],
    ['Período', dias === undefined ? report.period : `${report.period}, ${textoDosDias(dias)}`],
    ['Orçamento pedido', c.dailyBudgetCents > 0 ? `${pedido} por dia` : 'A definir'],
    ['Total máximo do pedido', total === undefined ? 'A definir. Depende do orçamento, do início e do término.' : formatBRL(total)],
    [
      'Verba',
      auth
        ? `Autorizada por ${auth.by} em ${formatDateTime(auth.at)}. Limite de ${formatBRL(auth.limitCents)} por dia${auth.totalCents === undefined ? '' : `, até ${formatBRL(auth.totalCents)} no período`}.`
        : c.status === 'aguardando_aprovacao'
          ? 'À espera do responsável. Sem autorização, a campanha não ativa.'
          : recusa
            ? `Recusada por ${recusa.by} em ${formatDateTime(recusa.at)}.`
            : 'Ainda não pedida. Só o responsável, na gestão da loja, autoriza.',
    ],
    ['Página de destino', c.paginaDestino],
    ['Criativos', c.criativos],
    ['Textos', c.textos],
  ];

  return (
    <>
      <p className={styles.volta}>
        <Link href={origem.href} className={styles.link}>
          {origem.nome}
        </Link>
      </p>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>{c.name}</h1>
      </header>
      <p className={styles.situacaoLinha}>
        <span className={`badge ${auth ? 'badge--ok' : ''}`}>{CAMPAIGN_STATUS_LABEL[c.status]}</span>
        <span>{CHANNEL_NAME[c.channel]}</span>
      </p>

      <div className={`${styles.campanha} ${src ? '' : styles.campanhaSemFoto}`}>
        {src && <FotoPeca src={src} alt={`Foto de ${productName ?? c.name}`} proporcao="4 / 5" foco="50% 20%" sizes="(min-width: 900px) 30vw, 90vw" priority />}
        <dl className={styles.dados}>
          {dados.map(([rotulo, valor]) =>
            valor ? (
              <div key={rotulo}>
                <dt>{rotulo}</dt>
                <dd>{valor}</dd>
              </div>
            ) : null,
          )}
        </dl>
      </div>

      <section id="editar" className={styles.edicao} aria-label="Editar campanha">
        {edicao.ok ? (
          <details className={styles.abre} open={Boolean(editar)}>
            <summary>
              <Icone nome="editar" />
              Editar campanha
              <Icone nome="baixo" />
            </summary>
            <CampanhaForm
              key={editar ?? ''}
              foco={editar}
              produtos={[
                // A peça vinculada continua na lista mesmo que tenha saído da loja.
                ...(c.productId && !pecas.some((p) => p.id === c.productId) ? [{ id: c.productId, name: `${productName ?? 'Peça removida'} (fora da loja)` }] : []),
                ...pecas.map((p) => ({ id: p.id, name: p.name })),
              ]}
              produtoInicial={c.productId}
              destinoInicial={c.paginaDestino}
              campanha={{
                id: c.id,
                nome: c.name,
                canal: c.channel,
                objetivo: c.objective,
                publico: c.audience,
                orcamento: c.dailyBudgetCents > 0 ? (c.dailyBudgetCents / 100).toFixed(2).replace('.', ',') : '',
                inicio: c.startAt ?? '',
                termino: c.endAt ?? '',
                criativos: c.criativos ?? '',
                textos: c.textos ?? '',
              }}
            />
          </details>
        ) : (
          <p className={styles.miudo}>
            {edicao.reason}
            {c.status === 'aguardando_aprovacao' && ' Se algo precisa mudar agora, retire o pedido de verba: a campanha volta para rascunho.'}
          </p>
        )}
      </section>

      <section id="verba" className={styles.secao} aria-labelledby="acoes-titulo">
        <h2 id="acoes-titulo">Aprovação e verba</h2>
        <div className={styles.pilha}>
          {recusa && (
            <p className="notice notice--erro">
              Verba recusada por {recusa.by}. Motivo: {recusa.reason}
            </p>
          )}
          {(c.status === 'rascunho' || c.status === 'pausada') && (
            <ActionForm
              action={pedirAprovacaoCampanha}
              hidden={{ campanha: c.id }}
              label="Pedir aprovação"
              variant="primary"
              disabled={!reqGate.ok}
              pendingText="Enviando…"
              reason={reqGate.ok ? `Envia o pedido ao responsável: ${resumo}.` : reqGate.reason}
            />
          )}

          {c.status === 'aguardando_aprovacao' && podeAutorizar && (
            <AutorizarVerbaForm campanhaId={c.id} pedido={pedido} dias={dias === undefined ? undefined : textoDosDias(dias)} totalCents={total} conta={`${CHANNEL_NAME[c.channel]}${adsGate(c.channel, env).connected ? '' : ', ainda não conectada'}`} />
          )}
          {c.status === 'aguardando_aprovacao' && !podeAutorizar && (
            <p className="notice notice--alerta">À espera do responsável{resumo && `: ${resumo}`}. O pedido já está na fila de verbas da gestão, e só ela autoriza gasto.</p>
          )}
          {c.status === 'aguardando_aprovacao' && (
            <ActionForm
              action={retirarPedidoDeVerba}
              hidden={{ campanha: c.id }}
              label="Retirar o pedido de verba"
              pendingText="Retirando…"
              reason="A campanha volta para rascunho e sai da fila da gestão."
            />
          )}

          {c.status === 'aprovada' && (
            <ActionForm
              action={ativarCampanha}
              hidden={{ campanha: c.id }}
              label="Ativar campanha"
              variant="primary"
              disabled={!actGate.ok}
              reason={actGate.ok ? undefined : actGate.reason}
            />
          )}

          {c.status === 'ativa' && <ActionForm action={pausarCampanha} hidden={{ campanha: c.id }} label="Pausar campanha" />}

          {!edicao.ok && c.status !== 'ativa' && <AlterarVerbaForm key={c.dailyBudgetCents} campanhaId={c.id} atual={pedido} />}
        </div>
      </section>

      <section className={styles.secao} aria-labelledby="medicao-titulo">
        <h2 id="medicao-titulo">Resultados</h2>
        <dl className={styles.dados}>
          <div>
            <dt>Medição</dt>
            <dd>{report.message}</dd>
          </div>
          <div>
            <dt>Fonte</dt>
            <dd>{report.source}</dd>
          </div>
        </dl>
      </section>

      <section className={styles.secao} aria-labelledby="historico-titulo">
        <h2 id="historico-titulo">Histórico</h2>
        {historico.total === 0 ? (
          <p className={styles.nada}>Sem registros ainda.</p>
        ) : (
          <ol className={styles.historico}>
            {historico.itens.map((h, i) => (
              <li key={`${h.at}-${i}`}>
                <span className={styles.miudo}>
                  {formatDateTime(h.at)} · {h.actor}
                </span>
                {semPrefixo(h.text, c.id)}
              </li>
            ))}
          </ol>
        )}
        <PaginasDaLista base={`/estudio/campanhas/${encodeURIComponent(c.id)}`} ancora="historico-titulo" rotulo="Páginas do histórico" escolhas={{ de, volta }} pagina={historico.pagina} paginas={historico.paginas} />
      </section>
    </>
  );
}

/** O registro guarda "Campanha <id>: ..." para o filtro; na tela, o nome da campanha já está no título. */
function semPrefixo(text: string, id: string): string {
  const prefixo = `Campanha ${id}`;
  if (!text.startsWith(prefixo)) return text;
  const resto = text.slice(prefixo.length).replace(/^:?\s*/, '');
  return resto.charAt(0).toUpperCase() + resto.slice(1);
}
