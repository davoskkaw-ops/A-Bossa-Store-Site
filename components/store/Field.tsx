// Campos de formulário com rótulo visível, dica e erro ligados ao campo (aria-describedby).
// O rótulo fica dentro do campo, como nas telas do guia: em repouso parece o texto de exemplo; com foco ou
// valor, sobe para o topo e continua à vista. O campo vem antes do rótulo no HTML por causa do seletor CSS.
import type { InputHTMLAttributes, SelectHTMLAttributes, ReactNode } from 'react';

interface FieldBase {
  id: string;
  label: string;
  error?: string;
  hint?: string;
}

function describedBy(id: string, hint?: string, error?: string): string | undefined {
  const ids = [hint ? `${id}-dica` : null, error ? `${id}-erro` : null].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

/** Tipos em que o navegador já escreve algo no campo vazio: o rótulo fica sempre no topo. */
const SEMPRE_NO_TOPO = new Set(['date', 'time', 'datetime-local', 'month', 'week', 'color', 'file', 'range']);

export function TextField({ id, label, error, hint, ...input }: FieldBase & InputHTMLAttributes<HTMLInputElement>) {
  const fixo = Boolean(input.placeholder && input.placeholder.trim()) || SEMPRE_NO_TOPO.has(input.type ?? 'text');
  return (
    <div className={`field field--flutua${fixo ? ' field--fixo' : ''}`}>
      <input
        {...input}
        placeholder={input.placeholder ?? ' '}
        id={id}
        className="input"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      />
      <label htmlFor={id} className="label">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-dica`} className="hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-erro`} className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function SelectField({
  id,
  label,
  error,
  hint,
  children,
  ...select
}: FieldBase & SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return (
    <div className="field field--flutua">
      <select
        {...select}
        id={id}
        className="select"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      >
        {children}
      </select>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-dica`} className="hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-erro`} className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
