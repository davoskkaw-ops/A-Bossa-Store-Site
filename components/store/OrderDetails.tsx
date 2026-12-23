// Resumo de um pedido do próprio cliente: itens, totais, entrega, andamento e histórico. Somente leitura.
import { formatBRL } from '@/lib/domain/money';
import type { OrderView } from './data';
import styles from './store.module.css';

const TZ = 'America/Recife';

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OrderDetails({ order }: { order: OrderView }) {
  const a = order.address;
  return (
    <div className={styles.orderDetails}>
      <section aria-labelledby="itens-pedido">
        <h2 id="itens-pedido" className="h3">
          Itens
        </h2>
        <ul className={styles.miniList}>
          {order.items.map((i, idx) => (
            <li key={`${i.name}-${idx}`}>
              <span>
                {i.qty}× {i.name}
                {i.optionsLabel ? ` (${i.optionsLabel})` : ''}
              </span>
              <span>{formatBRL(i.unitPriceCents * i.qty)}</span>
            </li>
          ))}
        </ul>
        <dl className={styles.totals}>
          <div>
            <dt>Subtotal</dt>
            <dd>{formatBRL(order.subtotalCents)}</dd>
          </div>
          {order.discountCents > 0 ? (
            <div>
              <dt>Desconto</dt>
              <dd>−{formatBRL(order.discountCents)}</dd>
            </div>
          ) : null}
          <div>
            <dt>Entrega</dt>
            <dd>{formatBRL(order.shippingCents)}</dd>
          </div>
          <div className={styles.grandTotal}>
            <dt>Total</dt>
            <dd>{formatBRL(order.totalCents)}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="entrega-pedido">
        <h2 id="entrega-pedido" className="h3">
          Entrega
        </h2>
        <p>
          {a.street}, {a.number}
          {a.complement ? `, ${a.complement}` : ''} · {a.district}
          <br />
          {a.city}/{a.uf} · CEP {a.cep.slice(0, 5)}-{a.cep.slice(5)}
        </p>
        <p className="hint">{order.shippingLabel}. Prazo confirmado após a aprovação do pagamento.</p>
        {order.trackingCode ? (
          <p>
            Código de rastreio: <strong>{order.trackingCode}</strong>
          </p>
        ) : (
          <p className="hint">Código de rastreio: ainda não disponível.</p>
        )}
      </section>

      <section aria-labelledby="historico-pedido">
        <h2 id="historico-pedido" className="h3">
          Histórico
        </h2>
        <ol className={styles.timeline}>
          {order.events.map((e, idx) => (
            <li key={`${e.at}-${idx}`}>
              <time dateTime={e.at}>{formatDateTime(e.at)}</time> · {e.text}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
