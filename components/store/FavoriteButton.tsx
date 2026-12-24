'use client';

// Favoritar a peça: ação secundária, em texto sublinhado com o coração em traço. O estado vai no texto
// ("Salvar nos favoritos" / "Nos favoritos") e no preenchimento do ícone, nunca só na cor.
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { toggleFavoriteAction } from '@/app/actions/conta';
import styles from './catalogo.module.css';

interface FavoriteButtonProps {
  productId: string;
  initial: boolean;
  isLoggedIn: boolean;
  nextPath: string;
}

function IconeCoracao() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 19.6C7.6 16.5 4.4 13.4 4.4 9.9a3.9 3.9 0 0 1 7.6-1.3 3.9 3.9 0 0 1 7.6 1.3c0 3.5-3.2 6.6-7.6 9.7z" />
    </svg>
  );
}

export function FavoriteButton({ productId, initial, isLoggedIn, nextPath }: FavoriteButtonProps) {
  const [favorited, setFavorited] = useState(initial);
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();

  if (!isLoggedIn) {
    return (
      <div className={styles.favorito}>
        <Link href={`/entrar?next=${encodeURIComponent(nextPath)}`} className={styles.favoritoBotao}>
          <IconeCoracao />
          <span>Entre para salvar nos favoritos</span>
        </Link>
      </div>
    );
  }

  function toggle() {
    // Enquanto a resposta não chega, o botão continua com o foco, mas não repete o pedido.
    if (pending) return;
    startTransition(async () => {
      const r = await toggleFavoriteAction(productId);
      if (r.ok) {
        setFavorited(r.favorited);
        setMessage(r.favorited ? 'Salvo nos favoritos.' : 'Removido dos favoritos.');
      } else {
        setMessage(r.error);
      }
    });
  }

  return (
    <div className={styles.favorito}>
      <button
        type="button"
        className={styles.favoritoBotao}
        aria-pressed={favorited}
        aria-disabled={pending || undefined}
        onClick={toggle}
      >
        <IconeCoracao />
        <span>{favorited ? 'Nos favoritos' : 'Salvar nos favoritos'}</span>
      </button>
      {message ? (
        <p className={styles.favoritoAviso} role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
