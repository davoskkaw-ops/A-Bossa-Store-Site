import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { canStartFulfillment, canCancel } from '@/lib/domain/orders';
import { canMarkShipped } from '@/lib/domain/packing';
import { estaNaFilaExpedicao } from '@/lib/services/fulfillment';
import { BadgeExpedicao, BadgePagamento, PageHead } from '@/components/admin/ui';
import { dataHora, reais } from '@/components/admin/format';
import { OrderActions } from '@/components/admin/OrderActions';
import styles from '@/app/admin/admin.module.css';
import { PAYMENT_LABEL } from '@/lib/domain/orders';

export const metadata = { title: 'Pedido' };

const METODO = { pix: 'Pix', cartao: 'Cartão de crédito (Mercado Pago)' } as const;

export default async function PedidoDetalhe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const usuario = await requireRole(['gestao', 'expedicao'], `/admin/pedidos/${id}`);
  const podeGestao = usuario.roles.includes('gestao');

  const comunicacao = await read((s) => ({
    mensagens: s.messages.filter((m) => m.orderId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    trocas: s.exchanges.filter((t) => t.orderId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  }));
  const v = await read((s) => {
    const o = s.orders.find((x) => x.id === id);
    if (!o) return null;
    const inicio = canStartFulfillment(o);
    const envio = canMarkShipped({ ...o, trackingCode: o.trackingCode });
    return {
      id: o.id,
      number: o.number,
      customerName: o.customerName,
      createdAt: o.createdAt,
      items: o.items.map((i) => ({ name: i.name, sku: i.sku, optionsLabel: i.optionsLabel, qty: i.qty, unitPriceCents: i.unitPriceCents })),
      subtotalCents: o.subtotalCents,
      discountCents: o.discountCents,
      shippingCents: o.shippingCents,
      totalCents: o.totalCents,
      couponCode: o.couponCode,
      method: o.payment.method,
      payment: o.payment.status,
      conciliacao: o.reconciliationNeeded,
      address: o.address,
      shippingLabel: o.shippingLabel,
      fulfillment: o.fulfillment,
      trackingCode: o.trackingCode,
      needsProtection: o.needsProtection,
      naFila: estaNaFilaExpedicao(o),
      events: o.events
        .filter((e) => podeGestao || e.actor !== 'pagamento')
        .map((e) => ({ at: e.at, actor: e.actor, text: e.text }))
        .reverse(),
      acoes: {
        inicio: { ok: inicio.ok, reason: inicio.reason },
        podeCancelar: o.payment.status !== 'aprovado' && canCancel(o),
        motivoCancelar:
          o.payment.status === 'aprovado'
            ? 'Pedido pago não se cancela. Registre o estorno abaixo, pelo fluxo de pagamento.'
            : 'Este pedido não pode mais ser cancelado.',
        envio: envio.ok
          ? { ok: true as const }
          : { ok: false as const, reason: `${envio.reason ?? 'Não é possível marcar como enviado.'} Veja o registro de expedição.` },
        podeEntregar: o.fulfillment === 'enviado',
      },
    };
  });
  if (!v) notFound();

  return (
    <>
      <p style={{ margin: '0 0 8px' }}><Link href="/admin/pedidos">← Pedidos</Link></p>
      <PageHead titulo={`Pedido #${v.number}`} texto={`${v.customerName} · criado em ${dataHora(v.createdAt)}`}>
        <div className={styles.actions}>
          <BadgePagamento status={v.payment} conciliacao={v.conciliacao} />
          <BadgeExpedicao status={v.fulfillment} />
        </div>
      </PageHead>

      {v.conciliacao ? (
        <div className="notice notice--alerta" style={{ marginBottom: 16 }}>
          <strong>Em conciliação.</strong> O pagamento chegou fora do prazo ou com valor diferente. Não há separação até a conciliação.
        </div>
      ) : null}

      <div className={styles.grid2} style={{ alignItems: 'start' }}>
        <div className={styles.stack}>
          <section className="panel" aria-labelledby="itens-titulo">
            <h2 id="itens-titulo" className="h3" style={{ fontSize: 22 }}>Itens</h2>
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Produto</th>
                    <th scope="col">SKU</th>
                    <th scope="col" className="num">Qtd.</th>
                    {podeGestao ? <th scope="col" className="num">Valor</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {v.items.map((i) => (
                    <tr key={i.sku}>
                      <td>{i.name}{i.optionsLabel ? <span className="muted" style={{ display: 'block', fontSize: 13 }}>{i.optionsLabel}</span> : null}</td>
                      <td>{i.sku}</td>
                      <td className="num">{i.qty}</td>
                      {podeGestao ? <td className="num">{reais(i.unitPriceCents * i.qty)}</td> : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {podeGestao ? (
            <section className="panel" aria-labelledby="pagamento-titulo">
              <h2 id="pagamento-titulo" className="h3" style={{ fontSize: 22 }}>Pagamento</h2>
              <dl className={styles.kv}>
                <dt>Forma</dt><dd>{METODO[v.method]}</dd>
                <dt>Situação</dt><dd>{PAYMENT_LABEL[v.payment]}</dd>
                <dt>Subtotal</dt><dd>{reais(v.subtotalCents)}</dd>
                <dt>Descontos{v.couponCode ? ` (cupom ${v.couponCode})` : ''}</dt><dd>- {reais(v.discountCents)}</dd>
                <dt>Entrega</dt><dd>{reais(v.shippingCents)}</dd>
                <dt>Total</dt><dd><strong>{reais(v.totalCents)}</strong></dd>
              </dl>
            </section>
          ) : null}

          <section className="panel" aria-labelledby="entrega-titulo">
            <h2 id="entrega-titulo" className="h3" style={{ fontSize: 22 }}>Entrega</h2>
            <p style={{ margin: '8px 0 0' }}>
              {v.address.street}, {v.address.number}{v.address.complement ? `, ${v.address.complement}` : ''}<br />
              {v.address.district} · {v.address.city}/{v.address.uf} · CEP {v.address.cep}
            </p>
            <p className="muted" style={{ margin: '8px 0 0' }}>{v.shippingLabel}</p>
            <p style={{ margin: '8px 0 0' }}>Código de rastreio: {v.trackingCode ?? 'ainda não informado'}</p>
            {v.needsProtection ? <p style={{ margin: '8px 0 0' }}>Exige embalagem de proteção.</p> : null}
          </section>

          <section className="panel" aria-labelledby="comunicacao-titulo">
            <h2 id="comunicacao-titulo" className="h3" style={{ fontSize: 22 }}>Comunicação e trocas</h2>
            {comunicacao.mensagens.length === 0 && comunicacao.trocas.length === 0 ? (
              <p className="muted">Nenhuma mensagem nem troca registrada neste pedido.</p>
            ) : null}
            {comunicacao.mensagens.length > 0 ? (
              <ul className={styles.history} style={{ marginTop: 8 }} aria-label="Mensagens do cliente">
                {comunicacao.mensagens.map((m) => (
                  <li key={m.id}>
                    <time dateTime={m.createdAt}>{dataHora(m.createdAt)} · {m.customerName}</time>
                    {m.tema}: {m.body}
                    {m.reply ? <> · Resposta de {m.reply.by} em {dataHora(m.reply.at)}: {m.reply.text}</> : <> · sem resposta</>}
                  </li>
                ))}
              </ul>
            ) : null}
            {comunicacao.trocas.length > 0 ? (
              <ul className={styles.history} style={{ marginTop: 8 }} aria-label="Trocas do pedido">
                {comunicacao.trocas.map((t) => (
                  <li key={t.id}>
                    <time dateTime={t.createdAt}>{dataHora(t.createdAt)}</time>
                    Troca {t.protocolo}: {t.qty}× {t.sku}. Situação: {t.status}. Motivo: {t.motivo}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="panel" aria-labelledby="historico-titulo">
            <h2 id="historico-titulo" className="h3" style={{ fontSize: 22 }}>Histórico</h2>
            <ol className={styles.history} style={{ marginTop: 8 }}>
              {v.events.map((e, idx) => (
                <li key={`${e.at}-${idx}`}>
                  <time dateTime={e.at}>{dataHora(e.at)} · {e.actor}</time>
                  {e.text}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <section className="panel" aria-labelledby="acoes-titulo">
          <h2 id="acoes-titulo" className="h3" style={{ fontSize: 22, marginBottom: 12 }}>Ações</h2>
          <OrderActions
            orderId={v.id}
            podeGestao={podeGestao}
            pagoAprovado={v.payment === 'aprovado'}
            inicio={v.acoes.inicio}
            podeCancelar={v.acoes.podeCancelar}
            motivoCancelar={v.acoes.motivoCancelar}
            envio={v.acoes.envio}
            podeEntregar={v.acoes.podeEntregar}
            trackingCode={v.trackingCode}
            naFila={v.naFila}
            emConciliacao={v.conciliacao}
          />
          <p className="muted" style={{ fontSize: 13, marginTop: 20 }}>
            Cada ação grava operador e horário no histórico e no registro de auditoria.
          </p>
        </section>
      </div>
    </>
  );
}
