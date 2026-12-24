// Campos do painel que faltam em components/store/Field.tsx: texto longo e caixa de marcar, com o mesmo rótulo persistente.
import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';
import cls from './admin.module.css';

export function AreaField({ id, label, error, hint, ...area }: { id: string; label: string; error?: string; hint?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const descrito = [hint ? `${id}-dica` : '', error ? `${id}-erro` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field field--flutua ${cls.area}`}>
      <textarea {...area} id={id} className="input" placeholder=" " aria-invalid={error ? true : undefined} aria-describedby={descrito} />
      <label htmlFor={id} className="label">{label}</label>
      {hint ? <p id={`${id}-dica`} className="hint">{hint}</p> : null}
      {error ? <p id={`${id}-erro`} className="field-error" role="alert">{error}</p> : null}
    </div>
  );
}

export function Marcar({ children, ...input }: { children: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cls.marcar}>
      <input type="checkbox" {...input} />
      <span>{children}</span>
    </label>
  );
}
