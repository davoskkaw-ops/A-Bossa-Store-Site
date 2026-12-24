import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { MODELOS_DE_EMAIL } from '@/components/admin/emails-exemplo';
import { dataHora } from '@/components/admin/format';
import { NavConfiguracoes } from '@/components/admin/NavConfiguracoes';
import { PreviaDoEmail } from '@/components/admin/PreviaDoEmail';
import { Aviso, Badge, PageHead, Vazio } from '@/components/admin/ui';
import { read } from '@/lib/data/repository';
import { textosDeEmail } from '@/lib/domain/textos-email';
import { SITUACAO_DO_EMAIL } from '@/lib/services/emails-pedido';
import styles from '../../admin.module.css';

export const metadata = { title: 'E-mails da loja' };

const NA_TELA = 30;

// Modelos de todos os e-mails (com dados de exemplo) e as mensagens preparadas. Nada é enviado daqui.
export default async function EmailsDaLoja({ searchParams }: { searchParams: Promise<{ modelo?: string; mensagem?: string; tela?: string }> }) {
  await exigirGestao();
  const sp = await searchParams;
  const { mensagens, aberta, textos, comRascunho } = await read((s) => {
    const numero = new Map(s.orders.map((o) => [o.id, o.number]));
    const peca = new Map(s.products.map((p) => [p.id, p.name]));
    const caixa = [
      ...(s.orderEmails ?? []).map((m) => ({ ...m, origem: { href: `/admin/pedidos/${m.orderId}`, rotulo: `pedido #${numero.get(m.orderId)}` } })),
      ...(s.restockEmails ?? []).map((m) => ({ ...m, id: m.requestId, origem: { href: `/admin/produtos/${m.productId}`, rotulo: `aviso de reposição de ${peca.get(m.productId) ?? 'uma peça'}` } })),
    ]
      .reverse()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      mensagens: caixa.map(({ html: _html, text: _text, ...m }) => m),
      aberta: caixa.find((m) => m.id === sp.mensagem),
      textos: textosDeEmail(s),
      comRascunho: MODELOS_DE_EMAIL.filter((m) => s.textos?.emails?.[m.chave]?.rascunho).map((m) => m.chave),
    };
  });
  const modelo = MODELOS_DE_EMAIL.find((m) => m.chave === sp.modelo) ?? MODELOS_DE_EMAIL[0];
  const previa = aberta ? { assunto: aberta.subject, html: aberta.html, texto: aberta.text } : modelo.gerar(textos[modelo.chave]);
  const computador = sp.tela === 'computador';
  const daqui: Record<string, string> = aberta ? { mensagem: aberta.id } : { modelo: modelo.chave };
  const href = (q: Record<string, string>) => `/admin/configuracoes/emails?${new URLSearchParams(q)}#previa`;

  return (
    <>
      <PageHead titulo="E-mails da loja" texto="Modelos que o cliente recebe e mensagens preparadas pelos pedidos e pelos avisos de reposição." />
      <NavConfiguracoes atual="/admin/configuracoes/emails" />
      <Aviso titulo="Nenhum e-mail é enviado">
        O serviço de e-mail ainda não está configurado. Cada mensagem fica guardada aqui, e o cliente acompanha tudo pela conta.
      </Aviso>

      <section aria-labelledby="modelos" className={styles.secao}>
        <h2 id="modelos">Modelos</h2>
        <nav aria-label="Modelos de e-mail" className={styles.navRow}>
          {MODELOS_DE_EMAIL.map((m) => (
            <Link key={m.chave} href={href({ modelo: m.chave })} style={{ minWidth: 44 }} aria-current={!aberta && m === modelo ? 'true' : undefined}>
              {m.rotulo}
              {comRascunho.includes(m.chave) ? ' (rascunho pendente)' : null}
            </Link>
          ))}
        </nav>
      </section>

      <PreviaDoEmail email={previa} computador={computador} href={(t) => href(t === 'computador' ? { ...daqui, tela: t } : daqui)}>
        <p className={styles.nota}>
          {aberta ? (
            <>
              Mensagem do <Link href={aberta.origem.href} className={styles.link}>{aberta.origem.rotulo}</Link> para {aberta.to}. {SITUACAO_DO_EMAIL[aberta.status]}.
            </>
          ) : (
            'Este é o texto em uso. Os números e as peças desta prévia são de exemplo.'
          )}
        </p>
        {aberta ? null : (
          <p style={{ margin: '14px 0 0' }}>
            <Link href={`/admin/configuracoes/emails/${modelo.chave}`} className="btn">Editar {modelo.rotulo}</Link>
          </p>
        )}
      </PreviaDoEmail>

      <section aria-labelledby="preparadas" className={styles.secao}>
        <h2 id="preparadas">Mensagens preparadas</h2>
        {mensagens.length === 0 ? (
          <Vazio>Nenhuma mensagem ainda. Elas aparecem quando um pedido é feito, pago, enviado, entregue ou devolvido, e quando volta uma peça que alguém pediu para ser avisado.</Vazio>
        ) : (
          <>
            <table className={styles.tabela}>
              <caption className="sr-only">Mensagens preparadas</caption>
              <thead><tr><th scope="col">Mensagem</th><th scope="col">Para</th><th scope="col">Preparada em</th><th scope="col">Situação</th></tr></thead>
              <tbody>
                {mensagens.slice(0, NA_TELA).map((m) => (
                  <tr key={m.id}>
                    <td><Link href={href({ mensagem: m.id })} className={styles.link} aria-current={m.id === aberta?.id ? 'true' : undefined}>{m.subject}</Link></td>
                    <td data-rotulo="Para">{m.to}</td>
                    <td data-rotulo="Preparada em">{dataHora(m.createdAt)}</td>
                    <td data-rotulo="Situação"><span><Badge tom="alerta">Não enviada</Badge></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {mensagens.length > NA_TELA ? <p className={styles.nota}>As {NA_TELA} mais recentes de {mensagens.length}. As de pedido também estão na página de cada pedido.</p> : null}
          </>
        )}
      </section>
    </>
  );
}
