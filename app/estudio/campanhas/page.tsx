import Link from 'next/link';
import { NovaCampanhaForm } from '@/components/studio/StudioForms';
import { getSessionUser } from '@/lib/auth/session';
import { formatBRL } from '@/lib/domain/money';
import { listStudioProducts } from '@/lib/services/content';
import { campaignReport, listCampaigns } from '@/lib/services/campaigns';
import styles from '../estudio.module.css';

export default async function CampanhasPage() {
  const [rows, { publicados }, user] = await Promise.all([listCampaigns(), listStudioProducts(), getSessionUser()]);
  const env = process.env;
  const podeAutorizar = !!user?.roles.includes('gestao');

  return (
    <>
      <header className={styles.pageHead}>
        <h1>Campanhas</h1>
        <p className="lead">
          Google Ads e Meta Ads. Você cria o rascunho e pede aprovação. A verba só é autorizada pelo responsável e nenhuma campanha é
          ativada sem integração ligada.
        </p>
      </header>

      <p className="notice notice--alerta">
        Integração de anúncios não conectada: nenhuma chamada real de API é feita. Ativar fica bloqueado.
      </p>

      <section className={styles.section} aria-labelledby="nova-campanha-titulo">
        <h2 id="nova-campanha-titulo">Nova campanha (rascunho)</h2>
        <NovaCampanhaForm produtos={publicados.map((p) => ({ id: p.id, name: p.name }))} />
      </section>

      <section className={styles.section} aria-labelledby="lista-campanhas-titulo">
        <h2 id="lista-campanhas-titulo">Campanhas</h2>
        {rows.length === 0 ? (
          <p className={styles.empty}>Nenhuma campanha criada.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Campanhas e situação</caption>
              <thead>
                <tr>
                  <th scope="col">Campanha</th>
                  <th scope="col">Canal</th>
                  <th scope="col">Produto</th>
                  <th scope="col">Situação</th>
                  <th scope="col" className="num">
                    Orçamento/dia
                  </th>
                  <th scope="col">Verba</th>
                  <th scope="col">Ação</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td className={styles.tableCell}>{c.name}</td>
                    <td>{c.channelName}</td>
                    <td>{c.productName ?? '—'}</td>
                    <td>{c.statusLabel}</td>
                    <td className="num">{formatBRL(c.dailyBudgetCents)}</td>
                    <td>{c.authorized ? 'Autorizada' : 'Pendente do responsável'}</td>
                    <td>
                      <Link href={`/estudio/campanhas/${encodeURIComponent(c.id)}`} className={styles.linkButton}>
                        Abrir
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!podeAutorizar && rows.length > 0 && (
          <p className="hint" style={{ marginTop: 12 }}>
            Autorizar verba é tarefa do responsável (papel de gestão). Editores criam e pedem aprovação.
          </p>
        )}
      </section>

      <section className={styles.section} aria-labelledby="relatorios-titulo">
        <h2 id="relatorios-titulo">Relatórios</h2>
        {rows.length === 0 ? (
          <p className={styles.empty}>Sem campanhas para medir.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Medição das campanhas</caption>
              <thead>
                <tr>
                  <th scope="col">Campanha</th>
                  <th scope="col">Medição</th>
                  <th scope="col">Fonte</th>
                  <th scope="col">Período</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const rep = campaignReport(c, env);
                  return (
                    <tr key={c.id}>
                      <td className={styles.tableCell}>{c.name}</td>
                      <td>{rep.message}</td>
                      <td>{rep.source}</td>
                      <td>{rep.period}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
