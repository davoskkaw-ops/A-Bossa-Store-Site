'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CloseButton } from './CloseButton';
import { ProductArt } from '@/components/ui/ProductArt';

// Opção B do guia (página 5): quatro destinos à esquerda, uma foto editorial à direita.
// Hierarquia: Novidades pequeno no topo, Feminino e Masculino grandes, Complementos médio.
// A foto acompanha o destino em foco. Subcategorias abrem no mesmo espaço.
const DESTINATIONS = [
  {
    key: 'novidades',
    label: 'Novidades',
    href: '/novidades',
    subs: [{ label: 'Ver novidades', href: '/novidades' }],
    art: 'blazer' as const,
    size: 'sm' as const,
  },
  {
    key: 'feminino',
    label: 'Feminino',
    href: '/feminino',
    subs: [
      { label: 'Roupas', href: '/feminino' },
      { label: 'Vestidos', href: '/feminino?categoria=vestido' },
      { label: 'Calças', href: '/feminino?categoria=calca' },
      { label: 'Ver tudo', href: '/feminino' },
    ],
    art: 'vestido' as const,
    size: 'lg' as const,
  },
  {
    key: 'masculino',
    label: 'Masculino',
    href: '/masculino',
    subs: [
      { label: 'Camisas', href: '/masculino?categoria=camisa' },
      { label: 'Camisetas', href: '/masculino?categoria=camiseta' },
      { label: 'Calças', href: '/masculino?categoria=calca' },
      { label: 'Ver tudo', href: '/masculino' },
    ],
    art: 'camisa' as const,
    size: 'lg' as const,
  },
  {
    key: 'complementos',
    label: 'Complementos',
    href: '/complementos',
    subs: [
      { label: 'Relógios', href: '/complementos?categoria=relogio' },
      { label: 'Perfumes', href: '/complementos?categoria=perfume' },
      { label: 'Acessórios', href: '/complementos?categoria=bolsa&categoria=cinto' },
      { label: 'Ver tudo', href: '/complementos' },
    ],
    art: 'relogio' as const,
    size: 'md' as const,
  },
];

export function MenuPanel({ onClose }: { onClose: () => void }) {
  const [focus, setFocus] = useState<(typeof DESTINATIONS)[number]['key']>('feminino');
  const [expanded, setExpanded] = useState<string | null>(null);
  const current = DESTINATIONS.find((d) => d.key === focus) ?? DESTINATIONS[0];
  const destRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Ao abrir, o foco entra no primeiro destino do painel.
  useEffect(() => {
    destRefs.current.feminino?.focus();
  }, []);

  return (
    <div className="menu-panel" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="menu-panel__inner">
        <div>
          <div className="menu-panel__top">
            <span className="eyebrow">Menu</span>
            <CloseButton onClick={onClose} label="Fechar menu" />
          </div>
          <ul className="menu-panel__list" style={{ marginTop: 24 }}>
            {DESTINATIONS.map((d) => {
              const open = expanded === d.key;
              return (
                <li key={d.key}>
                  <button
                    type="button"
                    ref={(el) => {
                      destRefs.current[d.key] = el;
                    }}
                    className={`menu-panel__dest menu-panel__dest--${d.size}`}
                    aria-expanded={open}
                    aria-controls={`sub-${d.key}`}
                    onFocus={() => setFocus(d.key)}
                    onMouseEnter={() => setFocus(d.key)}
                    onClick={() => {
                      setFocus(d.key);
                      setExpanded(open ? null : d.key);
                    }}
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
                        <button
                          type="button"
                          className="btn btn--ghost"
                          onClick={() => {
                            setExpanded(null);
                            // Volta ao destino de origem, com a opção anterior ainda selecionada.
                            destRefs.current[d.key]?.focus();
                          }}
                        >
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
            <Link href="/sobre">Sobre a marca</Link> · <Link href="/ajuda">Fale conosco</Link>
          </p>
        </div>
        <div className="menu-panel__media" aria-hidden="true">
          <ProductArt art={current.art} tone="linho" className="" />
        </div>
      </div>
    </div>
  );
}
