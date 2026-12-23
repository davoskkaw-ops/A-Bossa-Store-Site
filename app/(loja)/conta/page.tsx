import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { formatBRL } from '@/lib/domain/money';
import { loadAccountAddresses, loadFavoriteIds, loadOwnOrders } from '@/components/store/data';
import { formatDateTime } from '@/components/store/OrderDetails';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = { title: 'Minha conta', robots: { index: false, follow: false } };

export default async function ContaPage() {
  const user = await requireUser('/conta');
  const [orders, favorites, addresses] = await Promise.all([
    loadOwnOrders(user.id),
    loadFavoriteIds(user.id),
    loadAccountAddresses(user.id),
  ]);
  const last = orders[0];

  return (
    <div className={styles.stack}>
      <h1 className="h2">Visão geral</h1>

      {last ? (
        <section className="panel" aria-labelledby="ultimo-pedido">
          <h2 id="ultimo-pedido" className="h3">
            Último pedido · #{last.number}
          </h2>
          <p className="muted">{formatDateTime(last.createdAt)}</p>
          <p>
            <span className="badge">{last.paymentLabel}</span> <span className="badge">{last.fulfillmentLabel}</span>
          </p>
          <p>
            {last.trackingCode ? (
              <>
                Rastreio: <strong>{last.trackingCode}</strong>
              </>
            ) : (
              <span className="hint">Código de rastreio ainda não disponível.</span>
            )}
          </p>
          <p className="price">Total {formatBRL(last.totalCents)}</p>
          <Link href={`/conta/pedidos/${last.id}`} className="btn btn--small">
            Ver detalhes
          </Link>
        </section>
      ) : (
        <div className="notice">
          <p>Você ainda não fez pedidos.</p>
          <Link href="/feminino" className="btn btn--small">
            Explorar o catálogo
          </Link>
        </div>
      )}

      <div className="kpis">
        <div className="kpi">
          <p className="kpi__value">{orders.length}</p>
          <p className="kpi__label">Pedidos</p>
        </div>
        <div className="kpi">
          <p className="kpi__value">{favorites.length}</p>
          <p className="kpi__label">Favoritos</p>
        </div>
        <div className="kpi">
          <p className="kpi__value">{addresses.length}</p>
          <p className="kpi__label">Endereços</p>
        </div>
      </div>
    </div>
  );
}
