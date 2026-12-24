'use client';

// Formulário de atendimento (C-14). Registra mensagem, pedido opcional e anexo. Só o nome e o tamanho do anexo ficam guardados.
// Não usa `action` no form: o React limparia a mensagem digitada quando o servidor recusasse o envio.
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from 'react';
import { enviarAtendimentoAction, type AccountState } from '@/app/actions/conta';
import { TEMAS_ATENDIMENTO } from '@/lib/domain/atendimento';
import { SelectField, TextField } from './Field';
import styles from './institucional.module.css';

export function SupportForm({ orders }: { orders: { id: string; number: number }[] }) {
  const [state, dispatch, pending] = useActionState<AccountState, FormData>(enviarAtendimentoAction, {});
  const formRef = useRef<HTMLFormElement>(null);

  // Enviada: o formulário recomeça vazio. Recusada: o foco vai para o primeiro campo com erro.
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
    else if (state.errors) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    startTransition(() => dispatch(fd));
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className={styles.formulario} aria-label="Enviar mensagem" noValidate>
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
      <div className="field field--flutua">
        <textarea
          id="at-mensagem"
          name="body"
          className="input textarea"
          placeholder=" "
          rows={5}
          maxLength={1000}
          aria-invalid={state.errors?.body ? true : undefined}
          aria-describedby={state.errors?.body ? 'at-mensagem-erro' : undefined}
        />
        <label htmlFor="at-mensagem" className="label">
          Mensagem
        </label>
        {state.errors?.body ? (
          <p id="at-mensagem-erro" className="field-error" role="alert">
            {state.errors.body}
          </p>
        ) : null}
      </div>
      <TextField
        id="at-anexo"
        name="anexo"
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.webp"
        label="Anexo (opcional)"
        hint="PDF ou imagem de até 5 MB. Por enquanto, a loja recebe só o nome e o tamanho do arquivo."
        error={state.errors?.attachment}
      />
      <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-busy={pending || undefined}>
        {pending ? 'Enviando…' : 'Enviar mensagem'}
      </button>
      <div aria-live="polite">
        {state.message && !Object.keys(state.errors ?? {}).length ? <p className={state.ok ? styles.resposta : styles.respostaErro}>{state.message}</p> : null}
      </div>
    </form>
  );
}
