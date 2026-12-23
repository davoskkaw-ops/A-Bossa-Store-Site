import Link from 'next/link';
import { BRAND } from '@/lib/config/brand';

const GROUPS = [
  {
    title: 'Loja',
    links: [
      { label: 'Roupas', href: '/roupas' },
      { label: 'Mulheres', href: '/mulheres' },
      { label: 'Homens', href: '/homens' },
      { label: 'Complementos', href: '/complementos' },
      { label: 'Looks', href: '/#looks' },
    ],
  },
  {
    title: 'Atendimento',
    links: [
      { label: 'Ajuda', href: '/ajuda' },
      { label: 'Acompanhar pedido', href: '/conta/pedidos' },
      { label: 'Calcular entrega', href: '/sacola' },
    ],
  },
  {
    title: 'Informações',
    links: [
      { label: 'Sobre a Bossa', href: '/sobre' },
      { label: 'Entrega', href: '/politicas/entregas' },
      { label: 'Trocas', href: '/politicas/trocas' },
      { label: 'Privacidade', href: '/politicas/privacidade' },
      { label: 'Termos', href: '/politicas/termos' },
    ],
  },
];

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__cols">
          {GROUPS.map((col) => (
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
              </ul>
            </details>
          ))}
        </div>
        <p className="site-footer__wordmark" aria-hidden="true">
          BOSSA
        </p>
        <p className="site-footer__legal">
          {BRAND.copyright}
          <br />
          Contatos, redes e identificação do negócio entram quando forem confirmados.
        </p>
      </div>
    </footer>
  );
}
