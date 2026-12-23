'use client';

import { CloseIcon } from './Icons';

export function CloseButton({ onClick, label = 'Fechar' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className="icon-btn" onClick={onClick} aria-label={label}>
      <CloseIcon />
    </button>
  );
}
