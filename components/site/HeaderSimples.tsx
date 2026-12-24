'use client';

// Cabeçalho simplificado das telas de foco (prompt, seções 12 e 13): só a assinatura centralizada.
// No checkout, "Voltar à sacola" à esquerda. Sem menu, busca ou sacola: nada compete com a etapa atual.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Assinatura } from './Wordmark';

export function HeaderSimples() {
  const caminho = usePathname() ?? '';
  const noCheckout = caminho.startsWith('/checkout');
  return (
    <header className="site-header site-header--simples">
      <div className="site-header__inner">
        <div className="site-header__left">
          {noCheckout ? (
            <Link href="/sacola" className="site-header__voltar">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M19 12H5M11 6l-6 6 6 6" />
              </svg>
              <span>Voltar à sacola</span>
            </Link>
          ) : null}
        </div>
        <Link href="/" className="site-brand" aria-label="Bossa, página inicial">
          <Assinatura className="site-brand__name" />
          <span className="site-brand__est" aria-hidden="true">
            EST. 2026
          </span>
        </Link>
        <div className="site-header__right" />
      </div>
    </header>
  );
}
