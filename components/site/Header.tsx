'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { BagIcon, MenuIcon, UserIcon } from './Icons';
import { MenuPanel } from './MenuPanel';

export interface HeaderUser {
  name: string;
  roles: string[];
}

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
  const pathname = usePathname() ?? '/';
  const onHome = pathname === '/';
  const [menuOpen, setMenuOpen] = useState(false);
  const { count, openDrawer, ready } = useCart();
  const menuBtn = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const wasOpen = useRef(false);
  const lastY = useRef(0);
  const [hidden, setHidden] = useState(false);
  const [compact, setCompact] = useState(!onHome);

  useInertBackground(menuOpen, 'menu-panel');

  useEffect(() => {
    if (!menuOpen) {
      if (wasOpen.current && opener.current) opener.current.focus();
      opener.current = null;
    }
    wasOpen.current = menuOpen;
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  useEffect(() => {
    lastY.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const goingDown = y > lastY.current + 6;
      const goingUp = y < lastY.current - 6;
      if (goingDown && y > 80) setHidden(true);
      if (goingUp || y < 24) setHidden(false);
      lastY.current = y;
      if (onHome) {
        const hero = document.querySelector('[data-hero-monument]');
        if (hero) {
          const rect = hero.getBoundingClientRect();
          setCompact(rect.bottom < 72);
        } else {
          setCompact(y > window.innerHeight * 0.6);
        }
      } else {
        setCompact(true);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [onHome]);

  function openMenu() {
    opener.current = menuBtn.current;
    setMenuOpen(true);
  }

  const accountHref = user ? '/conta' : '/entrar';

  return (
    <>
      <header
        className={`site-header${onHome ? ' site-header--overlay' : ''}${hidden ? ' site-header--hidden' : ''}${compact ? ' site-header--compact' : ''}`}
      >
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
          </div>

          <Link href="/" className="site-brand" aria-label="BOSSA, página inicial">
            <span className="site-brand__name">BOSSA</span>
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
    </>
  );
}
