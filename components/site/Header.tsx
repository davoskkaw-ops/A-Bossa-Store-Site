'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { BagIcon, MenuIcon, SearchIcon, UserIcon } from './Icons';
import { MenuPanel } from './MenuPanel';
import { SearchPanel } from './SearchPanel';

export interface HeaderUser {
  name: string;
  roles: string[];
}

export function Header({ user }: { user: HeaderUser | null }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { count, openDrawer, ready } = useCart();

  useEffect(() => {
    if (!menuOpen && !searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [menuOpen, searchOpen]);

  const accountHref = user ? '/conta' : '/entrar';

  return (
    <>
      <header className="site-header">
        <div className="site-header__inner">
          <div className="site-header__left">
            <button
              type="button"
              className="icon-btn"
              aria-label="Abrir menu"
              aria-expanded={menuOpen}
              aria-controls="menu-panel"
              onClick={() => setMenuOpen(true)}
            >
              <MenuIcon />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Buscar"
              aria-expanded={searchOpen}
              aria-controls="search-panel"
              onClick={() => setSearchOpen(true)}
            >
              <SearchIcon />
            </button>
          </div>

          <Link href="/" className="site-brand" aria-label="Bossa, página inicial">
            <span className="site-brand__name">Bossa</span>
            <span className="site-brand__est">EST. 2026</span>
          </Link>

          <div className="site-header__right">
            <Link href={accountHref} className="icon-btn" aria-label={user ? `Minha conta, ${user.name}` : 'Entrar'}>
              <UserIcon />
            </Link>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Sacola, ${ready ? count : 0} ${count === 1 ? 'item' : 'itens'}`}
              onClick={openDrawer}
            >
              <BagIcon />
              {ready && count > 0 ? <span className="icon-btn__count">{count}</span> : null}
            </button>
          </div>
        </div>
      </header>

      {menuOpen ? (
        <div id="menu-panel">
          <MenuPanel onClose={() => setMenuOpen(false)} />
        </div>
      ) : null}
      {searchOpen ? (
        <div id="search-panel">
          <SearchPanel onClose={() => setSearchOpen(false)} />
        </div>
      ) : null}
    </>
  );
}
