// Resumo de um pedido do próprio cliente: itens com miniatura, totais, entrega e histórico. Somente leitura.
// OrderDetails é o conjunto completo (usado em Minha conta, sobre o marfim). A página do pedido monta as mesmas
// partes em duas colunas, com os itens e os totais na superfície "Seu pedido".
import Link from 'next/link';
import { focoDaMiniatura, PROPORCAO_MINIATURA, PROPORCAO_RESUMO, type Miniatura } from '@/components/cart/miniatura';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { formatBRL } from '@/lib/domain/money';
import { saiuParaEntrega } from '@/lib/domain/shipping';
import { dividirEmParcelas, textoDaParcela } from '@/lib/domain/parcelas';
import type { OrderView } from './data';
import s from './checkout.module.css';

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

function formatarCep(cep: string): string {
  const d = cep.replace(/\D/g, '');
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : cep;
}

/**
 * Lista dos itens com a foto da peça na cor comprada. Com `miniaturas` (uma por item, na mesma ordem), usa o quadro
 * deitado do resumo do checkout; sem elas, o quadro da sacola com a foto que veio no pedido.
 */
export function ItensDoPedido({ order, miniaturas }: { order: OrderView; miniaturas?: Miniatura[] }) {
  return (
    <ul className={s.itens} aria-label="Itens do pedido">
      {order.items.map((i, idx) => {
        const mini = miniaturas?.[idx];
        const src = mini?.src ?? i.src;
        return (
          <li key={`${i.name}-${idx}`} className={s.item}>
            <FotoPeca
              src={src}
              foco={mini?.src ? mini.foco : focoDaMiniatura(i.src)}
              alt=""
              proporcao={miniaturas ? PROPORCAO_RESUMO : PROPORCAO_MINIATURA}
              sizes="(min-width: 1447px) 136px, (min-width: 1022px) 9.4vw, 132px"
              className={s.itemFoto}
            />
            <div className={s.itemDados}>
              <p className={s.itemNome}>{i.slug ? <Link href={`/produto/${i.slug}`}>{i.name}</Link> : i.name}</p>
              {i.optionsLabel || i.qty > 1 ? (
                <p className={s.itemOpcoes}>
                  {[i.optionsLabel, i.qty > 1 ? `${i.qty} unidades` : ''].filter(Boolean).join(' · ')}
                </p>
              ) : null}
              <p className={s.itemPreco}>{formatBRL(i.unitPriceCents * i.qty)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function TotaisDoPedido({ order }: { order: OrderView }) {
  return (
    <>
      <dl className={s.linhasTotais}>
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
          <dt>Frete</dt>
          <dd>{order.retirada ? 'Sem frete' : order.shippingCents === 0 ? 'Grátis' : formatBRL(order.shippingCents)}</dd>
        </div>
      </dl>
      <dl className={s.total}>
        <dt>Total</dt>
        <dd>{formatBRL(order.totalCents)}</dd>
      </dl>
      {order.devolvidoCents > 0 ? (
        <dl className={s.linhasTotais}>
          <div>
            <dt>Já devolvido a você</dt>
            <dd>{formatBRL(order.devolvidoCents)}</dd>
          </div>
        </dl>
      ) : null}
      {order.parcelas && order.parcelas > 1 ? (
        <p className={s.pedidoNota}>No cartão, em {textoDaParcela(dividirEmParcelas(order.totalCents, order.parcelas))}.</p>
      ) : null}
    </>
  );
}

export function EntregaDoPedido({ order }: { order: OrderView }) {
  const a = order.address;
  if (order.retirada) {
    return (
      <section className={s.secao} aria-labelledby="entrega-pedido">
        <h2 id="entrega-pedido" className="h3">
          Retirada
        </h2>
        {order.fulfillment === 'cancelado' ? (
          <p className={s.suave}>Pedido encerrado: não há retirada.</p>
        ) : (
          <>
            <p className={s.instrucoes}>{order.retirada}</p>
            <p className={s.suave}>
              {order.fulfillment === 'entregue'
                ? 'Retirado.'
                : order.fulfillment === 'enviado'
                  ? 'Disponível para retirada.'
                  : 'Esta página mostra quando o pedido estiver disponível para retirada.'}
            </p>
          </>
        )}
      </section>
    );
  }
  return (
    <section className={s.secao} aria-labelledby="entrega-pedido">
      <h2 id="entrega-pedido" className="h3">
        Entrega
      </h2>
      <p>
        {a.street}, {a.number}
        {a.complement ? `, ${a.complement}` : ''} · {a.district}
        <br />
        {a.city}/{a.uf} · CEP {formatarCep(a.cep)}
      </p>
      {order.fulfillment === 'cancelado' ? (
        <p className={s.suave}>{order.shippingLabel}. Pedido encerrado: nada será enviado.</p>
      ) : (
        <>
          <p className={s.suave}>
            {order.shippingLabel}.{order.paymentStatus === 'pendente' ? ' Prazo confirmado após a aprovação do pagamento.' : ''}
          </p>
          {order.trackingCode ? (
            <p>
              Código de rastreio: <strong>{order.trackingCode}</strong>
            </p>
          ) : saiuParaEntrega(order) ? (
            <p>Seu pedido saiu para entrega.</p>
          ) : null}
        </>
      )}
    </section>
  );
}

export function HistoricoDoPedido({ order }: { order: OrderView }) {
  return (
    <section className={s.secao} aria-labelledby="historico-pedido">
      <h2 id="historico-pedido" className="h3">
        Histórico
      </h2>
      <ol className={s.historico}>
        {order.events.map((e, idx) => (
          <li key={`${e.at}-${idx}`}>
            <time dateTime={e.at}>{formatDateTime(e.at)}</time>
            <span>{e.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function OrderDetails({ order }: { order: OrderView }) {
  return (
    <div className={s.detalhes}>
      <section className={s.secao} aria-labelledby="itens-pedido">
        <h2 id="itens-pedido" className="h3">
          Itens
        </h2>
        <ItensDoPedido order={order} />
        <div className={s.detalhesTotais}>
          <TotaisDoPedido order={order} />
        </div>
      </section>
      <EntregaDoPedido order={order} />
      <HistoricoDoPedido order={order} />
    </div>
  );
}
