import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { formatBRL } from '@/lib/domain/money';
import { saiuParaEntrega } from '@/lib/domain/shipping';
import { focoDaMiniatura, PROPORCAO_MINIATURA } from '@/components/cart/miniatura';
import { loadOwnOrders } from '@/components/store/data';
import { formatDateTime } from '@/components/store/OrderDetails';
import { FotoPeca } from '@/components/ui/FotoPeca';
import styles from '@/components/store/conta.module.css';
import { situacaoDoPedido } from '../situacao';

export const metadata: Metadata = { title: 'Meus pedidos', robots: { index: false, follow: false } };

export default async function PedidosPage() {
  const user = await requireUser('/conta/pedidos');
  const orders = await loadOwnOrders(user.id);
  const agora = new Date();

  return (
    <>
      <h1 className={`h1 ${styles.titulo}`}>Meus pedidos</h1>
      {orders.length === 0 ? (
        <div className={styles.vazio}>
          <p>Você ainda não fez pedidos. Quando fizer, o andamento e o rastreio aparecem aqui.</p>
          <Link href="/novidades" className="btn btn--primary">
            Ver novidades
          </Link>
        </div>
      ) : (
        <ul className={styles.lista} role="list">
          {orders.map((o) => {
            const situacao = situacaoDoPedido(o, agora);
            const visiveis = o.items.slice(0, 2);
            const resto = o.items.length - visiveis.length;
            const pecas = o.items.map((i) => i.name).join(', ');
            return (
              <li key={o.id} className={styles.linhaPedido}>
                <div className={styles.linhaDados}>
                  <h2 className={styles.linhaNumero}>Pedido #{o.number}</h2>
                  <p className={styles.data}>
                    <time dateTime={o.createdAt}>{formatDateTime(o.createdAt)}</time>
                  </p>
                  <p className={styles.data}>{pecas}</p>
                </div>
                <p className={styles.linhaTotal}>{formatBRL(o.totalCents)}</p>
                <div className={styles.miniaturas}>
                  {visiveis.map((i, idx) => (
                    <FotoPeca
                      key={`${i.name}-${idx}`}
                      src={i.src}
                      foco={focoDaMiniatura(i.src)}
                      alt=""
                      proporcao={PROPORCAO_MINIATURA}
                      sizes="76px"
                      className={styles.mini}
                    />
                  ))}
                  {resto > 0 ? <span aria-hidden="true">+{resto}</span> : null}
                </div>
                <dl className={styles.situacao}>
                  <div>
                    <dt>Pagamento</dt>
                    <dd data-tom={situacao.pagamento.tom}>{situacao.pagamento.texto}</dd>
                  </div>
                  <div>
                    <dt>Entrega</dt>
                    <dd data-tom={situacao.entrega.tom}>{saiuParaEntrega(o) ? 'Saiu para entrega' : situacao.entrega.texto}</dd>
                  </div>
                </dl>
                <Link href={`/conta/pedidos/${o.id}`} className={`${styles.link} ${styles.linhaAcao}`}>
                  Ver pedido<span className="sr-only"> #{o.number}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
