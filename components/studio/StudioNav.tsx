'use client';

// Navegação do estúdio. No computador fica aberta na lateral; no celular recolhe num botão de menu.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Assinatura } from '@/components/site/Wordmark';
import { Icone, type NomeIcone } from './Icones';
import styles from './studio.module.css';

export const STUDIO_NAV: { href: string; label: string; icone: NomeIcone; tambem?: string }[] = [
  { href: '/estudio', label: 'Visão geral', icone: 'casa' },
  { href: '/estudio/criar', label: 'Criação automática', icone: 'criar', tambem: '/estudio/pecas' },
  { href: '/estudio/campanhas', label: 'Campanhas', icone: 'campanha' },
  { href: '/estudio/biblioteca', label: 'Biblioteca', icone: 'biblioteca' },
  { href: '/estudio/calendario', label: 'Calendário', icone: 'calendario' },
  { href: '/estudio/aprovacoes', label: 'Aprovações', icone: 'aprovar' },
  { href: '/estudio/relatorios', label: 'Relatórios', icone: 'relatorio' },
  { href: '/estudio/modelos', label: 'Modelos', icone: 'modelos' },
  { href: '/estudio/configuracoes', label: 'Configurações', icone: 'ajustes' },
];

export function StudioNav() {
  const pathname = usePathname() ?? '';
  const [aberto, setAberto] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);

  useEffect(() => setAberto(false), [pathname]);

  function aoTeclar(e: KeyboardEvent) {
    if (e.key === 'Escape' && aberto) {
      setAberto(false);
      botao.current?.focus();
    }
  }

  return (
    <div className={styles.lateral} onKeyDown={aoTeclar}>
      <button
        ref={botao}
        type="button"
        className={styles.menuBotao}
        aria-expanded={aberto}
        aria-controls="estudio-navegacao"
        aria-label={aberto ? 'Fechar menu do estúdio' : 'Abrir menu do estúdio'}
        onClick={() => setAberto((x) => !x)}
      >
        <Icone nome={aberto ? 'fechar' : 'menu'} />
      </button>
      <Link href="/estudio" className={styles.marca} aria-label="Bossa, estúdio de conteúdo">
        <Assinatura />
        <span aria-hidden="true">EST. 2026</span>
      </Link>
      <nav id="estudio-navegacao" aria-label="Seções do estúdio" className={styles.nav} data-aberto={aberto || undefined}>
        <ul>
          {STUDIO_NAV.map((item) => {
            const active =
              item.href === '/estudio'
                ? pathname === '/estudio'
                : pathname.startsWith(item.href) || (item.tambem !== undefined && pathname.startsWith(item.tambem));
            return (
              <li key={item.href}>
                <Link href={item.href} aria-current={active ? 'page' : undefined} onClick={() => setAberto(false)}>
                  <Icone nome={item.icone} />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

/** Nome da pessoa e menu da sessão, no alto à direita. Recebe a saída pronta do servidor. */
export function MenuDaPessoa({ nome, children }: { nome: string; children: ReactNode }) {
  const pathname = usePathname();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);
  useEffect(() => {
    function fora(e: PointerEvent) {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    }
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, []);
  return (
    <details
      ref={ref}
      className={styles.pessoa}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && ref.current?.open) {
          ref.current.open = false;
          ref.current.querySelector('summary')?.focus();
        }
      }}
    >
      <summary aria-label={`Conta de ${nome}`}>
        <Icone nome="pessoa" />
        <span>{nome.split(' ')[0]}</span>
        <Icone nome="baixo" />
      </summary>
      <div>
        <p>{nome}</p>
        {children}
      </div>
    </details>
  );
}
