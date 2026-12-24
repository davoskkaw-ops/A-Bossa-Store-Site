'use client';

// Navegação da conta. No computador, coluna em linho com a saudação; em telas menores, uma linha que abre a lista.
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/actions/auth';
import { useCart } from '@/components/cart/CartProvider';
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
  const { prepararSaida } = useCart();
  const [aberta, setAberta] = useState(false);
  const [saindo, sair] = useTransition();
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
            {/* A mudança da sacola que ainda não chegou à conta é gravada antes de a sessão acabar. */}
            <form
              action={logoutAction}
              onSubmit={(e) => {
                e.preventDefault();
                if (saindo) return;
                sair(async () => {
                  await prepararSaida();
                  await logoutAction();
                });
              }}
            >
              <button type="submit" className={styles.navLink} aria-busy={saindo || undefined}>
                Sair
              </button>
            </form>
          </li>
        </ul>
      </div>
    </nav>
  );
}
