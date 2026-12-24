'use client';

// Falha de rede ou do servidor ao montar a grade do catálogo. Não mostra detalhe técnico ao cliente.
// "Tentar de novo" pede a página outra vez ao servidor antes de desfazer o aviso.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { MolduraCatalogo } from './CatalogoEstados';
import styles from './catalogo.module.css';

export function CatalogoErro({ titulo, tentarDeNovo }: { titulo: string; tentarDeNovo: () => void }) {
  const router = useRouter();
  const [tentando, iniciar] = useTransition();

  function tentar() {
    if (tentando) return;
    iniciar(() => {
      router.refresh();
      tentarDeNovo();
    });
  }

  return (
    <MolduraCatalogo titulo={titulo} ocupado={tentando}>
      <div className={styles.estado} role="alert">
        <h2 className={styles.estadoTitulo}>Não foi possível carregar as peças</h2>
        <p className={styles.estadoTexto}>Confira a conexão e tente de novo. A sacola continua salva neste aparelho.</p>
        <div className={styles.estadoAcoes}>
          <button type="button" className="btn btn--primary" aria-disabled={tentando || undefined} onClick={tentar}>
            {tentando ? 'Tentando…' : 'Tentar de novo'}
          </button>
          <Link href="/" className={styles.linkDiscreto}>
            Ir para o início
          </Link>
        </div>
      </div>
    </MolduraCatalogo>
  );
}
