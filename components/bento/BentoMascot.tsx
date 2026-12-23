// Mascote do Bento: esfera linho sem boca, sobrancelhas, braços ou pernas. Dois traços café de pontas redondas (olhos).
// As cinco expressões do guia (página 21). "irritado" existe para a prévia, mas nunca é usado em resposta ao cliente.
import type { BentoExpression } from '@/lib/domain/bento';
import styles from './bento.module.css';

function Eyes({ expression }: { expression: BentoExpression }) {
  switch (expression) {
    case 'feliz':
      // Dois arcos (olhos fechados de alegria).
      return (
        <>
          <path d="M34 50 Q40 40 46 50" />
          <path d="M54 50 Q60 40 66 50" />
        </>
      );
    case 'triste':
      // Olhos inclinados para cima no centro.
      return (
        <>
          <path d="M34 50 L46 44" />
          <path d="M54 44 L66 50" />
        </>
      );
    case 'irritado':
      // Traços para dentro, em direção ao centro.
      return (
        <>
          <path d="M34 42 L46 50" />
          <path d="M54 50 L66 42" />
        </>
      );
    case 'entusiasmado':
      // Olhos em ângulo, com ponta para cima.
      return (
        <>
          <path d="M34 50 L40 42 L46 50" />
          <path d="M54 50 L60 42 L66 50" />
        </>
      );
    case 'neutro':
    default:
      // Olhos verticais. Piscam em intervalos irregulares (animação no CSS).
      return (
        <>
          <path d="M40 40 L40 56" />
          <path d="M60 40 L60 56" />
        </>
      );
  }
}

export function BentoMascot({ expression, className }: { expression: BentoExpression; className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={[styles.mascot, className].filter(Boolean).join(' ')}
      data-expression={expression}
      aria-hidden="true"
      focusable="false"
    >
      <ellipse className={styles.shadow} cx="50" cy="95" rx="28" ry="3.5" />
      <g className={styles.body}>
        <circle cx="50" cy="50" r="44" fill="#E5D4BA" />
        <g className={styles.eyes} fill="none" stroke="#39271F" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <Eyes expression={expression} />
        </g>
      </g>
    </svg>
  );
}
