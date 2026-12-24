import { fotosDasTarefas, fotosDosProdutos } from '@/app/estudio/dados';
import { exigirGestao } from '@/components/admin/access';
import { FilaDeVerbas } from '@/components/admin/FilaDeVerbas';
import { dataHora, reais } from '@/components/admin/format';
import { lerPeriodo } from '@/components/admin/periodo';
import { Badge, PageHead, Vazio, Voltar } from '@/components/admin/ui';
import { verbasParaDecidir } from '@/lib/services/campaigns';
import styles from '../../admin.module.css';

export const metadata = { title: 'Verbas de campanha' };

// O estúdio prepara a campanha e pede; a gestão confere conta, valor e limite e decide aqui.
export default async function Verbas({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  await exigirGestao();
  const periodo = lerPeriodo((await searchParams).periodo);
  const [{ aguardando, decididas }, fotosPecas, fotosCriativos] = await Promise.all([verbasParaDecidir(process.env), fotosDosProdutos(), fotosDasTarefas()]);

  return (
    <>
      {periodo ? <Voltar href={`/admin?periodo=${periodo}`}>Visão geral</Voltar> : <Voltar href="/admin/financeiro">Financeiro</Voltar>}
      <PageHead titulo="Verbas de campanha" texto="Pedidos do estúdio que esperam a sua decisão. Autorizar libera o valor, mas não ativa a campanha nem gasta nada." />
      <FilaDeVerbas
        verbas={aguardando.map((v) => ({
          ...v,
          foto: v.productId ? fotosPecas.get(v.productId) : undefined,
          fotoCriativo: v.criativo ? fotosCriativos.get(v.criativo.jobId)?.src : undefined,
        }))}
      />

      <section aria-labelledby="decididas-titulo" className={styles.secao}>
        <h2 id="decididas-titulo">Decisões recentes</h2>
        {decididas.length === 0 ? (
          <Vazio>Nenhuma verba decidida ainda.</Vazio>
        ) : (
          <table className={styles.tabela}>
            <caption className="sr-only">Verbas autorizadas e recusadas</caption>
            <thead>
              <tr>
                <th scope="col">Campanha</th>
                <th scope="col">Conta</th>
                <th scope="col" className="num">Valor por dia</th>
                <th scope="col">Decisão</th>
                <th scope="col">Responsável</th>
              </tr>
            </thead>
            <tbody>
              {decididas.map((d) => (
                <tr key={d.id}>
                  <td>
                    {d.nome}
                    {d.motivo ? <span className={styles.sub}>Motivo: {d.motivo}</span> : null}
                  </td>
                  <td data-rotulo="Conta">{d.conta}</td>
                  <td className="num" data-rotulo="Valor por dia">{reais(d.valorCents)}</td>
                  <td data-rotulo="Decisão">
                    <span>
                      <Badge tom={d.decisao === 'autorizada' ? 'ok' : 'erro'}>{d.decisao === 'autorizada' ? 'Autorizada' : 'Recusada'}</Badge>
                      {d.limiteCents !== undefined ? (
                        <span className={styles.sub}>
                          Limite de {reais(d.limiteCents)} por dia
                          {d.totalCents !== undefined ? `, até ${reais(d.totalCents)} no período` : ''}
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td data-rotulo="Responsável">
                    <span>
                      {d.por}
                      <span className={styles.sub}>{dataHora(d.em)}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
