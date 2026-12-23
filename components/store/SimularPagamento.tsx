'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { simularPagamento, type SimulatedPaymentStatus } from '@/app/actions/simulacao';

const OPCOES: { status: SimulatedPaymentStatus; label: string }[] = [
  { status: 'aprovado', label: 'Simular pagamento aprovado' },
  { status: 'recusado', label: 'Simular pagamento recusado' },
  { status: 'expirado', label: 'Simular Pix expirado' },
];

/**
 * Painel de prévia: só aparece quando a página decide que a simulação está disponível
 * (modo simulado, fora de produção). Não é um controle de pagamento real.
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
    <section className="notice" aria-labelledby="simular-titulo" style={{ marginTop: 24 }}>
      <h2 id="simular-titulo" className="h3">
        Prévia: simular pagamento
      </h2>
      <p className="hint">Ferramenta de teste. Não cobra nada e não existe no site publicado.</p>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        {OPCOES.map((o) => (
          <button key={o.status} type="button" className="btn btn--ghost" disabled={pending} onClick={() => run(o.status)}>
            {o.label}
          </button>
        ))}
      </div>
      {message ? (
        <p className="hint" role="status" style={{ marginTop: 12 }}>
          {message}
        </p>
      ) : null}
    </section>
  );
}
