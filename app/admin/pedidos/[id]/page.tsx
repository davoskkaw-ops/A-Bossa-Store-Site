import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { canCancel, canStartFulfillment, canTransitionFulfillment } from '@/lib/domain/orders';
import { canMarkShipped } from '@/lib/domain/packing';
import { estaNaFilaExpedicao } from '@/lib/services/fulfillment';
import { Aviso, BadgeExpedicao, BadgePagamento, fotoDoItem, PageHead, Peca, Voltar } from '@/components/admin/ui';
import { dataHora, reais } from '@/components/admin/format';
import { OrderActions } from '@/components/admin/OrderActions';
import { ProtocoloTroca } from '@/components/admin/ProtocoloTroca';
import { LinkDoAnexo } from '@/components/ui/LinkDoAnexo';
import styles from '@/app/admin/admin.module.css';
import { TEMAS_ATENDIMENTO } from '@/lib/domain/atendimento';
import { PAYMENT_LABEL } from '@/lib/domain/orders';
import { restanteADevolver, totalDevolvido } from '@/lib/domain/reembolso';
import { SITUACAO_DO_EMAIL } from '@/lib/services/emails-pedido';
import { dividirEmParcelas, textoDaParcela } from '@/lib/domain/parcelas';

export const metadata = { title: 'Pedido' };

const METODO = { pix: 'Pix', cartao: 'Cartão de crédito' } as const;

