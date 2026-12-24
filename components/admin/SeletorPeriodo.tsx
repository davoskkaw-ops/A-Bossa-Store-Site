'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import cls from './admin.module.css';
import { Icone } from './icones';

export function SeletorPeriodo({ valor, opcoes, base }: { valor: string; opcoes: { valor: string; rotulo: string }[]; base: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  return (
    <span className={cls.periodo}>
      <select aria-label="Período" value={valor} aria-busy={pendente} onChange={(e) => { const v = e.target.value; iniciar(() => router.push(`${base}?periodo=${v}`)); }}>
        {opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
      </select>
      <Icone nome="baixo" />
    </span>
  );
}
