'use client';

// Mascote do Bento: bolinha plana em linho, dois traços café de pontas redondas e uma sombra suave no chão.
// Geometria medida na referência (guia, página 21) e espelhada. A esfera tem o mesmo tamanho nas cinco expressões.
// "irritado" existe para situações lúdicas e para a prévia; nunca é usado em resposta ao cliente.
import { useEffect, useState } from 'react';
import type { BentoExpression } from '@/lib/domain/bento';
import styles from './bento.module.css';

// viewBox 0 0 100 100: a esfera ocupa o quadro inteiro (raio 50) e a sombra fica logo abaixo dele.
const OLHOS: Record<BentoExpression, [string, string]> = {
  neutro: ['M37.23 36.72V53.68', 'M62.77 36.72V53.68'],
  feliz: ['M20.22 43.17A11.87 11.87 0 0 1 43.02 43.17', 'M56.98 43.17A11.87 11.87 0 0 1 79.78 43.17'],
  triste: ['M22.76 58.56Q31.71 56.12 39.95 48.53', 'M77.24 58.56Q68.29 56.12 60.05 48.53'],
  irritado: ['M27.04 42.95L40.26 53.55', 'M72.96 42.95L59.74 53.55'],
  entusiasmado: ['M26.57 32.83L40.32 41.93L26.57 51.03', 'M73.43 32.83L59.68 41.93L73.43 51.03'],
};

const espera = () => 1800 + Math.random() * 4700;

/** Piscadas em intervalos irregulares, de vez em quando duplas. Só no neutro. */
function usePiscar(ativo: boolean): boolean {
  const [fechado, setFechado] = useState(false);
  useEffect(() => {
    if (!ativo || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let t: number;
    const piscar = () => {
      setFechado(true);
      t = window.setTimeout(() => {
        setFechado(false);
        t = window.setTimeout(piscar, Math.random() < 0.2 ? 180 : espera());
      }, 130);
    };
    t = window.setTimeout(piscar, espera());
    return () => {
      window.clearTimeout(t);
      setFechado(false);
    };
  }, [ativo]);
  return fechado;
}

export function BentoMascot({
  expression,
  className,
  noAr = false,
  parado = false,
}: {
  expression: BentoExpression;
  className?: string;
  /** Mantém feliz e entusiasmado no alto do movimento, como no desenho de referência (usado na prévia). */
  noAr?: boolean;
  /** Sem movimento algum: vale só a expressão. */
  parado?: boolean;
}) {
  const fechado = usePiscar(expression === 'neutro' && !parado);
  return (
    <svg
      viewBox="0 0 100 100"
      className={[styles.mascot, className].filter(Boolean).join(' ')}
      data-expression={expression}
      data-no-ar={noAr ? 'true' : undefined}
      data-parado={parado ? 'true' : undefined}
      aria-hidden="true"
      focusable="false"
    >
      <ellipse className={styles.shadow} cx="50" cy="112.85" rx={expression === 'triste' ? 37 : 33.85} ry="4.35" />
      {/* A chave refaz o grupo a cada expressão, e com isso o movimento curto toca de novo. */}
      <g key={expression} className={styles.pose}>
        <g className={styles.body}>
          <circle cx="50" cy="50" r="50" fill="#E5D4BA" />
          <g
            className={styles.eyes}
            data-fechado={fechado ? 'true' : undefined}
            fill="none"
            stroke="#39271F"
            strokeWidth="6.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {OLHOS[expression].map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
          {expression === 'entusiasmado' && (
            <g fill="none" stroke="#7B644B" strokeWidth="4" strokeLinecap="round">
              <path d="M87.7 .87L94.44 -9.11" />
              <path d="M94.65 6.19L104.11 -2.05" />
            </g>
          )}
        </g>
      </g>
    </svg>
  );
}
