'use client';

// Formulário de atendimento (C-14). Registra mensagem, pedido opcional e anexo. Só o nome e o tamanho do anexo ficam guardados.
import { useActionState } from 'react';
import { enviarAtendimentoAction, type AccountState } from '@/app/actions/conta';
import { TEMAS_ATENDIMENTO } from '@/lib/domain/atendimento';
import { SelectField } from './Field';

export function SupportForm({ orders }: { orders: { id: string; number: number }[] }) {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(enviarAtendimentoAction, {});
  return (
    <form action={formAction} className="panel" aria-labelledby="titulo-atendimento" noValidate>
      <h2 id="titulo-atendimento" className="h3">
        Enviar mensagem
      </h2>
      <SelectField id="at-tema" name="tema" label="Assunto" defaultValue="pedido" error={state.errors?.tema}>
        {Object.entries(TEMAS_ATENDIMENTO).map(([valor, rotulo]) => (
          <option key={valor} value={valor}>
            {rotulo}
          </option>
        ))}
      </SelectField>
      <SelectField id="at-pedido" name="orderId" label="Pedido (opcional)" defaultValue="">
        <option value="">Não se refere a um pedido</option>
        {orders.map((o) => (
          <option key={o.id} value={o.id}>
            Pedido #{o.number}
          </option>
        ))}
      </SelectField>
      <div className="field">
        <label htmlFor="at-mensagem" className="label">
          Mensagem
        </label>
        <textarea
          id="at-mensagem"
          name="body"
          className="input"
          rows={5}
          maxLength={1000}
          aria-invalid={state.errors?.body ? true : undefined}
          aria-describedby={state.errors?.body ? 'at-mensagem-erro' : undefined}
        />
        {state.errors?.body ? (
          <p id="at-mensagem-erro" className="field-error" role="alert">
            {state.errors.body}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="at-anexo" className="label">
          Anexo (opcional, PDF ou imagem até 5 MB)
        </label>
        <input id="at-anexo" name="anexo" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="input" />
        <p className="hint">Nesta prévia, o anexo fica registrado só pelo nome e pelo tamanho.</p>
        {state.errors?.attachment ? (
          <p className="field-error" role="alert">
            {state.errors.attachment}
          </p>
        ) : null}
      </div>
      <div className="row">
        <button type="submit" className="btn btn--primary" disabled={pending} aria-busy={pending || undefined}>
          {pending ? 'Enviando…' : 'Enviar mensagem'}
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
