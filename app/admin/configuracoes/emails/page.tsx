import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { MODELOS_DE_EMAIL } from '@/components/admin/emails-exemplo';
import { dataHora } from '@/components/admin/format';
import { NavConfiguracoes } from '@/components/admin/NavConfiguracoes';
import { Aviso, Badge, PageHead, Vazio } from '@/components/admin/ui';
import { read } from '@/lib/data/repository';
import { SITUACAO_DO_EMAIL } from '@/lib/services/emails-pedido';
import styles from '../../admin.module.css';
import cls from './emails.module.css';

export const metadata = { title: 'E-mails da loja' };

const NA_TELA = 30;

// Modelos de todos os e-mails (com dados de exemplo) e as mensagens preparadas pelos pedidos. Nada é enviado daqui.
export default async function EmailsDaLoja({ searchParams }: { searchParams: Promise<{ modelo?: string; mensagem?: string; tela?: string }> }) {
  await exigirGestao();
  const sp = await searchParams;
  const { mensagens, aberta } = await read((s) => {
    const numero = new Map(s.orders.map((o) => [o.id, o.number]));
    const caixa = [...(s.orderEmails ?? [])].reverse().map((m) => ({ ...m, pedido: numero.get(m.orderId) }));
    return { mensagens: caixa.map(({ html: _html, text: _text, ...m }) => m), aberta: caixa.find((m) => m.id === sp.mensagem) };
  });
  const modelo = MODELOS_DE_EMAIL.find((m) => m.chave === sp.modelo) ?? MODELOS_DE_EMAIL[0];
  const previa = aberta ? { assunto: aberta.subject, html: aberta.html, texto: aberta.text } : modelo.gerar();
  const computador = sp.tela === 'computador';
  const daqui: Record<string, string> = aberta ? { mensagem: aberta.id } : { modelo: modelo.chave };
  const href = (q: Record<string, string>) => `/admin/configuracoes/emails?${new URLSearchParams(q)}#previa`;

  return (
    <>
      <PageHead titulo="E-mails da loja" texto="Modelos que o cliente recebe e mensagens preparadas pelos pedidos." />
      <NavConfiguracoes atual="/admin/configuracoes/emails" />
      <Aviso titulo="Nenhum e-mail é enviado">
        O serviço de e-mail ainda não está configurado. Cada mensagem fica guardada aqui, e o cliente acompanha tudo pela conta.
      </Aviso>

      <section aria-labelledby="modelos" className={styles.secao}>
        <h2 id="modelos">Modelos</h2>
        <nav aria-label="Modelos de e-mail" className={styles.navRow}>
          {MODELOS_DE_EMAIL.map((m) => (
            <Link key={m.chave} href={href({ modelo: m.chave })} aria-current={!aberta && m === modelo ? 'true' : undefined}>
              {m.rotulo}
            </Link>
          ))}
        </nav>
      </section>

      <section id="previa" aria-labelledby="previa-titulo" className={cls.previa}>
        <div>
          <h3 id="previa-titulo">{previa.assunto}</h3>
          <p className={styles.nota}>
            {aberta ? (
              <>
                Mensagem do <Link href={`/admin/pedidos/${aberta.orderId}`} className={styles.link}>pedido #{aberta.pedido}</Link> para {aberta.to}. {SITUACAO_DO_EMAIL[aberta.status]}.
              </>
            ) : (
              'Os números e as peças desta prévia são de exemplo.'
            )}
          </p>
        </div>
        <div className={cls.versoes}>
          <div>
            <nav aria-label="Tamanho da prévia" className={styles.navRow}>
              <Link href={href(daqui)} aria-current={computador ? undefined : 'true'}>No celular</Link>
              <Link href={href({ ...daqui, tela: 'computador' })} aria-current={computador ? 'true' : undefined}>No computador</Link>
            </nav>
            {/* Sem permissões: a prévia não executa nada e os links dela não saem do quadro. */}
            <iframe title={`Prévia do e-mail: ${previa.assunto}`} srcDoc={previa.html} sandbox="" className={cls.quadro} data-tela={computador ? 'computador' : 'celular'} />
          </div>
          <div>
            <h4 className={cls.rotulo}>Versão em texto simples</h4>
            <pre className={cls.texto} tabIndex={0} aria-label="Versão em texto simples">{previa.texto}</pre>
          </div>
        </div>
      </section>

      <section aria-labelledby="preparadas" className={styles.secao}>
        <h2 id="preparadas">Mensagens preparadas</h2>
        {mensagens.length === 0 ? (
          <Vazio>Nenhuma mensagem ainda. Elas aparecem quando um pedido é feito, pago, enviado, entregue ou devolvido.</Vazio>
        ) : (
          <>
            <table className={styles.tabela}>
              <caption className="sr-only">Mensagens preparadas pelos pedidos</caption>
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
            {mensagens.length > NA_TELA ? <p className={styles.nota}>As {NA_TELA} mais recentes de {mensagens.length}. As demais estão na página de cada pedido.</p> : null}
          </>
        )}
      </section>
    </>
  );
}
