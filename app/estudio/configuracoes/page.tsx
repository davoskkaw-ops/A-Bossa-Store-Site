import { integrationStatuses } from '@/lib/integrations/status';
import { semSigla } from '../dados';
import styles from '../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

const TOM: Record<string, string> = {
  conectado: 'badge--ok',
  simulado: 'badge--alerta',
  nao_conectado: 'badge--alerta',
  desligado: '',
};

export default async function ConfiguracoesPage() {
  await requireRole(['estudio'], '/estudio');
  const itens = integrationStatuses(process.env);

  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Configurações</h1>
      </header>
      <p className={styles.apoio}>Situação das conexões. Chaves e senhas não aparecem aqui.</p>

      <ul className={styles.conexoes}>
        {itens.map((i) => (
          <li key={i.id}>
            <h2>{i.name}</h2>
            <p>{semSigla(i.detail)}</p>
            <span className={`badge ${TOM[i.state] ?? ''}`}>{i.label}</span>
          </li>
        ))}
      </ul>

      <section className={styles.secao} aria-labelledby="pendencias-titulo">
        <h2 id="pendencias-titulo">Antes do lançamento</h2>
        <ul className={styles.textos}>
          <li>Contas de Instagram e TikTok: conectar e testar no ambiente de prévia.</li>
          <li>Google Ads e Meta Ads: ligar a integração, testar e obter autorização expressa do responsável.</li>
          <li>Publicação e ativação de anúncios seguem desligadas até autorização do responsável.</li>
          <li>Melhor Envio: cotação segue indisponível até contratação e teste. Cotação indisponível nunca vira frete zero.</li>
        </ul>
      </section>
    </>
  );
}
