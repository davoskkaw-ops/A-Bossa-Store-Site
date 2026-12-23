'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITENS = [
  { href: '/conteudo', label: 'Página inicial' },
  { href: '/conteudo/biblioteca', label: 'Biblioteca' },
  { href: '/conteudo/looks', label: 'Looks' },
  { href: '/conteudo/publicacao', label: 'Publicação' },
  { href: '/conteudo/redes', label: 'Redes sociais' },
  { href: '/conteudo/fila', label: 'Fila de vídeo' },
];

export function ConteudoNav() {
  const pathname = usePathname() ?? '';
  return (
    <nav aria-label="Admin de Conteúdo">
      <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {ITENS.map((item) => {
          const active = item.href === '/conteudo' ? pathname === '/conteudo' : pathname.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link href={item.href} className="btn btn--small" aria-current={active ? 'page' : undefined}>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
