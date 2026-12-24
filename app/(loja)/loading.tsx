import styles from '@/components/store/institucional.module.css';

// Estado de carregamento da vitrine (diferente de "sem resultados" e de falha de rede).
export default function LojaLoading() {
  return (
    <div className={styles.carregando} role="status" aria-live="polite" aria-busy="true">
      <span className={styles.linhaEspera} aria-hidden="true" />
      <p>Carregando…</p>
    </div>
  );
}
