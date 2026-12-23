import type { Metadata } from 'next';
import Link from 'next/link';
import { CHANNELS, FAQ } from '@/components/store/institutional';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = {
  title: 'Ajuda',
  description: 'Perguntas frequentes e canais de atendimento da Bossa.',
  alternates: { canonical: '/ajuda' },
};

export default function AjudaPage() {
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
