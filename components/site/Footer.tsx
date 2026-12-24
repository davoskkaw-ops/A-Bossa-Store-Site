import Link from 'next/link';
import { BRAND } from '@/lib/config/brand';
import { AssinaturaGrande } from './Wordmark';

// Rodapé centralizado (prompt, seção 09; guia, página 8): quatro colunas, bandeiras e assinatura.
// Instagram, TikTok, WhatsApp e E-mail ainda não têm perfil ou número informado pela loja: enquanto isso,
// levam ao "Fale conosco" do site, sem inventar endereços. A troca pelos destinos reais está em docs/PENDENCIAS.md.
const CONTATO = '/ajuda#contato';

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
    title: BRAND.institutionalName,
    links: [
      { label: 'Sobre a marca', href: '/sobre' },
      { label: 'Instagram', href: CONTATO },
      { label: 'TikTok', href: CONTATO },
    ],
  },
  {
    title: 'Atendimento',
    links: [
      { label: 'Fale conosco', href: CONTATO },
      { label: 'WhatsApp', href: CONTATO },
      { label: 'E-mail', href: CONTATO },
      { label: 'Acompanhar pedido', href: '/conta/pedidos' },
    ],
  },
];

// Símbolos oficiais em cor sobre base clara. A lista definitiva depende dos meios habilitados no Mercado Pago.
const PAYMENTS = [
  { nome: 'Visa', arquivo: 'visa' },
  { nome: 'Mastercard', arquivo: 'mastercard' },
  { nome: 'Elo', arquivo: 'elo' },
  { nome: 'American Express', arquivo: 'amex' },
  { nome: 'Hipercard', arquivo: 'hipercard' },
  { nome: 'Pix', arquivo: 'pix' },
];

export function Footer() {
  return (
    <footer className="site-footer">
      <nav className="site-footer__cols" aria-label="Rodapé">
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h2 className="site-footer__title">{col.title}</h2>
            <ul className="site-footer__list">
              {col.links.map((l) => (
                <li key={l.label}>
                  <Link href={l.href}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <ul className="site-footer__pay" aria-label="Formas de pagamento">
        {PAYMENTS.map((p) => (
          <li key={p.nome} className={p.arquivo === 'pix' ? 'site-footer__pix' : undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/bandeiras/${p.arquivo}.svg`} alt={p.nome} width={78} height={50} loading="lazy" decoding="async" />
            {p.arquivo === 'pix' ? <span aria-hidden="true">pix</span> : null}
          </li>
        ))}
      </ul>
      <AssinaturaGrande className="site-footer__wordmark" />
      <p className="site-footer__est">{BRAND.established}</p>
      <p className="site-footer__legal">{BRAND.copyright}</p>
    </footer>
  );
}
