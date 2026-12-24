'use client';

// Barra dos painéis em tela cheia (menu e busca). Usa as mesmas classes do cabeçalho, então a assinatura, a conta
// e a sacola ficam exatamente onde estavam; o ícone de três traços dá lugar a "Fechar".
// No menu, a busca aparece com a palavra "Buscar" à direita em telas largas, como na opção B do guia (página 5);
// em telas estreitas fica só a lupa, no lugar em que ela já estava.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { BagIcon, CloseIcon, SearchIcon, UserIcon } from './Icons';
import { Assinatura } from './Wordmark';
import s from './menu.module.css';

interface BarraPainelProps {
  onClose: () => void;
  /** Nome acessível do comando de fechar (ex.: "Fechar menu"). A palavra visível é sempre "Fechar". */
  rotuloFechar: string;
  /** Mostra o atalho da busca (no menu). */
  comBusca?: boolean;
  /** Leva o foco ao comando de fechar quando o painel abre. */
  focoInicial?: boolean;
}

export function BarraPainel({ onClose, rotuloFechar, comBusca = false, focoInicial = false }: BarraPainelProps) {
  const router = useRouter();
  const { count, ready, openDrawer } = useCart();
  const fechar = useRef<HTMLButtonElement>(null);
  // A conta leva a /conta, que pede a entrada quando não há sessão. Se o cabeçalho estiver na página, repete o
  // endereço e o nome acessível dele ("Entrar" ou "Minha conta, Nome").
  const [conta, setConta] = useState({ href: '/conta', rotulo: 'Minha conta' });

  useEffect(() => {
    if (focoInicial) fechar.current?.focus();
    const link = document.querySelector<HTMLAnchorElement>('header.site-header .site-header__right a.icon-btn');
    const href = link?.getAttribute('href');
    const rotulo = link?.getAttribute('aria-label');
    if (href && rotulo) setConta({ href, rotulo });
  }, [focoInicial]);

  function abrirBusca() {
    // O cabeçalho é quem troca um painel pelo outro e devolve o foco à lupa ao fechar.
    const lupa = document.querySelector<HTMLButtonElement>('header.site-header button[aria-controls="search-panel"]');
    if (lupa) {
      lupa.click();
      return;
    }
    onClose();
    router.push('/busca');
  }

  function abrirSacola() {
    onClose();
    openDrawer();
  }

  const itens = ready ? count : 0;

  return (
    <div className={s.barra}>
      <div className="site-header__inner">
        <div className="site-header__left">
          <button ref={fechar} type="button" className={s.rotulado} aria-label={rotuloFechar} onClick={onClose}>
            <CloseIcon />
            <span className={s.rotulo}>Fechar</span>
          </button>
          {comBusca ? (
            <button type="button" className={`icon-btn ${s.buscaEstreita}`} aria-label="Buscar" onClick={abrirBusca}>
              <SearchIcon />
            </button>
          ) : null}
        </div>

        <Link href="/" className={`site-brand ${s.marca}`} aria-label="Bossa, página inicial" onClick={onClose}>
          <Assinatura className="site-brand__name" />
          <span className="site-brand__est" aria-hidden="true">
            EST. 2026
          </span>
        </Link>

        <div className="site-header__right">
          {comBusca ? (
            <button type="button" className={`${s.rotulado} ${s.buscaLarga}`} onClick={abrirBusca}>
              <SearchIcon />
              <span className={s.rotulo}>Buscar</span>
            </button>
          ) : null}
          <Link href={conta.href} className="icon-btn" aria-label={conta.rotulo} onClick={onClose}>
            <UserIcon />
          </Link>
          <button
            type="button"
            className="icon-btn"
            aria-label={`Sacola, ${itens} ${itens === 1 ? 'item' : 'itens'}`}
            onClick={abrirSacola}
          >
            <BagIcon />
            {itens > 0 ? <span className="icon-btn__count">{itens}</span> : null}
          </button>
        </div>
      </div>
    </div>
  );
}
