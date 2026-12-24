import Link from 'next/link';
import styles from './estudio.module.css';

export default function EstudioNaoEncontrado() {
  return (
    <div className={styles.vazio}>
      <h1 className="h2">Não encontramos este item</h1>
      <p>Ele pode ter sido removido ou o endereço está incompleto.</p>
      <p>
        <Link href="/estudio/biblioteca" className={styles.link}>
          Ver a biblioteca
        </Link>
      </p>
    </div>
  );
}
