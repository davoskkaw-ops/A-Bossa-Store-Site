import Link from 'next/link';
import { campaignReport, listCampaigns } from '@/lib/services/campaigns';
import { dadosDaCriacao, fotoDeConteudo } from '../dados';
import { Tarefa } from '../Tarefa';
import styles from '../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

// Relatórios: mostra só o que tem medição. Sem dados do canal, a tela diz isso.
export default async function RelatoriosPage() {
  await requireRole(['estudio'], '/estudio');
  const [rows, { pecas, campanhas }] = await Promise.all([listCampaigns(), dadosDaCriacao()]);
  const env = process.env;
  const foto = (id: string) => fotoDeConteudo(pecas.find((p) => p.id === campanhas.find((c) => c.id === id)?.productId))?.src;

  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Relatórios</h1>
      </header>
      <p className={styles.apoio}>Investimento, alcance, cliques e vendas aparecem aqui quando a conta de anúncios enviar os dados.</p>

      {rows.length === 0 ? (
        <p className={styles.nada}>
          Sem campanhas para medir. <Link href="/estudio/campanhas">Criar campanha</Link>
        </p>
      ) : (
        <ul className={styles.lista}>
          {rows.map((c) => {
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
                  <Link href={`/estudio/campanhas/${encodeURIComponent(c.id)}`} className="btn" aria-label={`Abrir a campanha ${c.name}`}>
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
      )}
    </>
  );
}
