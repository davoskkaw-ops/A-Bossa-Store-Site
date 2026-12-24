import Link from 'next/link';
import type { ReactNode } from 'react';

/** Link de um canal de contato: outro site abre em nova aba e avisa; e-mail e páginas da loja abrem direto. */
export function LinkDoCanal({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  if (href.startsWith('/')) return <Link href={href} className={className}>{children}</Link>;
  if (href.startsWith('mailto:')) return <a href={href} className={className}>{children}</a>;
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="sr-only"> (abre em outro site)</span>
    </a>
  );
}
