'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { toggleFavoriteAction } from '@/app/actions/conta';
import styles from './store.module.css';

interface FavoriteButtonProps {
  productId: string;
  initial: boolean;
  isLoggedIn: boolean;
  nextPath: string;
}

export function FavoriteButton({ productId, initial, isLoggedIn, nextPath }: FavoriteButtonProps) {
  const [favorited, setFavorited] = useState(initial);
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();

  if (!isLoggedIn) {
    return (
      <div className={styles.favorite}>
        <Link href={`/entrar?next=${encodeURIComponent(nextPath)}`} className="btn btn--ghost">
          Entre para salvar nos favoritos
        </Link>
      </div>
    );
  }

  function toggle() {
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
    <div className={styles.favorite}>
      <button type="button" className="btn btn--ghost" aria-pressed={favorited} disabled={pending} onClick={toggle}>
        <span aria-hidden="true">{favorited ? '♥' : '♡'}</span> {favorited ? 'Nos favoritos' : 'Salvar nos favoritos'}
      </button>
      {message ? (
        <p className="hint" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
