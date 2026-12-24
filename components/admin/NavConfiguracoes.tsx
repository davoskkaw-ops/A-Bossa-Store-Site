import Link from 'next/link';
import styles from '@/app/admin/admin.module.css';

const PAGINAS = [
  { href: '/admin/configuracoes', rotulo: 'Geral' },
  { href: '/admin/configuracoes/textos', rotulo: 'Textos da loja' },
  { href: '/admin/configuracoes/emails', rotulo: 'E-mails' },
  { href: '/admin/configuracoes/equipe', rotulo: 'Equipe e acesso' },
] as const;

/** Navegação entre as páginas de Configurações. `atual` é o endereço da página aberta. */
export function NavConfiguracoes({ atual }: { atual: (typeof PAGINAS)[number]['href'] }) {
  return (
    <nav aria-label="Páginas de Configurações" className={styles.navRow}>
      {PAGINAS.map((p) => (
        <Link key={p.href} href={p.href} style={{ minWidth: 44 }} aria-current={p.href === atual ? 'true' : undefined}>
          {p.rotulo}
        </Link>
      ))}
    </nav>
  );
}
