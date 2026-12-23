import { integrationStatuses } from '@/lib/integrations/status';
import styles from '../estudio.module.css';

const BADGE: Record<string, string> = {
  conectado: 'badge badge--ok',
  simulado: 'badge badge--alerta',
  nao_conectado: 'badge badge--alerta',
  desligado: 'badge',
};

export default function ConfiguracoesPage() {
  const itens = integrationStatuses(process.env);

  return (
    <>
      <header className={styles.pageHead}>
        <h1>Configurações</h1>
        <p className="lead">Situação das integrações. Esta tela mostra estados, nunca chaves ou valores secretos.</p>
      </header>

      <section aria-labelledby="integracoes-titulo">
        <h2 id="integracoes-titulo">Integrações</h2>
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Situação das integrações</caption>
            <thead>
              <tr>
                <th scope="col">Integração</th>
                <th scope="col">Situação</th>
                <th scope="col">Detalhe</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.id}>
                  <td className={styles.tableCell}>{i.name}</td>
                  <td>
                    <span className={BADGE[i.state] ?? 'badge'}>{i.label}</span>
                  </td>
                  <td>{i.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="pendencias-titulo">
        <h2 id="pendencias-titulo">Pendências antes do lançamento</h2>
        <ul className={styles.checkList}>
          <li>Contas de Instagram e TikTok: conectar e testar no ambiente de prévia.</li>
          <li>Google Ads e Meta Ads: ligar a integração, testar e obter autorização expressa do responsável.</li>
          <li>Publicação e ativação de anúncios seguem desligadas até autorização do responsável.</li>
          <li>Melhor Envio: cotação segue indisponível até contratação e teste. Cotação indisponível nunca vira frete zero.</li>
        </ul>
      </section>
    </>
  );
}