export default async function PedidoDetalhe({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ volta?: string }> }) {
  const volta = new URLSearchParams(String((await searchParams).volta ?? '')).toString();
  const { id } = await params;
  const usuario = await requireRole(['gestao', 'expedicao'], `/admin/pedidos/${id}`);
  const podeGestao = usuario.roles.includes('gestao');

  const comunicacao = await read((s) => ({
    itens: s.orders.find((o) => o.id === id)?.items ?? [],
    mensagens: s.messages.filter((m) => m.orderId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    trocas: s.exchanges.filter((t) => t.orderId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    emails: (podeGestao ? s.orderEmails ?? [] : [])
      .filter((m) => m.orderId === id)
      .map((m) => ({ id: m.id, assunto: m.subject, situacao: SITUACAO_DO_EMAIL[m.status], em: m.createdAt })),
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
      items: o.items.map((i) => ({ src: fotoDoItem(s.products, i), name: i.name, sku: i.sku, optionsLabel: i.optionsLabel, qty: i.qty, unitPriceCents: i.unitPriceCents })),
      subtotalCents: o.subtotalCents,
      discountCents: o.discountCents,
      shippingCents: o.shippingCents,
      totalCents: o.totalCents,
      devolvidoCents: totalDevolvido(o),
      restanteCents: restanteADevolver(o),
      couponCode: o.couponCode,
      method: o.payment.method,
      parcelas: o.payment.installments,
      payment: o.payment.status,
      conciliacao: o.reconciliationNeeded,
      address: o.address,
      retirada: o.pickup?.instructions,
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
        inicio: { ok: inicio.ok && canTransitionFulfillment(o.fulfillment, 'em_separacao'), reason: inicio.reason },
        podeCancelar: o.payment.status !== 'aprovado' && canCancel(o),
        motivoCancelar:
          o.payment.status === 'aprovado'
            ? 'Pedido pago não se cancela. Registre o estorno abaixo, pelo fluxo de pagamento.'
            : 'Este pedido não pode mais ser cancelado.',
        retirada: o.pickup
          ? {
              disponivel: o.fulfillment === 'embalado' && o.packing.released,
              aviso:
                o.fulfillment === 'entregue'
                  ? 'Retirada registrada.'
                  : o.fulfillment === 'cancelado'
                    ? 'Pedido encerrado: não há retirada.'
                    : o.fulfillment === 'enviado'
                      ? 'O cliente já vê o pedido como disponível.'
                      : 'Libere a expedição antes de marcar como disponível. Veja o registro de expedição.',
            }
          : undefined,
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
      <Voltar href={`/admin/pedidos${volta ? `?${volta}` : ''}`}>Pedidos</Voltar>
      <PageHead titulo={`Pedido #${v.number}`} texto={`${v.customerName}, criado em ${dataHora(v.createdAt)}`}>
        <BadgePagamento status={v.payment} conciliacao={v.conciliacao} />
        <BadgeExpedicao status={v.fulfillment} retirada={!!v.retirada} />
      </PageHead>

      {v.conciliacao ? (
        <Aviso titulo="Em conciliação">O pagamento chegou fora do prazo ou com valor diferente. A separação fica parada até a decisão.</Aviso>
      ) : null}

      <div className={styles.grid2}>
        <div>
          <section aria-labelledby="itens-titulo" className={styles.secao} style={{ marginTop: 0 }}>
            <h2 id="itens-titulo">Itens</h2>
            <table className={styles.tabela}>
              <thead>
                <tr>
                  <th scope="col">Produto</th>
                  <th scope="col">Código</th>
                  <th scope="col" className="num">Quantidade</th>
                  {podeGestao ? <th scope="col" className="num">Valor</th> : null}
                </tr>
              </thead>
              <tbody>
                {v.items.map((i) => (
                  <tr key={i.sku}>
                    <td><Peca src={i.src} nome={i.name}>{i.optionsLabel}</Peca></td>
                    <td data-rotulo="Código">{i.sku}</td>
                    <td className="num" data-rotulo="Quantidade">{i.qty}</td>
                    {podeGestao ? <td className="num" data-rotulo="Valor">{reais(i.unitPriceCents * i.qty)}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {podeGestao ? (
            <section className={styles.secao} aria-labelledby="pagamento-titulo">
              <h2 id="pagamento-titulo">Pagamento</h2>
              <dl className={styles.kv}>
                <dt>Forma</dt><dd>{METODO[v.method]}{v.parcelas && v.parcelas > 1 ? `, ${textoDaParcela(dividirEmParcelas(v.totalCents, v.parcelas))}` : ''}</dd>
                <dt>Situação</dt><dd>{PAYMENT_LABEL[v.payment]}</dd>
                <dt>Subtotal</dt><dd>{reais(v.subtotalCents)}</dd>
                <dt>Descontos{v.couponCode ? ` (cupom ${v.couponCode})` : ''}</dt><dd>{v.discountCents ? `- ${reais(v.discountCents)}` : reais(0)}</dd>
                <dt>Entrega</dt><dd>{reais(v.shippingCents)}</dd>
                <dt>Total</dt><dd><strong style={{ fontWeight: 500, fontSize: 18 }}>{reais(v.totalCents)}</strong></dd>
                {v.devolvidoCents > 0 ? <><dt>Devolvido ao cliente</dt><dd>{reais(v.devolvidoCents)}</dd></> : null}
              </dl>
            </section>
          ) : null}

          <section className={styles.secao} aria-labelledby="entrega-titulo">
            <h2 id="entrega-titulo">Entrega</h2>
            {v.retirada ? (
              <>
                <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{v.retirada}</p>
                <dl className={styles.kv}>
                  <dt>Forma de receber</dt><dd>{v.shippingLabel}</dd>
                </dl>
              </>
            ) : (
              <>
                <p style={{ margin: 0 }}>
                  {v.address.street}, {v.address.number}{v.address.complement ? `, ${v.address.complement}` : ''}<br />
                  {v.address.district}, {v.address.city}/{v.address.uf}, CEP {v.address.cep}
                </p>
                <dl className={styles.kv}>
                  <dt>Forma de envio</dt><dd>{v.shippingLabel}</dd>
                  <dt>Código de rastreio</dt><dd>{v.trackingCode ?? 'ainda não informado'}</dd>
                  {v.needsProtection ? <><dt>Embalagem</dt><dd>exige proteção</dd></> : null}
                </dl>
              </>
            )}
          </section>

          <section className={styles.secao} aria-labelledby="comunicacao-titulo">
            <h2 id="comunicacao-titulo">Comunicação e trocas</h2>
            {comunicacao.mensagens.length === 0 && comunicacao.trocas.length === 0 ? (
              <p style={{ margin: 0 }}>Nenhuma mensagem, troca ou devolução neste pedido.</p>
            ) : null}
            {comunicacao.mensagens.length > 0 ? (
              <ul className={styles.history} aria-label="Mensagens do cliente">
                {comunicacao.mensagens.map((m) => (
                  <li key={m.id}>
                    <time dateTime={m.createdAt}>{dataHora(m.createdAt)}, {m.customerName}</time>
                    {TEMAS_ATENDIMENTO[m.tema]}: {m.body}
                    {m.attachment ? <span className={styles.sub}>Anexo: {podeGestao ? <LinkDoAnexo anexo={m.attachment} className={styles.linkAcao} /> : m.attachment.name}</span> : null}
                    <span className={styles.sub}>{m.reply ? `Resposta de ${m.reply.by} em ${dataHora(m.reply.at)}: ${m.reply.text}` : 'Sem resposta'}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {comunicacao.trocas.length > 0 ? (
              <ul className={styles.lista} aria-label="Trocas e devoluções do pedido">
                {comunicacao.trocas.map((t) => (
                  <li key={t.id} className={styles.mensagem}>
                    <ProtocoloTroca protocolo={t} item={comunicacao.itens.find((i) => i.sku === t.sku)} podeGestao={podeGestao} />
                  </li>
                ))}
              </ul>
            ) : null}
            {comunicacao.emails.length > 0 ? (
              <ul className={styles.history} aria-label="E-mails preparados para o cliente">
                {comunicacao.emails.map((m) => (
                  <li key={m.id}>
                    <time dateTime={m.em}>{dataHora(m.em)}, e-mail para o cliente</time>
                    <Link href={`/admin/configuracoes/emails?mensagem=${encodeURIComponent(m.id)}#previa`} className={styles.link}>{m.assunto}</Link>
                    <span className={styles.sub}>{m.situacao}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className={styles.secao} aria-labelledby="historico-titulo">
            <h2 id="historico-titulo">Histórico</h2>
            <ol className={styles.history}>
              {v.events.map((e, idx) => (
                <li key={`${e.at}-${idx}`}><time dateTime={e.at}>{dataHora(e.at)}, {e.actor}</time>{e.text}</li>
              ))}
            </ol>
          </section>
        </div>

        <section className={styles.quadro} aria-labelledby="acoes-titulo">
          <h2 id="acoes-titulo" style={{ marginBottom: 18 }}>Ações</h2>
          <OrderActions
            orderId={v.id}
            podeGestao={podeGestao}
            aDevolverCents={v.payment === 'aprovado' ? v.restanteCents : 0}
            inicio={v.acoes.inicio}
            podeCancelar={v.acoes.podeCancelar}
            motivoCancelar={v.acoes.motivoCancelar}
            envio={v.acoes.envio}
            retirada={v.acoes.retirada}
            podeEntregar={v.acoes.podeEntregar}
            trackingCode={v.trackingCode}
            naFila={v.naFila}
            emConciliacao={v.conciliacao}
          />
          <p className={styles.nota}>Cada ação registra quem fez e o horário.</p>
        </section>
      </div>
    </>
  );
}
