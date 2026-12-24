// Miniatura de uma peça de conteúdo nas listas: mostra o recorte do formato, com o enquadramento guardado na versão.
import type { CSSProperties } from 'react';
import { FotoEnquadrada } from '@/components/studio/PreviaDoCanal';
import { QUADROS } from '@/lib/domain/enquadramento';
import type { FotoDaPeca } from './dados';
import styles from './estudio.module.css';

const VAGA = 4 / 5;

export function MiniaturaDaPeca({ foto, alt, sizes }: { foto?: FotoDaPeca; alt: string; sizes: string }) {
  const quadro = foto?.quadro ?? 'retrato';
  const largura = `${Math.min(1, QUADROS[quadro].proporcao / VAGA) * 100}%`;
  return (
    <span className={styles.miniatura} style={{ '--largura': largura } as CSSProperties}>
      <FotoEnquadrada quadro={quadro} enquadramento={foto?.enquadramento} src={foto?.src} foco={foto?.foco} alt={alt} sizes={sizes} />
    </span>
  );
}
