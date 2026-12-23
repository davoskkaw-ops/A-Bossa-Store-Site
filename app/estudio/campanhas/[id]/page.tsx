import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, AlterarVerbaForm, AutorizarVerbaForm } from '@/components/studio/StudioForms';
import { ativarCampanha, pausarCampanha, pedirAprovacaoCampanha } from '@/app/actions/estudio';
import { getSessionUser } from '@/lib/auth/session';
import { canActivateCampaign, canRequestCampaignApproval, CAMPAIGN_STATUS_LABEL } from '@/lib/domain/content';
import { formatBRL } from '@/lib/domain/money';
import { adsGate } from '@/lib/integrations/status';
import { canAuthorizeBudget, campaignReport, CHANNEL_NAME, findCampaign } from '@/lib/services/campaigns';
import { formatDateTime } from '@/lib/services/content';
import styles from '../../estudio.module.css';

export default async function CampanhaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await findCampaign(id);
  if (!found) notFound();
  const { campaign: c, productName, audit } = found;
  const env = process.env;
  const user = await getSessionUser();
  const podeAutorizar = canAuthorizeBudget(user?.roles ?? []);
  const report = campaignReport(c, env);
  const pedido = formatBRL(c.dailyBudgetCents);
  const reqGate = canRequestCampaignApproval(c);
  const actGate = canActivateCampaign(c, adsGate(c.channel, env));
  const auth = c.budgetAuthorization;
  const historico = [...audit].reverse();

  return (
    <>
      <header className={styles.pageHead}>
        <p className="eyebrow">
          <Link href="/estudio/campanhas">Campanhas</Link> · {CHANNEL_NAME[c.channel]}
        </p>
        <h1>{c.name}</h1>
        <p className={styles.meta}>
          <span className="badge">{CAMPAIGN_STATUS_LABEL[c.status]}</span>
          <span>Orçamento pedido: {pedido} por dia</span>
        </p>
      </header>

      <section aria-labelledby="dados-titulo">
        <h2 id="dados-titulo">Dados</h2>
        <dl className={styles.dl}>
          <div>
            <dt>Produto</dt>
            <dd>{productName ?? 'Sem produto específico'}</dd>
          </div>
          <div>
            <dt>Objetivo</dt>
            <dd>{c.objective}</dd>
          </div>
          <div>
            <dt>Público</dt>
            <dd>{c.audience}</dd>
          </div>
          <div>
            <dt>Período</dt>
            <dd>{report.period}</dd>
          </div>
          <div>
            <dt>Verba</dt>
            <dd>
              {auth
                ? `Autorizada por ${auth.by} em ${formatDateTime(auth.at)}. Limite ${formatBRL(auth.limitCents)} por dia.`
                : 'Pendente do responsável. Sem autorização, a campanha não ativa.'}
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.section} aria-labelledby="acoes-titulo">
        <h2 id="acoes-titulo">Ações</h2>
        <div className={styles.stack}>
          {(c.status === 'rascunho' || c.status === 'pausada') && (
            <ActionForm
              action={pedirAprovacaoCampanha}
              hidden={{ campanha: c.id }}
              label="Pedir aprovação"
              variant="primary"
              disabled={!reqGate.ok}
              reason={reqGate.ok ? 'Envia a campanha ao responsável para análise.' : reqGate.reason}
            />
          )}

          {c.status === 'aguardando_aprovacao' && podeAutorizar && <AutorizarVerbaForm campanhaId={c.id} pedido={pedido} />}
          {c.status === 'aguardando_aprovacao' && !podeAutorizar && (
            <p className="notice notice--alerta">Aguardando autorização do responsável (papel de gestão). Você não autoriza gasto.</p>
          )}

          {c.status !== 'ativa' && <AlterarVerbaForm campanhaId={c.id} atual={pedido} />}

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

          {c.status === 'ativa' && (
            <ActionForm action={pausarCampanha} hidden={{ campanha: c.id }} label="Pausar campanha" />
          )}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="medicao-titulo">
        <h2 id="medicao-titulo">Medição</h2>
        <dl className={styles.dl}>
          <div>
            <dt>Resultado</dt>
            <dd>{report.message}</dd>
          </div>
          <div>
            <dt>Fonte</dt>
            <dd>{report.source}</dd>
          </div>
          <div>
            <dt>Período</dt>
            <dd>{report.period}</dd>
          </div>
        </dl>
      </section>

      <section className={styles.section} aria-labelledby="historico-titulo">
        <h2 id="historico-titulo">Histórico</h2>
        {historico.length === 0 ? (
          <p className={styles.empty}>Sem registros ainda.</p>
        ) : (
          <ol className={styles.checkList}>
            {historico.map((h) => (
              <li key={`${h.at}-${h.text}`}>
                <span className={styles.meta}>
                  {formatDateTime(h.at)} · {h.actor}
                </span>
                <br />
                {h.text}
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
