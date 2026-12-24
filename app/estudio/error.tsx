'use client';

import Link from 'next/link';
import styles from './estudio.module.css';

export default function EstudioErro({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className={styles.vazio}>
      <h1 className="h2">Não foi possível abrir esta tela</h1>
      <p>Verifique a conexão e tente de novo. O que já foi salvo continua guardado.</p>
      <p className={styles.acoes}>
        <button type="button" className="btn btn--primary" onClick={() => reset()}>
          Tentar de novo
        </button>
        <Link href="/estudio" className={styles.link}>
          Ir para a visão geral
        </Link>
      </p>
    </div>
  );
}
