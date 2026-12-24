import Link from 'next/link';
import { LinkDoCanal } from '@/components/site/LinkDoCanal';
import { LinkDoAnexo } from '@/components/ui/LinkDoAnexo';
import { getSessionUser } from '@/lib/auth/session';
import type { LinksDaLoja, PerguntaFrequente } from '@/lib/data/types';
import { TEMAS_ATENDIMENTO } from '@/lib/domain/atendimento';
import { destinoDoCanal, NOME_DO_CANAL, whatsappPorExtenso, type Canal } from '@/lib/domain/textos';
import { loadOwnMessages, loadOwnOrders } from './data';
import styles from './institucional.module.css';
import { formatDateTime } from './OrderDetails';
import { SupportForm } from './SupportForm';

const CANAIS: Canal[] = ['email', 'whatsapp', 'instagram', 'tiktok'];

/** O endereço como a pessoa reconhece: e-mail, número ou perfil. */
function enderecoVisivel(links: LinksDaLoja, canal: Canal): string {
  if (canal === 'email') return links.email;
  return canal === 'whatsapp' ? whatsappPorExtenso(links.whatsapp) : `@${links[canal].split('/').pop()!.replace(/^@/, '')}`;
}

/** Página de Ajuda. Recebe os textos prontos: na loja, os publicados; na prévia da gestão, os do rascunho. */
export async function PaginaAjuda({ links, perguntas }: { links: LinksDaLoja; perguntas: PerguntaFrequente[] }) {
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
          {perguntas.map((item) => (
            <details key={item.id}>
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
            {CANAIS.map((canal) => {
              const destino = destinoDoCanal(links, canal);
              return destino ? (
                <li key={canal}>
                  {NOME_DO_CANAL[canal]}:{' '}
                  <LinkDoCanal href={destino} className={styles.link}>
                    {enderecoVisivel(links, canal)}
                  </LinkDoCanal>
                </li>
              ) : null;
            })}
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
