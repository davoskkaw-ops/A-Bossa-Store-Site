'use client';

import { useState } from 'react';
import s from './checkout.module.css';

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [message, setMessage] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Código copiado.');
    } catch {
      setMessage('Não foi possível copiar. Selecione o código e copie manualmente.');
    }
  }

  return (
    <div className={s.copiar}>
      <button type="button" className="btn btn--primary" onClick={copy}>
        {label}
      </button>
      <p role="status">{message}</p>
    </div>
  );
}
