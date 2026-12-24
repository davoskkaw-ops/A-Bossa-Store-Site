'use client';

import cls from './admin.module.css';
import { ROTULO_ETAPA } from './etapas';
import type { Aviso } from './useAcao';

/** Mensagem de resultado. Sucesso e erro são anunciados a leitores de tela; erro indica a etapa pendente. */
export function StatusMsg({ aviso }: { aviso: Aviso }) {
  if (!aviso) return null;
  return (
    <p className={cls.status} data-tipo={aviso.tipo} role={aviso.tipo === 'erro' ? 'alert' : 'status'}>
      {aviso.texto}
      {aviso.tipo === 'erro' && aviso.etapa ? <><br />Etapa pendente: {ROTULO_ETAPA[aviso.etapa] ?? aviso.etapa}.</> : null}
    </p>
  );
}
