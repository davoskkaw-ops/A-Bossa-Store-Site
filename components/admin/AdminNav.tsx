'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { MenuIcon } from '@/components/site/Icons';
import { CloseButton } from '@/components/site/CloseButton';
import cls from './admin.module.css';
import { Icone, type NomeIcone } from './icones';

export interface ItemMenu { href: string; rotulo: string; icone: NomeIcone }

export function AdminNav({ itens, titulo }: { itens: ItemMenu[]; titulo: string }) {
  const atual = usePathname();
  return (
    <>
      <p className={cls.navTitulo}>{titulo}</p>
      <nav aria-label={titulo} className={cls.nav}>
        {itens.map((i) => {
          const ativo = i.href === '/admin' ? atual === '/admin' : atual === i.href || atual.startsWith(`${i.href}/`);
          return (
            <Link key={i.href} href={i.href} className={cls.navLink} aria-current={ativo ? 'page' : undefined}>
              <Icone nome={i.icone} />
              {i.rotulo}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

/** Navegação recolhida em telas menores: gaveta modal, com foco preso e Esc do próprio navegador. */
export function MenuCelular({ itens, titulo, marca, className }: { itens: ItemMenu[]; titulo: string; marca: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const atual = usePathname();
  useEffect(() => ref.current?.close(), [atual]);
  return (
    <div className={className}>
      <button type="button" className="icon-btn" aria-label="Abrir menu do painel" aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        <MenuIcon />
      </button>
      <dialog
        ref={ref}
        className={cls.gaveta}
        aria-label="Menu do painel"
        onClick={(e) => {
          // Fecha ao tocar fora e também ao escolher a página em que já se está.
          const alvo = e.target as HTMLElement;
          if (alvo === ref.current || alvo.closest('a')) ref.current?.close();
        }}
      >
        <div className={cls.gavetaFechar}><CloseButton onClick={() => ref.current?.close()} label="Fechar menu" /></div>
        {marca}
        <AdminNav itens={itens} titulo={titulo} />
      </dialog>
    </div>
  );
}
