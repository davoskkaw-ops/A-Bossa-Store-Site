import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { formatBRL } from '@/lib/domain/money';
import { loadOwnOrders } from '@/components/store/data';
import { formatDateTime } from '@/components/store/OrderDetails';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = { title: 'Meus pedidos', robots: { index: false, follow: false } };

export default async function PedidosPage() {
  const user = await requireUser('/conta/pedidos');
  const orders = await loadOwnOrders(user.id);

  return (
    <div className={styles.stack}>
      <h1 className="h2">Meus pedidos</h1>
      {orders.length === 0 ? (
        <div className="notice">
          <p>Você ainda não fez pedidos.</p>
        </div>
      ) : (
        <ul className={styles.orderList} role="list">
          {orders.map((o) => (
            <li key={o.id} className="panel">
              <div className="row row--between">
                <strong>Pedido #{o.number}</strong>
                <span className="muted">{formatDateTime(o.createdAt)}</span>
              </div>
              <p>
                <span className="badge">{o.paymentLabel}</span> <span className="badge">{o.fulfillmentLabel}</span>
              </p>
              <p className="price">{formatBRL(o.totalCents)}</p>
              <Link href={`/conta/pedidos/${o.id}`} className="btn btn--small">
                Ver pedido #{o.number}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
