import Link from 'next/link';
import { BRAND } from '@/lib/config/brand';
import { read } from '@/lib/data/repository';
import type { LinksDaLoja } from '@/lib/data/types';
import { destinoDoCanal, MEIOS_DE_PAGAMENTO, NOME_DO_CANAL, type Canal } from '@/lib/domain/textos';
import type { PolicySlug } from '@/lib/domain/textos-padrao';
import { LINKS, POLITICAS, publicado } from '@/lib/services/textos';
import { LinkDoCanal } from './LinkDoCanal';
import { AssinaturaGrande } from './Wordmark';

// Rodapé centralizado (prompt, seção 09; guia, página 8): quatro colunas, bandeiras e assinatura.
// Os canais, as bandeiras e os nomes das políticas vêm de Configurações, Textos da loja. Canal sem endereço leva ao "Fale conosco" do site.
const CONTATO = '/ajuda#contato';

type Item = { label: string; href: string } | { canal: Canal } | { politica: PolicySlug };

const COLUMNS: { title: string; links: Item[] }[] = [
  {
    title: 'Ajuda',
    links: [
      { label: 'Perguntas frequentes', href: '/ajuda' },
      { politica: 'entregas' },
      { politica: 'trocas' },
    ],
  },
  {
    title: 'Políticas',
    links: [
      { politica: 'privacidade' },
      { politica: 'cookies' },
      { politica: 'termos' },
      { politica: 'reembolsos' },
    ],
  },
  {
    title: BRAND.institutionalName,
    links: [
      { label: 'Sobre a marca', href: '/sobre' },
      { canal: 'instagram' },
      { canal: 'tiktok' },
    ],
  },
  {
    title: 'Atendimento',
    links: [
      { label: 'Fale conosco', href: CONTATO },
      { canal: 'whatsapp' },
      { canal: 'email' },
      { label: 'Acompanhar pedido', href: '/conta/pedidos' },
    ],
  },
];

/** `rascunho` só na prévia da gestão: mostra os links e as bandeiras ainda não publicados. */
export async function Footer({ rascunho }: { rascunho?: LinksDaLoja } = {}) {
  const { publicados, politicas } = await read((s) => ({ publicados: publicado(s, LINKS), politicas: publicado(s, POLITICAS).politicas }));
  const links = rascunho ?? publicados;
  return (
    <footer className="site-footer">
      <nav className="site-footer__cols" aria-label="Rodapé">
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h2 className="site-footer__title">{col.title}</h2>
            <ul className="site-footer__list">
              {col.links.map((l) => {
                if ('canal' in l) {
                  return (
                    <li key={l.canal}>
                      <LinkDoCanal href={destinoDoCanal(links, l.canal) ?? CONTATO}>{NOME_DO_CANAL[l.canal]}</LinkDoCanal>
                    </li>
                  );
                }
                const { href, label } = 'politica' in l ? { href: `/politicas/${l.politica}`, label: politicas[l.politica].title } : l;
                return (
                  <li key={href + label}>
                    <Link href={href}>{label}</Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <ul className="site-footer__pay" aria-label="Formas de pagamento">
        {/* Símbolos oficiais em cor sobre base clara. */}
        {MEIOS_DE_PAGAMENTO.filter((m) => links.meios.includes(m.id)).map((p) => (
          <li key={p.nome} className={p.id === 'pix' ? 'site-footer__pix' : undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/bandeiras/${p.id}.svg`} alt={p.nome} width={78} height={50} loading="lazy" decoding="async" />
            {p.id === 'pix' ? <span aria-hidden="true">pix</span> : null}
          </li>
        ))}
      </ul>
      <AssinaturaGrande className="site-footer__wordmark" />
      <p className="site-footer__est">{BRAND.established}</p>
      <p className="site-footer__legal">{BRAND.copyright}</p>
    </footer>
  );
}
