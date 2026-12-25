// Peças visuais sem estado do painel. Os marcadores sempre têm texto, nunca só cor.
import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from '@/app/admin/admin.module.css';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { srcPrincipal } from '@/lib/domain/fotos';
import { PAYMENT_LABEL, rotuloDaExpedicao } from '@/lib/domain/orders';
import type { FulfillmentStatus, PaymentStatus, Product } from '@/lib/data/types';
import cls from './admin.module.css';
import { dataHora } from './format';
import { Icone } from './icones';

export function Voltar({ href, children }: { href: string; children: ReactNode }) {
  return <p className={styles.voltar}><Link href={href}><Icone nome="esquerda" />{children}</Link></p>;
}

export function PageHead({ titulo, texto, children }: { titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <div className={styles.pageHead}>
      <div>
        <h1 className="h1">{titulo}</h1>
        {texto ? <p>{texto}</p> : null}
      </div>
      {children ? <div className={styles.pageAcoes}>{children}</div> : null}
    </div>
  );
}

export function Badge({ tom = 'neutro', children }: { tom?: 'ok' | 'alerta' | 'erro' | 'neutro'; children: ReactNode }) {
  return <span className={tom === 'neutro' ? 'badge' : `badge badge--${tom}`}>{children}</span>;
}

export function Aviso({ tipo = 'alerta', titulo, children }: { tipo?: 'alerta' | 'erro' | 'ok'; titulo?: string; children: ReactNode }) {
  return (
    <div className={`notice notice--${tipo} ${cls.aviso}`}>
      {titulo ? <strong style={{ display: 'block', fontWeight: 500, marginBottom: 4 }}>{titulo}</strong> : null}
      {children}
    </div>
  );
}

/** Histórico de alterações de um registro: quando, quem e o que mudou. */
export function Historico({ itens }: { itens: { at: string; actor: string; text: string }[] }) {
  if (itens.length === 0) return <p style={{ margin: 0 }}>Nenhuma alteração registrada.</p>;
  return (
    <ol className={styles.history}>
      {itens.map((e, i) => <li key={`${e.at}-${i}`}><time dateTime={e.at}>{dataHora(e.at)}, {e.actor}</time>{e.text.charAt(0).toUpperCase() + e.text.slice(1)}</li>)}
    </ol>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className={styles.vazio}>{children}</p>;
}

export function Paginacao({ base, pagina, paginas, query }: { base: string; pagina: number; paginas: number; query: Record<string, string> }) {
  if (paginas <= 1) return null;
  const href = (n: number) => `${base}?${new URLSearchParams({ ...query, pagina: String(n) }).toString()}`;
  return (
    <nav aria-label="Paginação" className={styles.pager}>
      {pagina > 1 ? <Link className="btn btn--small" href={href(pagina - 1)}>Página anterior</Link> : <span />}
      <span aria-current="page">Página {pagina} de {paginas}</span>
      {pagina < paginas ? <Link className="btn btn--small" href={href(pagina + 1)}>Próxima página</Link> : <span />}
    </nav>
  );
}

export function papelLabel(roles: string[]): string {
  return roles.includes('gestao') ? 'Gestão' : 'Expedição';
}

export const METODO_LABEL = { pix: 'Pix', cartao: 'Cartão' } as const;

export function BadgePagamento({ status, conciliacao, contestacao }: { status: PaymentStatus; conciliacao?: boolean; contestacao?: boolean }) {
  const tom = status === 'aprovado' ? 'ok' : status === 'pendente' ? 'alerta' : 'erro';
  return (
    <span className={styles.selos}>
      <Badge tom={tom}>{PAYMENT_LABEL[status]}</Badge>
      {conciliacao ? <Badge tom="alerta">Em conciliação</Badge> : null}
      {contestacao ? <Badge tom="alerta">Em contestação</Badge> : null}
    </span>
  );
}

export function BadgeExpedicao({ status, retirada = false }: { status: FulfillmentStatus; retirada?: boolean }) {
  const tom = status === 'enviado' || status === 'entregue' ? 'ok' : status === 'cancelado' ? 'erro' : status === 'a_separar' ? 'neutro' : 'alerta';
  return <Badge tom={tom}>{rotuloDaExpedicao(status, retirada)}</Badge>;
}

/** Um só estado por pedido, como na visão geral do guia: enquanto não há pagamento aprovado, vale o do pagamento. */
export function BadgeSituacao({ pagamento, expedicao, conciliacao, retirada }: { pagamento: PaymentStatus; expedicao: FulfillmentStatus; conciliacao?: boolean; retirada?: boolean }) {
  if (conciliacao) return <Badge tom="alerta">Em conciliação</Badge>;
  if (expedicao === 'cancelado' || pagamento === 'aprovado') return <BadgeExpedicao status={expedicao} retirada={retirada} />;
  return <BadgePagamento status={pagamento} />;
}

/** Foto da variação comprada (ou a principal da peça), a partir do catálogo atual. */
export function fotoDoItem(produtos: readonly Product[], item: { productId: string; sku: string }): string | undefined {
  const p = produtos.find((x) => x.id === item.productId);
  return p ? srcPrincipal(p.images, p.variants.find((v) => v.sku === item.sku)?.color) : undefined;
}

export function Miniatura({ src, alt = '' }: { src?: string; alt?: string }) {
  // Só rascunhos podem estar sem fotografia; na loja a peça não aparece.
  if (!src) return <span className={styles.miniVazia} role="img" aria-label="Falta a fotografia"><Icone nome="camera" /></span>;
  return <FotoPeca src={src} alt={alt} proporcao="1 / 1.12" sizes="64px" className={styles.mini} />;
}

/** Miniatura fotográfica, nome da peça em serifa e uma linha de apoio. */
export function Peca({ src, nome, href, children }: { src?: string; nome: string; href?: string; children?: ReactNode }) {
  return (
    <span className={styles.peca}>
      <Miniatura src={src} />
      <span>
        {href ? <Link href={href} className={styles.pecaNome}>{nome}</Link> : <span className={styles.pecaNome}>{nome}</span>}
        {children ? <span className={styles.sub}>{children}</span> : null}
      </span>
    </span>
  );
}

/** Linha de pendência: contagem, texto e seta para a fila que compõe o número. */
export function LinhaResolver({ numero, texto, apoio, href, unidade }: { numero: number; texto: string; apoio?: string; href?: string; unidade: string }) {
  const corpo = (
    <>
      <span className={styles.resolverNum} aria-label={`${numero} ${unidade}`}>{numero}</span>
      <span className={styles.resolverTexto}>{texto}{apoio ? <span className={styles.resolverApoio}>{apoio}</span> : null}</span>
    </>
  );
  return (
    <li>
      {href ? <Link href={href} className={styles.resolverItem}>{corpo}<Icone nome="direita" className={styles.seta} /></Link> : <div className={styles.resolverItem}>{corpo}</div>}
    </li>
  );
}
