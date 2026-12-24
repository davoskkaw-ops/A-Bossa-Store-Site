'use client';

// Navegação da conta. No computador, coluna em linho com a saudação; em telas menores, uma linha que abre a lista.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/actions/auth';
import styles from './conta.module.css';

const LINKS = [
  { href: '/conta', label: 'Visão geral' },
  { href: '/conta/pedidos', label: 'Meus pedidos' },
  { href: '/conta/favoritos', label: 'Favoritos' },
  { href: '/conta/enderecos', label: 'Endereços' },
  { href: '/conta/dados', label: 'Dados e segurança' },
  { href: '/conta/cupons', label: 'Cupons' },
  { href: '/conta/trocas', label: 'Trocas e devoluções' },
  { href: '/ajuda#contato', label: 'Atendimento' },
];

export function AccountNav({ nome }: { nome: string }) {
  const pathname = usePathname();
  const [aberta, setAberta] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  const ativo = (href: string) => (href === '/conta' ? pathname === '/conta' : pathname.startsWith(href));
  const atual = LINKS.find((l) => ativo(l.href))?.label ?? 'Menu da conta';

  // Ao trocar de tela, a lista do celular se recolhe.
  useEffect(() => setAberta(false), [pathname]);

  return (
    <nav
      aria-label="Menu da conta"
      className={styles.lateral}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && aberta) {
          setAberta(false);
          botao.current?.focus();
        }
      }}
    >
      <div className={styles.navDentro}>
        <div className={styles.barra}>
          <p className={styles.saudacao}>{nome ? `Olá, ${nome}` : 'Olá'}</p>
          <button
            ref={botao}
            type="button"
            className={styles.navAlternar}
            aria-expanded={aberta}
            aria-controls="menu-da-conta"
            onClick={() => setAberta((v) => !v)}
          >
            <span className="sr-only">Menu da conta: </span>
            {atual}
            <svg viewBox="0 0 24 24" className={styles.traco} aria-hidden="true">
              <path d="M5 9l7 7 7-7" />
            </svg>
          </button>
        </div>
        <ul id="menu-da-conta" className={styles.navLista} data-aberta={aberta}>
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={ativo(l.href) ? 'page' : undefined}
                className={styles.navLink}
                onClick={() => setAberta(false)}
              >
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <form action={logoutAction}>
              <button type="submit" className={styles.navLink}>
                Sair
              </button>
            </form>
          </li>
        </ul>
      </div>
    </nav>
  );
}
