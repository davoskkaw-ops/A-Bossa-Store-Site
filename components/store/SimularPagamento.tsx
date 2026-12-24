'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { simularPagamento, type SimulatedPaymentStatus } from '@/app/actions/simulacao';
import s from './checkout.module.css';

const OPCOES: { status: SimulatedPaymentStatus; label: string }[] = [
  { status: 'aprovado', label: 'Simular pagamento aprovado' },
  { status: 'recusado', label: 'Simular pagamento recusado' },
  { status: 'expirado', label: 'Simular Pix expirado' },
];

/**
 * Ferramenta de prévia: só aparece quando a página decide que a simulação está disponível
 * (modo simulado, fora de produção). Não é um controle de pagamento real. Fica recolhida e discreta,
 * fora do caminho de quem está comprando.
 */
export function SimularPagamento({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function run(status: SimulatedPaymentStatus) {
    setMessage(null);
    startTransition(async () => {
      const result = await simularPagamento(orderId, status);
      if (result.ok) {
        setMessage(result.note);
        router.refresh();
      } else {
        setMessage(result.error);
      }
    });
  }

  return (
    <details className={s.simular}>
      <summary>Prévia: simular pagamento</summary>
      <p>Ferramenta de teste. Não cobra nada e sai do site quando o pagamento real for ligado.</p>
      <div className={s.simularBotoes}>
        {OPCOES.map((o) => (
          <button key={o.status} type="button" disabled={pending} onClick={() => run(o.status)}>
            {o.label}
          </button>
        ))}
      </div>
      {message ? <p role="status">{message}</p> : null}
    </details>
  );
}
