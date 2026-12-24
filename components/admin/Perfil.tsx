'use client';

import { useEffect, useRef } from 'react';
import { UserIcon } from '@/components/site/Icons';
import { logoutAction } from '@/app/actions/auth';
import cls from './admin.module.css';
import { Icone } from './icones';

/** Nome da pessoa da equipe com a função e a saída. Fecha com Esc ou ao tocar fora. */
export function Perfil({ nome, papel }: { nome: string; papel: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const fora = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, []);
  return (
    <details
      ref={ref}
      className={cls.perfil}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !ref.current?.open) return;
        ref.current.open = false;
        ref.current.querySelector('summary')?.focus();
      }}
    >
      <summary aria-label={`Perfil: ${nome}`}>
        <span className={cls.perfilIcone}><UserIcon /></span>
        <span className={cls.perfilNome}>{nome}</span>
        <span className={cls.perfilSeta}><Icone nome="baixo" /></span>
      </summary>
      <div className={cls.perfilMenu}>
        <p>{nome}<span>Função: {papel}</span></p>
        <form action={logoutAction}><button type="submit" className="btn btn--ghost">Sair</button></form>
      </div>
    </details>
  );
}
