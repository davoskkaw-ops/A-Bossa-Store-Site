'use client';

import styles from './admin.module.css';

export default function ErroDoPainel({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert">
      <div className={styles.pageHead}>
        <div>
          <h1 className="h1">Não foi possível abrir esta tela</h1>
          <p>Nada foi alterado. Verifique a conexão e tente de novo.</p>
        </div>
      </div>
      <button type="button" className="btn btn--primary" onClick={reset}>Tentar de novo</button>
    </div>
  );
}
