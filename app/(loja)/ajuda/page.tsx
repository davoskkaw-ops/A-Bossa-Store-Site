import type { Metadata } from 'next';
import Link from 'next/link';
import { CHANNELS, FAQ } from '@/components/store/institutional';
import { SupportForm } from '@/components/store/SupportForm';
import { loadOwnOrders } from '@/components/store/data';
import { getSessionUser } from '@/lib/auth/session';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = {
  title: 'Ajuda',
  description: 'Perguntas frequentes e canais de atendimento da Bossa.',
  alternates: { canonical: '/ajuda' },
};

export default async function AjudaPage() {
  const user = await getSessionUser();
  const pedidos = user ? (await loadOwnOrders(user.id)).map((o) => ({ id: o.id, number: o.number })) : [];
  return (
    <section className="section container" aria-labelledby="ajuda-titulo">
      <p className="eyebrow">Atendimento</p>
      <h1 id="ajuda-titulo" className="h1">
        Ajuda
      </h1>

      <div className={styles.helpGrid}>
        <div>
          <h2 className="h3">Perguntas frequentes</h2>
          <div className={styles.faq}>
            {FAQ.map((item) => (
              <details key={item.question}>
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
          {user ? (
            <div style={{ marginTop: 24 }}>
              <SupportForm orders={pedidos} />
            </div>
          ) : (
            <p className="notice" role="status" style={{ marginTop: 24 }}>
              Para enviar uma mensagem, <Link href="/entrar?next=%2Fajuda">entre na sua conta</Link>. As mensagens ficam no
              seu histórico de atendimento.
            </p>
          )}
          <p className="hint">
            Regras de troca, entrega e reembolso: <Link href="/politicas/trocas">trocas</Link>,{' '}
            <Link href="/politicas/entregas">entregas</Link> e <Link href="/politicas/reembolsos">reembolsos</Link>.
          </p>
        </div>

        <aside className="panel" aria-labelledby="canais">
          <h2 id="canais" className="h3">
            Canais
          </h2>
          <ul className={styles.plainList}>
            <li>
              E-mail: <a href={`mailto:${CHANNELS.email}`}>{CHANNELS.email}</a> <span className="hint">(a confirmar)</span>
            </li>
            <li>
              WhatsApp: <span>{CHANNELS.whatsapp}</span>
            </li>
            <li>
              Horário: <span>{CHANNELS.hours}</span>
            </li>
          </ul>
          <p className="hint">
            Os canais ainda estão em confirmação. Dados de contato reais serão publicados pela equipe.
          </p>
          <Link href="/conta/pedidos" className="btn btn--small">
            Acompanhar um pedido
          </Link>
        </aside>
      </div>
    </section>
  );
}
