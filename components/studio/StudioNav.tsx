'use client';

// Barra lateral própria do estúdio. Na tela pequena vira faixa horizontal rolável.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './studio.module.css';

export const STUDIO_NAV = [
  { href: '/estudio', label: 'Visão geral' },
  { href: '/estudio/criar', label: 'Criar conteúdo' },
  { href: '/estudio/biblioteca', label: 'Biblioteca' },
  { href: '/estudio/calendario', label: 'Calendário' },
  { href: '/estudio/aprovacoes', label: 'Aprovações' },
  { href: '/estudio/campanhas', label: 'Campanhas' },
  { href: '/estudio/modelos', label: 'Modelos' },
  { href: '/estudio/configuracoes', label: 'Configurações' },
] as const;

export function StudioNav() {
  const pathname = usePathname() ?? '';
  return (
    <nav aria-label="Seções do estúdio" className={styles.nav}>
      <ul className={styles.navList}>
        {STUDIO_NAV.map((item) => {
          const active = item.href === '/estudio' ? pathname === '/estudio' : pathname.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link href={item.href} className={`${styles.navLink} ${active ? styles.navLinkActive : ''}`} aria-current={active ? 'page' : undefined}>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
