'use client';

import Link from 'next/link';
import { Foto } from '@/components/ui/Foto';
import styles from '@/components/store/institucional.module.css';

// Falha de carregamento ou de rede na vitrine. Não mostra detalhes técnicos ao cliente.
export default function LojaError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className={styles.estado} aria-labelledby="erro-titulo">
      <div role="alert">
        <h1 id="erro-titulo" className="h1">
          Não foi possível carregar esta página
        </h1>
        <p>Verifique sua conexão e tente de novo. Sua sacola continua guardada neste aparelho.</p>
        <div className={styles.acoes}>
          <button type="button" className="btn btn--primary" onClick={() => reset()}>
            Tentar de novo
          </button>
          <Link href="/" className={styles.link}>
            Voltar ao início
          </Link>
        </div>
      </div>
      <Foto
        src="/fotos/blazer-de-linho/cadeira"
        alt=""
        className={styles.sobrePeca}
        sizes="(min-width: 860px) 54vw, 92vw"
      />
    </section>
  );
}
