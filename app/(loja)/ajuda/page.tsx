import type { Metadata } from 'next';
import Link from 'next/link';
import { perguntasDaAjuda } from '@/lib/domain/textos';
import { LINKS_PADRAO, PERGUNTAS_PADRAO } from '@/lib/domain/textos-padrao';
import { LinkDoAnexo } from '@/components/ui/LinkDoAnexo';
import { SupportForm } from '@/components/store/SupportForm';
import { loadOwnMessages, loadOwnOrders } from '@/components/store/data';
import { formatDateTime } from '@/components/store/OrderDetails';
import { getSessionUser } from '@/lib/auth/session';
import { TEMAS_ATENDIMENTO } from '@/lib/domain/atendimento';
import styles from '@/components/store/institucional.module.css';

export const metadata: Metadata = {
  title: 'Ajuda',
  description: 'Perguntas frequentes e atendimento da Bossa.',
  alternates: { canonical: '/ajuda' },
};

export default async function AjudaPage() {
  const user = await getSessionUser();
  const pedidos = user ? (await loadOwnOrders(user.id)).map((o) => ({ id: o.id, number: o.number })) : [];
  const mensagens = user ? await loadOwnMessages(user.id) : [];
  return (
    <div className={styles.pagina}>
      <h1 className="h1">Ajuda</h1>

      <section className={styles.bloco} aria-labelledby="perguntas">
        <h2 id="perguntas" className="h3">
          Perguntas frequentes
        </h2>
        <div className={styles.perguntas}>
          {perguntasDaAjuda(PERGUNTAS_PADRAO, LINKS_PADRAO.meios, 1).map((item) => (
            <details key={item.question}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
          <ul className={styles.regras}>
            <li>
              <Link href="/politicas/entregas" className={styles.link}>
                Entregas e prazos
              </Link>
            </li>
            <li>
              <Link href="/politicas/trocas" className={styles.link}>
                Trocas e devoluções
              </Link>
            </li>
            <li>
              <Link href="/politicas/reembolsos" className={styles.link}>
                Reembolsos
              </Link>
            </li>
          </ul>
        </div>
      </section>

      {/* O rodapé leva a este ponto ("Fale conosco"). */}
      <section id="contato" className={styles.bloco} aria-labelledby="contato-titulo">
        <h2 id="contato-titulo" className="h3">
          Fale conosco
        </h2>
        <div className={styles.contato}>
          <ul className={styles.canais}>
            <li>
              E-mail:{' '}
              <a href={`mailto:${LINKS_PADRAO.email}`} className={styles.link}>
                {LINKS_PADRAO.email}
              </a>
            </li>
            <li>
              <Link href="/conta/pedidos" className={styles.link}>
                Acompanhar pedido
              </Link>
            </li>
          </ul>
          {user ? (
            <SupportForm orders={pedidos} />
          ) : (
            <>
              <p>Para enviar uma mensagem por aqui, entre na sua conta. Cada mensagem recebe um protocolo e a resposta fica guardada nesta página.</p>
              <div>
                <Link href="/entrar?next=%2Fajuda%23contato" className="btn btn--primary">
                  Entrar e enviar mensagem
                </Link>
              </div>
            </>
          )}
        </div>
      </section>

      {mensagens.length > 0 ? (
        <section className={styles.bloco} aria-labelledby="suas-mensagens">
          <h2 id="suas-mensagens" className="h3">
            Suas mensagens
          </h2>
          <ul className={styles.mensagens}>
            {mensagens.map((m) => (
              <li key={m.id}>
                <p className={styles.mensagemTopo}>
                  <strong>{m.protocolo ? `Protocolo ${m.protocolo}` : 'Atendimento'}</strong>
                  <span>
                    {TEMAS_ATENDIMENTO[m.tema]} · {formatDateTime(m.createdAt)}
                  </span>
                  <span className={`badge ${m.status === 'respondida' ? 'badge--ok' : 'badge--alerta'}`}>
                    {m.status === 'respondida' ? 'Respondida' : 'Aguardando resposta'}
                  </span>
                </p>
                <p className={styles.mensagemTexto}>{m.body}</p>
                {m.attachment ? (
                  <p className={styles.mensagemTexto}>
                    Anexo: <LinkDoAnexo anexo={m.attachment} className={styles.link} />
                  </p>
                ) : null}
                {m.reply ? (
                  <p className={styles.mensagemResposta}>
                    <strong>Resposta da Bossa, {formatDateTime(m.reply.at)}</strong>
                    {m.reply.text}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
