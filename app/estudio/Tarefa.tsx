// Linha de uma peça nas listas do estúdio: miniatura, nome, dados, situação e a próxima ação.
import { Children, type ReactNode } from 'react';
import { FotoPeca } from '@/components/ui/FotoPeca';
import type { FotoDaPeca } from './dados';
import { MiniaturaDaPeca } from './MiniaturaDaPeca';
import styles from './estudio.module.css';

export function Tarefa({
  id,
  nome,
  foto,
  dados,
  situacao,
  tom,
  acao,
  children,
}: {
  id: string;
  nome: string;
  /** Caminho da foto da peça de roupa ou, para uma tarefa de conteúdo, a miniatura da versão. */
  foto?: string | FotoDaPeca;
  dados: (string | undefined | false)[];
  situacao: string;
  tom?: 'ok' | 'erro' | 'alerta';
  acao?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className={styles.tarefa} aria-labelledby={`tarefa-${id}`}>
      {typeof foto === 'object' ? (
        <MiniaturaDaPeca foto={foto} alt={nome} sizes="112px" />
      ) : (
        <FotoPeca src={foto} alt={nome} proporcao="4 / 5" sizes="112px" className={styles.tarefaFoto} />
      )}
      <div className={styles.tarefaTexto}>
        <h3 id={`tarefa-${id}`}>{nome}</h3>
        <p>{dados.filter(Boolean).join(' · ')}</p>
        <p>
          <span className={`badge ${tom ? `badge--${tom}` : ''}`}>{situacao}</span>
        </p>
      </div>
      {acao && <div className={styles.tarefaAcao}>{acao}</div>}
      {/* Avisos que não se aplicam não abrem uma faixa vazia na linha. */}
      {Children.toArray(children).length > 0 && <div className={styles.tarefaExtra}>{children}</div>}
    </li>
  );
}
