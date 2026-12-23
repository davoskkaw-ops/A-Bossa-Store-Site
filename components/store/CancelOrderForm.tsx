'use client';

// Cancelamento pelo cliente (24.03d). Só aparece para pedido não pago e ainda em "a separar"; o servidor confere de novo.
import { useActionState, useState } from 'react';
import { cancelarPedidoClienteAction, type AccountState } from '@/app/actions/conta';
import { TextField } from './Field';

export function CancelOrderForm({ orderId }: { orderId: string }) {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(cancelarPedidoClienteAction, {});
  const [confirmado, setConfirmado] = useState(false);
  return (
    <form action={formAction} className="panel" aria-labelledby="titulo-cancelar" noValidate>
      <h2 id="titulo-cancelar" className="h3">
        Cancelar pedido
      </h2>
      <p className="hint">O cancelamento só vale antes da separação. A reserva de estoque é liberada na hora.</p>
      <input type="hidden" name="orderId" value={orderId} />
      <TextField id="cancel-motivo" name="motivo" label="Motivo" maxLength={200} required error={state.errors?.motivo} />
      <label className="row">
        <input type="checkbox" checked={confirmado} onChange={(e) => setConfirmado(e.target.checked)} />
        <span>Confirmo que quero cancelar este pedido.</span>
      </label>
      <div className="row">
        <button type="submit" className="btn btn--ghost" disabled={pending || !confirmado} aria-busy={pending || undefined}>
          {pending ? 'Cancelando…' : 'Cancelar pedido'}
        </button>
        {state.message ? (
          <p role="status" className={state.ok ? 'hint' : 'field-error'}>
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
