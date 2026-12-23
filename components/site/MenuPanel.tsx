'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CloseButton } from './CloseButton';
import { SearchPanel } from './SearchPanel';

const DESTINATIONS = [
  {
    key: 'roupas',
    label: 'Roupas',
    href: '/roupas',
    destaque: true,
    subs: [
      { label: 'Mulheres', href: '/mulheres' },
      { label: 'Homens', href: '/homens' },
      { label: 'Ver peças', href: '/roupas' },
    ],
  },
  {
    key: 'complementos',
    label: 'Complementos',
    href: '/complementos',
    destaque: false,
    subs: [
      { label: 'Relógios', href: '/complementos?categoria=relogio' },
      { label: 'Perfumes', href: '/complementos?categoria=perfume' },
      { label: 'Acessórios', href: '/complementos?categoria=acessorio' },
      { label: 'Ver tudo', href: '/complementos' },
    ],
  },
  {
    key: 'looks',
    label: 'Looks',
    href: '/#looks',
    destaque: false,
    subs: [{ label: 'Ver looks', href: '/#looks' }],
  },
  {
    key: 'sobre',
    label: 'Sobre a Bossa',
    href: '/sobre',
    destaque: false,
    subs: [{ label: 'Sobre a Bossa', href: '/sobre' }],
  },
];

export function MenuPanel({ onClose }: { onClose: () => void }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const first = useRef<HTMLButtonElement>(null);
  const scrollY = useRef(0);

  useEffect(() => {
    scrollY.current = window.scrollY;
    first.current?.focus();
    return () => {
      window.scrollTo(0, scrollY.current);
    };
  }, []);

  if (searchOpen) {
    return <SearchPanel onClose={() => setSearchOpen(false)} />;
  }

  return (
    <div className="menu-panel" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="menu-panel__inner">
        <div>
          <div className="menu-panel__top">
            <span className="eyebrow">Menu</span>
            <CloseButton onClick={onClose} label="Fechar menu" />
          </div>
          <button type="button" className="btn btn--ghost" onClick={() => setSearchOpen(true)}>
            Buscar
          </button>
          <ul className="menu-panel__list" style={{ marginTop: 24 }}>
            {DESTINATIONS.map((d, i) => {
              const open = expanded === d.key;
              return (
                <li key={d.key}>
                  <button
                    type="button"
                    ref={i === 0 ? first : undefined}
                    className={`menu-panel__dest ${d.destaque ? 'menu-panel__dest--lg' : 'menu-panel__dest--md'}`}
                    aria-expanded={open}
                    aria-controls={`sub-${d.key}`}
                    onClick={() => setExpanded(open ? null : d.key)}
                  >
                    {d.label}
                  </button>
                  {open ? (
                    <ul className="menu-panel__sub" id={`sub-${d.key}`}>
                      {d.subs.map((s) => (
                        <li key={s.label}>
                          <Link href={s.href} onClick={onClose}>
                            {s.label}
                          </Link>
                        </li>
                      ))}
                      <li>
                        <button type="button" className="btn btn--ghost" onClick={() => setExpanded(null)}>
                          Voltar
                        </button>
                      </li>
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <p className="menu-panel__legal" style={{ marginTop: 32 }}>
            <Link href="/conta" onClick={onClose}>
              Conta
            </Link>
            {' · '}
            <Link href="/ajuda" onClick={onClose}>
              Ajuda
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
