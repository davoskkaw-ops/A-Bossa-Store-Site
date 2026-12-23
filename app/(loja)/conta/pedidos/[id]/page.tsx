import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { loadOwnOrder } from '@/components/store/data';
import { OrderDetails, formatDateTime } from '@/components/store/OrderDetails';
import { CancelOrderForm } from '@/components/store/CancelOrderForm';
import { ExchangeForm, type ItemTrocavel } from '@/components/store/ExchangeForm';
import { RebuyButton } from '@/components/store/RebuyButton';
import { pedidoDoCliente } from '@/lib/services/atendimento';
import { quantidadeTrocavel, SITUACOES_TROCA } from '@/lib/domain/atendimento';
import styles from '@/components/store/store.module.css';

const SITUACAO_TROCA: Record<string, string> = {
  solicitada: 'Solicitada',
  em_analise: 'Em análise',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
  concluida: 'Concluída',
};

export const metadata: Metadata = { title: 'Detalhes do pedido', robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;

export default async function PedidoDetalhePage({ params }: { params: Params }) {
  const { id } = await params;
  const user = await requireUser(`/conta/pedidos/${id}`);
  // Só o próprio cliente vê o pedido. Para outro id, responde como não encontrado.
  const order = await loadOwnOrder(user.id, id);
  if (!order) notFound();
  const own = await read((s) => {
    const o = pedidoDoCliente(s, user.id, id);
    if (!o) return null;
    const trocas = s.exchanges.filter((t) => t.orderId === o.id && t.userId === user.id);
    const trocaveis: ItemTrocavel[] = Array.from(new Set(o.items.map((i) => i.sku)))
      .map((sku) => ({
        sku,
        nome: o.items.find((i) => i.sku === sku)?.name ?? sku,
        maximo: quantidadeTrocavel(o, sku, trocas),
      }))
      .filter((i) => i.maximo > 0);
    return { trocas, trocaveis, fulfillment: o.fulfillment, pagoEAguardandoSeparacao: o.payment.status === 'aprovado' && o.fulfillment === 'a_separar' };
  });
  const podeCancelar = order.paymentStatus === 'pendente' && order.fulfillment === 'a_separar';
  const podeTrocar = !!own && SITUACOES_TROCA.includes(own.fulfillment) && own.trocaveis.length > 0;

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

      <RebuyButton orderId={order.id} />

      {own && own.trocas.length > 0 ? (
        <section aria-labelledby="trocas-pedido" className="panel">
          <h2 id="trocas-pedido" className="h3">
            Trocas deste pedido
          </h2>
          <ul className={styles.plainList}>
            {own.trocas.map((t) => (
              <li key={t.id}>
                <strong>{t.protocolo}</strong> · {t.qty}× {t.sku} · {SITUACAO_TROCA[t.status] ?? t.status}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div id="troca">
        {podeTrocar ? (
          <ExchangeForm orderId={order.id} itens={own!.trocaveis} />
        ) : (
          <p className="hint">
            Trocas: disponíveis depois da entrega, para os itens ainda não trocados.
          </p>
        )}
      </div>

      {podeCancelar ? (
        <CancelOrderForm orderId={order.id} />
      ) : order.isOpen && own?.pagoEAguardandoSeparacao ? (
        <p className="notice" role="status">
          Pedido pago. O cancelamento depende do estorno pelo pagamento, que ainda não está ligado nesta prévia. Fale
          com o <Link href="/ajuda">atendimento</Link>.
        </p>
      ) : null}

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
