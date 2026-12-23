'use client';

// Pedido de troca parcial de um pedido entregue (C-02, C-12). Quantidade máxima calculada no servidor.
import { useActionState } from 'react';
import { solicitarTrocaAction, type AccountState } from '@/app/actions/conta';
import { SelectField, TextField } from './Field';

export interface ItemTrocavel {
  sku: string;
  nome: string;
  maximo: number;
}

export function ExchangeForm({ orderId, itens }: { orderId: string; itens: ItemTrocavel[] }) {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(solicitarTrocaAction, {});
  const primeiro = itens[0];
  return (
    <form action={formAction} className="panel" aria-labelledby="titulo-troca" noValidate>
      <h2 id="titulo-troca" className="h3">
        Pedir troca de um item
      </h2>
      <p className="hint">Você pode trocar parte do pedido. Depois do pedido de troca, a equipe acompanha pelo protocolo.</p>
      <input type="hidden" name="orderId" value={orderId} />
      <SelectField id="troca-sku" name="sku" label="Item" defaultValue={primeiro?.sku} error={state.errors?.sku ?? state.errors?.pedido}>
        {itens.map((i) => (
          <option key={i.sku} value={i.sku}>
            {i.nome} (até {i.maximo})
          </option>
        ))}
      </SelectField>
      <TextField id="troca-qty" name="qty" label="Quantidade" type="number" min={1} max={primeiro?.maximo} defaultValue={1} error={state.errors?.qty} />
      <div className="field">
        <label htmlFor="troca-motivo" className="label">
          Motivo
        </label>
        <textarea
          id="troca-motivo"
          name="motivo"
          className="input"
          rows={3}
          maxLength={300}
          aria-invalid={state.errors?.motivo ? true : undefined}
        />
        {state.errors?.motivo ? (
          <p className="field-error" role="alert">
            {state.errors.motivo}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="troca-anexo" className="label">
          Anexo (opcional, PDF ou imagem até 5 MB)
        </label>
        <input id="troca-anexo" name="anexo" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="input" />
        {state.errors?.attachment ? (
          <p className="field-error" role="alert">
            {state.errors.attachment}
          </p>
        ) : null}
      </div>
      <div className="row">
        <button type="submit" className="btn btn--primary" disabled={pending || itens.length === 0} aria-busy={pending || undefined}>
          {pending ? 'Enviando…' : 'Pedir troca'}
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
