import styles from './admin.module.css';

export default function Carregando() {
  return (
    <div className={styles.esqueleto} role="status">
      <p className="sr-only">Carregando…</p>
      <span /><span /><span />
    </div>
  );
}
