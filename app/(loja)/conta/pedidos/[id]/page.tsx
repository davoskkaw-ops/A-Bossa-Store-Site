import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { loadOwnOrder } from '@/components/store/data';
import { OrderDetails, formatDateTime } from '@/components/store/OrderDetails';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = { title: 'Detalhes do pedido', robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;

export default async function PedidoDetalhePage({ params }: { params: Params }) {
  const { id } = await params;
  const user = await requireUser(`/conta/pedidos/${id}`);
  // Só o próprio cliente vê o pedido. Para outro id, responde como não encontrado.
  const order = await loadOwnOrder(user.id, id);
  if (!order) notFound();

  return (
    <div className={styles.stack}>
      <p className="eyebrow">
        <Link href="/conta/pedidos">Meus pedidos</Link> · #{order.number}
      </p>
      <h1 className="h2">Pedido #{order.number}</h1>
      <p className="muted">Realizado em {formatDateTime(order.createdAt)}.</p>
      <p>
        <span className="badge">Pagamento: {order.paymentLabel}</span>{' '}
        <span className="badge">Expedição: {order.fulfillmentLabel}</span>
      </p>
      {order.paymentStatus === 'pendente' && order.paymentMethod === 'pix' ? (
        <p className="notice" role="status">
          Pagamento pendente. Para ver o código Pix, abra a <Link href={`/pedido/${order.id}`}>página do pedido</Link>.
        </p>
      ) : null}

      <OrderDetails order={order} />

      <section aria-labelledby="ajuda-pedido" className="panel">
        <h2 id="ajuda-pedido" className="h3">
          Precisa de ajuda?
        </h2>
        <p>
          Trocas e devoluções seguem as regras publicadas. Para dúvidas sobre este pedido, fale com o atendimento.
        </p>
        <div className="row">
          <Link href="/politicas/trocas" className="btn btn--small">
            Trocas e devoluções
          </Link>
          <Link href="/ajuda" className="btn btn--small btn--ghost">
            Atendimento
          </Link>
        </div>
      </section>
    </div>
  );
}
