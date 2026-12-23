// Peças visuais sem estado do painel. Badges sempre têm texto, nunca só cor.
import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from '@/app/admin/admin.module.css';
import cls from './admin.module.css';

export function PageHead({ titulo, texto, children }: { titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <div className={styles.pageHead}>
      <div>
        <h1 className="h1" style={{ fontSize: 'clamp(30px, 4vw, 44px)' }}>{titulo}</h1>
        {texto ? <p>{texto}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function Badge({ tom = 'neutro', children }: { tom?: 'ok' | 'alerta' | 'erro' | 'neutro'; children: ReactNode }) {
  const c = tom === 'ok' ? 'badge badge--ok' : tom === 'alerta' ? 'badge badge--alerta' : tom === 'erro' ? 'badge badge--erro' : 'badge';
  return <span className={c}>{children}</span>;
}

export function Aviso({ tipo = 'alerta', titulo, children }: { tipo?: 'alerta' | 'erro' | 'ok'; titulo?: string; children: ReactNode }) {
  const c = tipo === 'erro' ? 'notice notice--erro' : tipo === 'ok' ? 'notice notice--ok' : 'notice notice--alerta';
  return (
    <div className={`${c} ${cls.aviso}`}>
      {titulo ? <strong style={{ display: 'block', marginBottom: 4 }}>{titulo}</strong> : null}
      {children}
    </div>
  );
}

export function Pendencia({ children }: { children: ReactNode }) {
  return <Aviso tipo="alerta" titulo="Pendência">{children}</Aviso>;
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="panel muted" style={{ margin: 0 }}>{children}</p>;
}

export function Paginacao({ base, pagina, paginas, query }: { base: string; pagina: number; paginas: number; query: Record<string, string> }) {
  if (paginas <= 1) return null;
  const href = (n: number) => `${base}?${new URLSearchParams({ ...query, pagina: String(n) }).toString()}`;
  return (
    <nav aria-label="Paginação" className={styles.pager}>
      {pagina > 1 ? <Link className="btn btn--small" href={href(pagina - 1)}>Página anterior</Link> : <span />}
      <span className="muted">Página {pagina} de {paginas}</span>
      {pagina < paginas ? <Link className="btn btn--small" href={href(pagina + 1)}>Próxima página</Link> : <span />}
    </nav>
  );
}

export function papelLabel(roles: string[]): string {
  return roles.includes('gestao') ? 'Gestão' : 'Expedição';
}

import { FULFILLMENT_LABEL, PAYMENT_LABEL } from '@/lib/domain/orders';
import type { FulfillmentStatus, PaymentStatus } from '@/lib/data/types';

export function BadgePagamento({ status, conciliacao }: { status: PaymentStatus; conciliacao?: boolean }) {
  const tom = status === 'aprovado' ? 'ok' : status === 'pendente' ? 'alerta' : 'erro';
  return (
    <>
      <Badge tom={tom}>{PAYMENT_LABEL[status]}</Badge>
      {conciliacao ? <> <Badge tom="alerta">Em conciliação</Badge></> : null}
    </>
  );
}

export function BadgeExpedicao({ status }: { status: FulfillmentStatus }) {
  const tom = status === 'enviado' || status === 'entregue' ? 'ok' : status === 'cancelado' ? 'erro' : 'neutro';
  return <Badge tom={tom}>{FULFILLMENT_LABEL[status]}</Badge>;
}
