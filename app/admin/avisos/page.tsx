import { exigirGestao } from '@/components/admin/access';
import { AlertasDeAcesso } from '@/components/admin/AlertasDeAcesso';
import { PendenciasDosLinks } from '@/components/admin/PendenciasDosLinks';
import { LinhaResolver, PageHead, Paginacao } from '@/components/admin/ui';
import { dataHora } from '@/components/admin/format';
import { read } from '@/lib/data/repository';
import { paginar } from '@/lib/domain/paginacao';
import { pendenciasDosLinks } from '@/lib/domain/textos';
import { contagensParaResolver } from '@/lib/services/admin-catalog';
import { verbasAguardando } from '@/lib/services/campaigns';
import { alertasDeAcesso } from '@/lib/services/limite-de-acesso';
import { LINKS, publicado } from '@/lib/services/textos';
import styles from '../admin.module.css';

export const metadata = { title: 'Avisos' };

export default async function Avisos({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  await exigirGestao();
  const { pagina } = await searchParams;
  const d = await read((s) => {
    const alertas = s.audit.filter((a) => a.area === 'integracoes');
    const para = contagensParaResolver(s);
    return {
      ...para,
      verbas: verbasAguardando(s),
      links: pendenciasDosLinks(publicado(s, LINKS)),
      pendentes: s.orders.filter((o) => o.payment.status === 'pendente').length,
      alertas: alertas.length,
      acesso: alertasDeAcesso(s, new Date()),
      ultimos: alertas.slice(-5).reverse().map((a) => ({ at: a.at, text: a.text })),
    };
  });
  const acesso = paginar(d.acesso, Number(pagina), 10);
  return (
    <>
      <PageHead titulo="Avisos" />
      <section aria-labelledby="avisos-pagamento">
        <h2 id="avisos-pagamento" className="h3">Pagamentos</h2>
        <ul className={styles.resolver} style={{ marginTop: 10 }}>
          <LinhaResolver numero={d.conciliacao} unidade="pedidos" texto="Pagamentos em conciliação" apoio="Chegaram depois da liberação do estoque ou com valor diferente." href="/admin/pedidos?pagamento=conciliacao" />
          <LinhaResolver numero={d.contestacoes} unidade="pedidos" texto="Cobranças em contestação" apoio="O comprador reclamou no banco ou no provedor. O pedido que não saiu fica retido até o resultado." href="/admin/pedidos?pagamento=contestacao" />
          <LinhaResolver numero={d.pendentes} unidade="pedidos" texto="Pedidos aguardando pagamento" apoio="Pix ainda não pago ou cartão em análise. Os vencidos passam a expirados." href="/admin/pedidos?pagamento=pendente" />
          <LinhaResolver numero={d.alertas} unidade="avisos" texto="Avisos de pagamento com erro" apoio="Mensagens do provedor que não puderam ser confirmadas ou ligadas a um pedido." />
        </ul>
        {d.ultimos.length > 0 ? (
          <ol className={styles.history} aria-label="Últimos avisos com erro">
            {d.ultimos.map((a) => <li key={`${a.at}-${a.text}`}><time dateTime={a.at}>{dataHora(a.at)}</time>{a.text}</li>)}
          </ol>
        ) : null}
      </section>
      <section aria-labelledby="avisos-acesso" className={styles.secao}>
        <h2 id="avisos-acesso">Acesso</h2>
        <ul className={styles.resolver}>
          <LinhaResolver numero={d.acesso.length} unidade="alertas" texto="Alertas de acesso ainda não vistos" apoio="Dos últimos sete dias: bloqueios por excesso de tentativas, senhas e códigos errados e mudanças no acesso da equipe." />
        </ul>
        <AlertasDeAcesso alertas={acesso.itens} total={acesso.total} ate={d.acesso[0]?.at} />
        <Paginacao base="/admin/avisos" pagina={acesso.pagina} paginas={acesso.paginas} query={{}} />
      </section>
      <section aria-labelledby="avisos-campanhas" className={styles.secao}>
        <h2 id="avisos-campanhas">Campanhas</h2>
        <ul className={styles.resolver}>
          <LinhaResolver numero={d.verbas} unidade="campanhas" texto="Verbas à espera da sua autorização" apoio="O estúdio pediu. Sem a sua decisão, a campanha não ativa." href="/admin/financeiro/verbas" />
        </ul>
      </section>
      <section aria-labelledby="avisos-comunicacao" className={styles.secao}>
        <h2 id="avisos-comunicacao">Comunicação</h2>
        <ul className={styles.resolver}>
          <LinhaResolver numero={d.mensagensSemResposta} unidade="mensagens" texto="Mensagens sem resposta" href="/admin/atendimento?status=aberta" />
          <LinhaResolver numero={0} unidade="envios" texto="E-mails que falharam" apoio="O envio de e-mail ainda não está ligado, por isso não há falhas registradas." />
        </ul>
      </section>
      {d.links.semEndereco.length > 0 || d.links.meiosSemConferencia ? (
        <section aria-labelledby="avisos-textos" className={styles.secao}>
          <h2 id="avisos-textos">Textos da loja</h2>
          <ul className={styles.resolver}>
            <PendenciasDosLinks {...d.links} />
          </ul>
        </section>
      ) : null}
    </>
  );
}
