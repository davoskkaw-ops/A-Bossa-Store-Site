import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { formatBRL } from '@/lib/domain/money';
import { canSimulatePayment } from '@/lib/integrations/payment-preview';
import { CopyButton } from '@/components/store/CopyButton';
import { SimularPagamento } from '@/components/store/SimularPagamento';
import { loadOwnOrder } from '@/components/store/data';
import { OrderDetails, formatDateTime } from '@/components/store/OrderDetails';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = {
  title: 'Pedido',
  robots: { index: false, follow: false },
};

type Params = Promise<{ id: string }>;

export default async function PedidoPage({ params }: { params: Params }) {
  const { id } = await params;
  const user = await requireUser(`/pedido/${id}`);
  const order = await loadOwnOrder(user.id, id);
  if (!order) notFound();

  const pixExpired = !!order.pixExpiresAt && new Date(order.pixExpiresAt).getTime() < Date.now();
  const showPix = order.paymentMethod === 'pix' && order.paymentStatus === 'pendente' && !!order.pixCopyPaste;

  return (
    <section className="section container" aria-labelledby="pedido-titulo">
      <p className="eyebrow">Pedido</p>
      <h1 id="pedido-titulo" className="h1">
        Pedido #{order.number}
      </h1>
      <p className="muted">Realizado em {formatDateTime(order.createdAt)}.</p>

      <dl className={styles.statusGrid} aria-label="Situação do pedido">
        <div>
          <dt>Pagamento</dt>
          <dd>
            <span className={order.paymentStatus === 'aprovado' ? 'badge badge--ok' : 'badge'}>{order.paymentLabel}</span>
          </dd>
        </div>
        <div>
          <dt>Expedição</dt>
          <dd>
            <span className="badge">{order.fulfillmentLabel}</span>
          </dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd className="price">{formatBRL(order.totalCents)}</dd>
        </div>
      </dl>

      {showPix ? (
        <section className={styles.pixBox} aria-labelledby="pix-titulo">
          <h2 id="pix-titulo" className="h3">
            Pague com Pix
          </h2>
          {pixExpired ? (
            <p className="notice notice--alerta" role="status">
              Este Pix venceu. Seus dados de entrega e a sacola foram mantidos; para pagar de novo, refaça a compra pela sacola.
            </p>
          ) : (
            <>
              <p>
                Copie o código abaixo no app do seu banco, na opção Pix Copia e Cola.
                {order.pixExpiresAt ? ` Válido até ${formatDateTime(order.pixExpiresAt)}.` : ''}
              </p>
              <label htmlFor="pix-codigo" className="label">
                Pix Copia e Cola
              </label>
              <textarea id="pix-codigo" className="textarea" readOnly rows={3} value={order.pixCopyPaste} />
              <CopyButton text={order.pixCopyPaste ?? ''} label="Copiar código Pix" />
            </>
          )}
          <p className="hint">A confirmação vem do servidor, depois da compensação do Pix. Esta página não libera o envio sozinha.</p>
        </section>
      ) : null}

      {order.paymentStatus === 'pendente' && canSimulatePayment(process.env) ? <SimularPagamento orderId={order.id} /> : null}

      {order.paymentMethod === 'cartao' && order.paymentStatus === 'pendente' ? (
        <p className="notice" role="status">
          Cartão: o processamento está em andamento. Acompanhe a situação nesta página.
        </p>
      ) : null}

      <div className={styles.orderLayout}>
        <OrderDetails order={order} />
      </div>

      <div className="row" style={{ marginTop: 32 }}>
        <Link href="/conta/pedidos" className="btn">
          Ver meus pedidos
        </Link>
        <Link href="/" className="btn btn--ghost">
          Continuar comprando
        </Link>
      </div>
    </section>
  );
}
