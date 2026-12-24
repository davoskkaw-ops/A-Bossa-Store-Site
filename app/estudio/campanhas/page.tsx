import Link from 'next/link';
import { Icone } from '@/components/studio/Icones';
import { CampanhaForm } from '@/components/studio/StudioForms';
import { getSessionUser, requireRole } from '@/lib/auth/session';
import { formatBRL } from '@/lib/domain/money';
import { canAuthorizeBudget, listCampaigns } from '@/lib/services/campaigns';
import { dadosDaCriacao, fotoDeConteudo } from '../dados';
import { Tarefa } from '../Tarefa';
import styles from '../estudio.module.css';

export default async function CampanhasPage({ searchParams }: { searchParams: Promise<{ peca?: string }> }) {
  await requireRole(['estudio'], '/estudio');
  const [{ peca }, rows, { pecas, campanhas }, user] = await Promise.all([searchParams, listCampaigns(), dadosDaCriacao(), getSessionUser()]);
  const podeAutorizar = canAuthorizeBudget(user?.roles ?? []);
  const inicial = pecas.find((p) => p.id === peca);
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

      {rows.length === 0 ? (
        <p className={styles.nada}>Nenhuma campanha criada.</p>
      ) : (
        <ul className={styles.lista}>
          {rows.map((c) => (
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
                <Link href={`/estudio/campanhas/${encodeURIComponent(c.id)}`} className="btn" aria-label={`Abrir a campanha ${c.name}`}>
                  Abrir
                </Link>
              }
            />
          ))}
        </ul>
      )}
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
