'use client';

// Acompanhamento do pagamento (prompt, seção 13): enquanto o pedido espera o Pix ou a resposta do cartão,
// a página consulta o servidor de tempos em tempos. Quem confirma é sempre o servidor; aqui só se relê a situação.
import { useRouter } from 'next/navigation';
import { useEffect, useTransition } from 'react';
import s from '@/components/store/checkout.module.css';

const INTERVALO_MS = 12_000;

export function AcompanharPagamento({ texto }: { texto: string }) {
  const router = useRouter();
  const [conferindo, startTransition] = useTransition();

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, INTERVALO_MS);
    return () => window.clearInterval(id);
  }, [router]);

  return (
    <div className={s.acompanhar}>
      <p role="status">{texto}</p>
      <button
        type="button"
        className={s.linkDiscreto}
        disabled={conferindo}
        onClick={() => startTransition(() => router.refresh())}
      >
        {conferindo ? 'Conferindo…' : 'Atualizar agora'}
      </button>
    </div>
  );
}
