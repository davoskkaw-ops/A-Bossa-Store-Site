'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import cls from './admin.module.css';

export function AdminNav({ itens }: { itens: { href: string; rotulo: string }[] }) {
  const atual = usePathname();
  return (
    <nav aria-label="Painel de gestão" className={cls.nav}>
      {itens.map((i) => {
        const ativo = i.href === '/admin' ? atual === '/admin' : atual === i.href || atual.startsWith(`${i.href}/`);
        return (
          <Link key={i.href} href={i.href} className={cls.navLink} aria-current={ativo ? 'page' : undefined}>
            {i.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
