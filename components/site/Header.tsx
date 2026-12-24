'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { BagIcon, MenuIcon, SearchIcon, UserIcon } from './Icons';
import { MenuPanel } from './MenuPanel';
import { SearchPanel } from './SearchPanel';
import { Assinatura } from './Wordmark';

export interface HeaderUser {
  name: string;
  roles: string[];
}

/** Torna o restante da página inerte enquanto um painel está aberto: o foco não sai para fora dele. */
function useInertBackground(open: boolean, panelId: string) {
  useEffect(() => {
    if (!open) return;
    const panel = document.getElementById(panelId);
    if (!panel) return;
    const siblings: Element[] = [];
    let node: Element | null = panel;
    while (node && node !== document.body) {
      const parent: Element | null = node.parentElement;
      if (!parent) break;
      for (const el of Array.from(parent.children)) {
        if (el !== node && !el.hasAttribute('inert')) siblings.push(el);
      }
      node = parent;
    }
    siblings.forEach((el) => el.setAttribute('inert', ''));
    return () => siblings.forEach((el) => el.removeAttribute('inert'));
  }, [open, panelId]);
}

export function Header({ user }: { user: HeaderUser | null }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { count, openDrawer, ready } = useCart();
  const menuBtn = useRef<HTMLButtonElement>(null);
  const searchBtn = useRef<HTMLButtonElement>(null);
  // Ícone que abriu o painel atual: recebe o foco ao fechar.
  const opener = useRef<HTMLButtonElement | null>(null);
  const wasOpen = useRef(false);

  useInertBackground(menuOpen, 'menu-panel');
  useInertBackground(searchOpen, 'search-panel');

  useEffect(() => {
    const anyOpen = menuOpen || searchOpen;
    if (!anyOpen) {
      if (wasOpen.current && opener.current) opener.current.focus();
      opener.current = null;
    }
    wasOpen.current = anyOpen;
  }, [menuOpen, searchOpen]);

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

  function openMenu() {
    opener.current = menuBtn.current;
    setSearchOpen(false);
    setMenuOpen(true);
  }

  // A página de endereço não encontrado fica fora desta casca e não tem o painel: lá o ícone do menu é um link
  // para "/#menu", e a loja abre o menu ao chegar.
  useEffect(() => {
    if (window.location.hash !== '#menu') return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    opener.current = menuBtn.current;
    setMenuOpen(true);
  }, []);

  function openSearch() {
    opener.current = searchBtn.current;
    setMenuOpen(false);
    setSearchOpen(true);
  }

  const accountHref = user ? '/conta' : '/entrar';

  return (
    <>
      <header className="site-header">
        <div className="site-header__inner">
          <div className="site-header__left">
            <button
              ref={menuBtn}
              type="button"
              className="icon-btn"
              aria-label="Abrir menu"
              aria-expanded={menuOpen}
              aria-controls="menu-panel"
              onClick={openMenu}
            >
              <MenuIcon />
            </button>
            <button
              ref={searchBtn}
              type="button"
              className="icon-btn"
              aria-label="Buscar"
              aria-expanded={searchOpen}
              aria-controls="search-panel"
              onClick={openSearch}
            >
              <SearchIcon />
            </button>
          </div>

          <Link href="/" className="site-brand" aria-label="Bossa, página inicial">
            <Assinatura className="site-brand__name" />
            <span className="site-brand__est" aria-hidden="true">
              EST. 2026
            </span>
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
