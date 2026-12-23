import Link from 'next/link';
import { BRAND } from '@/lib/config/brand';

// Rodapé centralizado (guia, página 8). Os perfis reais das redes ainda não foram informados.
const COLUMNS = [
  {
    title: 'Ajuda',
    links: [
      { label: 'Perguntas frequentes', href: '/ajuda' },
      { label: 'Entregas e prazos', href: '/politicas/entregas' },
      { label: 'Trocas e devoluções', href: '/politicas/trocas' },
    ],
  },
  {
    title: 'Políticas',
    links: [
      { label: 'Privacidade', href: '/politicas/privacidade' },
      { label: 'Cookies', href: '/politicas/cookies' },
      { label: 'Termos de uso', href: '/politicas/termos' },
      { label: 'Reembolsos', href: '/politicas/reembolsos' },
    ],
  },
  {
    title: 'a Bossa',
    links: [{ label: 'Sobre a marca', href: '/sobre' }],
    plain: ['Instagram', 'TikTok'],
  },
  {
    title: 'Atendimento',
    links: [
      { label: 'Fale conosco', href: '/ajuda' },
      { label: 'Acompanhar pedido', href: '/conta/pedidos' },
    ],
    plain: ['WhatsApp'],
  },
];

// Bandeiras em cor sobre base clara (guia, página 8). Os nomes aparecem como texto, sem logotipos oficiais.
const PAYMENTS = [
  { nome: 'Visa', cor: '#1a1f71' },
  { nome: 'Mastercard', cor: '#eb001b' },
  { nome: 'Elo', cor: '#00a4e0' },
  { nome: 'American Express', cor: '#2e77bc' },
  { nome: 'Hipercard', cor: '#b3131b' },
  { nome: 'Pix', cor: '#32bcad' },
];

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__cols">
          {COLUMNS.map((col) => (
            // No celular, cada coluna é expansível. No computador, o resumo some e as listas ficam abertas.
            <details key={col.title} className="site-footer__group" open>
              <summary className="site-footer__summary" tabIndex={-1}>
                <h2 className="site-footer__title">{col.title}</h2>
              </summary>
              <ul className="site-footer__list">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href}>{l.label}</Link>
                  </li>
                ))}
                {col.plain?.map((t) => (
                  <li key={t} className="muted">
                    {t}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
        <div className="site-footer__pay" aria-label="Formas de pagamento">
          {PAYMENTS.map((p) => (
            <span key={p.nome} style={{ color: p.cor }}>
              {p.nome}
            </span>
          ))}
        </div>
        <p className="site-footer__wordmark" aria-hidden="true">
          Bossa
        </p>
        <p className="site-footer__legal">
          EST. 2026
          <br />
          {BRAND.copyright}
        </p>
      </div>
    </footer>
  );
}
