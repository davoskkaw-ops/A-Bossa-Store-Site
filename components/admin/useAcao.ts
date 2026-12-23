'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Resultado } from '@/lib/services/fulfillment';

export type Aviso = { tipo: 'ok' | 'erro'; texto: string; etapa?: string } | null;
type Sucesso = Extract<Resultado, { ok: true }>;

/** Chama uma server action, mostra o resultado e atualiza a página. Em falha, nada some da tela. */
export function useAcao() {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<Aviso>(null);

  function executar(fn: () => Promise<Resultado>, aoSucesso?: (r: Sucesso) => void) {
    setAviso(null);
    iniciar(async () => {
      try {
        const r = await fn();
        if (r.ok) {
          setAviso({ tipo: 'ok', texto: r.mensagem });
          aoSucesso?.(r);
          router.refresh();
        } else {
          setAviso({ tipo: 'erro', texto: r.erro, etapa: r.etapa });
        }
      } catch {
        setAviso({ tipo: 'erro', texto: 'Falha de conexão. Nada foi confirmado; tente de novo.' });
      }
    });
  }

  return { pendente, aviso, executar, limpar: () => setAviso(null) };
}

export const ROTULO_ETAPA: Record<string, string> = {
  conferencia: '1 · Conferência por SKU',
  fotos_produtos: '2 · Fotos dos produtos',
  caixa_aberta: '3 · Caixa aberta',
  caixa_fechada: '4 · Caixa fechada e lacre',
};
