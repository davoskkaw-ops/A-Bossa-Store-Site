'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/actions/auth';
import styles from './store.module.css';

const LINKS = [
  { href: '/conta', label: 'Visão geral' },
  { href: '/conta/pedidos', label: 'Meus pedidos' },
  { href: '/conta/favoritos', label: 'Favoritos' },
  { href: '/conta/enderecos', label: 'Endereços' },
  { href: '/conta/cupons', label: 'Cupons' },
  { href: '/conta/trocas', label: 'Trocas e devoluções' },
  { href: '/conta/dados', label: 'Dados e segurança' },
  { href: '/ajuda', label: 'Atendimento' },
];

export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Menu da conta" className={styles.accountNav}>
      <ul>
        {LINKS.map((l) => {
          const active = l.href === '/conta' ? pathname === '/conta' : pathname.startsWith(l.href);
          return (
            <li key={l.href}>
              <Link href={l.href} aria-current={active ? 'page' : undefined} className={styles.navLink}>
                {l.label}
              </Link>
            </li>
          );
        })}
        <li>
          <form action={logoutAction}>
            <button type="submit" className={styles.navLink}>
              Sair
            </button>
          </form>
        </li>
      </ul>
    </nav>
  );
}
