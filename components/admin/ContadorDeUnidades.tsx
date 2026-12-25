'use client';

import type { ReactNode } from 'react';
import cls from './conferencia.module.css';

/** Linha com mais de uma unidade: a pessoa conta uma a uma, e a linha só fecha com todas. */
export function ContadorDeUnidades({
  nome,
  contadas,
  total,
  travado,
  aoContar,
  children,
}: {
  nome: string;
  contadas: number;
  total: number;
  travado: boolean;
  aoContar: (n: number) => void;
  children: ReactNode;
}) {
  return (
    <div className={cls.linha}>
      {children}
      <div className={cls.contador} role="group" aria-label={`Unidades conferidas de ${nome}`}>
        <button type="button" aria-label="Contar uma a menos" disabled={travado || contadas === 0} onClick={() => aoContar(contadas - 1)}>−</button>
        <span aria-live="polite" aria-atomic="true" data-completa={contadas === total}>{contadas} de {total}</span>
        <button type="button" aria-label="Contar uma a mais" disabled={travado || contadas === total} onClick={() => aoContar(contadas + 1)}>+</button>
      </div>
    </div>
  );
}
