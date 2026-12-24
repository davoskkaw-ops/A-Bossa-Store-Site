import styles from './estudio.module.css';

export default function EstudioCarregando() {
  return (
    <p className={styles.carregando} role="status">
      Carregando…
    </p>
  );
}
