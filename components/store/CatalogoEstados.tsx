// Estados do catálogo que não são a grade: moldura comum e aviso de carregamento.
// Mantêm o título do departamento no lugar, para a tela não saltar, e dizem em texto o que acontece
// (sem caixas vazias no lugar das fotos). A falha fica em CatalogoErro; "sem resultado" e "esgotado",
// em CatalogPage e no cartão.
import type { ReactNode } from 'react';
import styles from './catalogo.module.css';

export function MolduraCatalogo({ titulo, ocupado, children }: { titulo: string; ocupado?: boolean; children: ReactNode }) {
  return (
    <section className={styles.catalogo} aria-labelledby="catalogo-titulo" aria-busy={ocupado || undefined}>
      <div className={styles.topo}>
        <div className={styles.linhaTitulo}>
          <h1 id="catalogo-titulo" className={styles.titulo}>
            {titulo}
          </h1>
        </div>
      </div>
      <div className={styles.resultado}>{children}</div>
    </section>
  );
}

/** Enquanto as peças do departamento chegam. */
export function CatalogoCarregando({ titulo }: { titulo: string }) {
  return (
    <MolduraCatalogo titulo={titulo} ocupado>
      <p className={styles.estadoAviso} role="status" aria-live="polite">
        Carregando as peças…
      </p>
    </MolduraCatalogo>
  );
}
