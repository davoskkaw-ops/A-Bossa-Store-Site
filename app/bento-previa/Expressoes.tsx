'use client';

import { useState } from 'react';
import { BentoMascot } from '@/components/bento/BentoMascot';
import { BENTO_EXPRESSIONS, BENTO_EXPRESSION_LABEL, type BentoExpression } from '@/lib/domain/bento';
import s from './previa.module.css';

/** As cinco expressões lado a lado. Tocar em uma delas repete o seu movimento. */
export function Expressoes() {
  const [vezes, setVezes] = useState<Partial<Record<BentoExpression, number>>>({});
  return (
    <ul className={s.lista}>
      {BENTO_EXPRESSIONS.map((e) => (
        <li key={e} className={s.item}>
          <button
            type="button"
            className={s.expressao}
            title="Repetir o movimento"
            onClick={() => setVezes((v) => ({ ...v, [e]: (v[e] ?? 0) + 1 }))}
          >
            <span className={s.mascote}>
              <BentoMascot key={vezes[e] ?? 0} expression={e} noAr />
            </span>
            {BENTO_EXPRESSION_LABEL[e]}
          </button>
        </li>
      ))}
    </ul>
  );
}
