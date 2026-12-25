import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { Aviso, BadgeExpedicao, BadgePagamento, fotoDoItem, PageHead, Peca, Voltar } from '@/components/admin/ui';
import { dataHora, quemRegistrou, reais, telefone } from '@/components/admin/format';
import { OrderActions } from '@/components/admin/OrderActions';
import { FotosDaExpedicao } from '@/components/admin/FotosDaExpedicao';
import { ProtocoloTroca } from '@/components/admin/ProtocoloTroca';
import { LinkDoAnexo } from '@/components/ui/LinkDoAnexo';
import styles from '@/app/admin/admin.module.css';
import { faltaDevolver, opcoesDaPeca, TEMAS_ATENDIMENTO } from '@/lib/domain/atendimento';
import { contestacaoAberta, devolvivelAgora, expedicaoRetida, RESULTADO_CONTESTACAO } from '@/lib/domain/contestacao';
import { enderecoDeVolta } from '@/lib/domain/listas';
import { PAYMENT_LABEL, recusaDaAcao, RETIDA } from '@/lib/domain/orders';
import { diaLocal } from '@/lib/services/admin-catalog';
import { recebimentoEmAberto, valorPago } from '@/lib/domain/recebimento';
import { restanteADevolver, totalDevolvido } from '@/lib/domain/reembolso';
import { pecaSaiu } from '@/lib/domain/retirada';
import { exigeRastreio } from '@/lib/domain/shipping';
import { acessosDoPedido, fotosDoPedido } from '@/lib/domain/fotos-expedicao';
import { SITUACAO_DO_EMAIL } from '@/lib/services/emails-pedido';
import { historicoDoPedido, protocoloPorPapel, semValores } from '@/lib/services/historico';
import { dividirEmParcelas, textoDaParcela } from '@/lib/domain/parcelas';

export const metadata = { title: 'Pedido' };

const METODO = { pix: 'Pix', cartao: 'Cartão de crédito' } as const;

export default async function PedidoDetalhe({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ volta?: string }> }) {
  const { volta } = await searchParams;
  const { id } = await params;
  const usuario = await requireRole(['gestao', 'expedicao'], `/admin/pedidos/${id}`);
  const podeGestao = usuario.roles.includes('gestao');

  const comunicacao = await read((s) => ({
    itens: s.orders.find((o) => o.id === id)?.items ?? [],
    mensagens: s.messages
      .filter((m) => m.orderId === id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((m) => (podeGestao ? m : { ...m, body: semValores(m.body), reply: m.reply && { ...m.reply, text: semValores(m.reply.text) } })),
    trocas: s.exchanges
      .filter((t) => t.orderId === id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((t, _i, todas) => {
        const pedido = s.orders.find((o) => o.id === id);
        // Quanto falta registrar em Ações para a devolução poder ser concluída: só a gestão trata de dinheiro.
        const opcoes = podeGestao ? opcoesDaPeca(s.products, pedido?.items.find((i) => i.sku === t.sku)?.productId) : [];
        return { t: protocoloPorPapel(t, podeGestao), opcoes, falta: podeGestao && pedido ? faltaDevolver(pedido, t, todas) : undefined };
      }),
    emails: (podeGestao ? s.orderEmails ?? [] : [])
      .filter((m) => m.orderId === id)
      .map((m) => ({ id: m.id, assunto: m.subject, situacao: SITUACAO_DO_EMAIL[m.status], em: m.createdAt })),
  }));
  const v = await read((s) => {
    const o = s.orders.find((x) => x.id === id);
    if (!o) return null;
    const aberta = contestacaoAberta(o);
    const recebido = recebimentoEmAberto(o);
    return {
      id: o.id,
      number: o.number,
      customerName: o.customerName,
      telefone: o.customerPhone,
      email: s.users.find((u) => u.id === o.customerId)?.email,
      createdAt: o.createdAt,
      items: o.items.map((i) => ({ src: fotoDoItem(s.products, i), name: i.name, sku: i.sku, optionsLabel: i.optionsLabel, qty: i.qty, unitPriceCents: i.unitPriceCents })),
      subtotalCents: o.subtotalCents,
      discountCents: o.discountCents,
      shippingCents: o.shippingCents,
      totalCents: o.totalCents,
      devolvidoCents: totalDevolvido(o),
      recebidoCents: o.received ? valorPago(o) : undefined,
      descontoDaLojaCents: o.storeDiscountCents,
      emConferencia: !!recebido,
      cobrancaAberta: podeGestao && !!o.chargeToClose,
      contestacoes: podeGestao ? o.disputes ?? [] : [],
      retida: expedicaoRetida(o),
      fotos: podeGestao ? fotosDoPedido(o) : [],
      acessos: podeGestao ? acessosDoPedido(s, o) : [],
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
      comRastreio: !!o.trackingCode || exigeRastreio(o),
      needsProtection: o.needsProtection,
      events: historicoDoPedido(o, podeGestao).reverse(),
      acoes: {
        recusa: {
          iniciar: recusaDaAcao(o, 'iniciar'),
          enviar: recusaDaAcao(o, 'enviar'),
          disponivel: recusaDaAcao(o, 'disponivel'),
          entregar: recusaDaAcao(o, 'entregar'),
          cancelar: recusaDaAcao(o, 'cancelar'),
        },
        emVolumes: !!o.packages?.length,
        emSeparacao: o.fulfillment === 'em_separacao',
        estorno: o.payment.status === 'estornado' ? { em: o.refunds?.at(-1)?.at, por: o.refunds?.at(-1)?.actor, ...(podeGestao ? { ref: o.estornoRef } : {}) } : undefined,
        podeEstornarConciliacao: !pecaSaiu(o),
        // Fora da gestão o campo nem vai para o navegador.
        ...(podeGestao ? { aDevolverCents: o.payment.status === 'aprovado' ? devolvivelAgora(o) : 0 } : {}),
        valorDiferente: podeGestao && recebido ? { totalCents: o.totalCents, recebidoCents: recebido.amountCents } : undefined,
        contestacao: podeGestao
          ? {
              aberta: aberta && { id: aberta.id, valorCents: aberta.amountCents },
              retida: expedicaoRetida(o),
              contestavelCents: o.payment.status === 'aprovado' ? restanteADevolver(o) : 0,
              hoje: diaLocal(new Date()),
            }
          : undefined,
      },
    };
  });
  if (!v) notFound();

  return (
    <>
      <Voltar href={enderecoDeVolta('/admin/pedidos', volta)}>Pedidos</Voltar>
      <PageHead titulo={`Pedido #${v.number}`} texto={`${v.customerName}, criado em ${dataHora(v.createdAt)}`}>
        <BadgePagamento status={v.payment} conciliacao={v.conciliacao} contestacao={v.contestacoes.some((d) => !d.closed)} />
        <BadgeExpedicao status={v.fulfillment} retirada={!!v.retirada} />
      </PageHead>

      {v.conciliacao && v.acoes.estorno ? (
        <Aviso titulo="Em conciliação">O pagamento foi estornado, e ainda há outro valor deste pedido para conferir{podeGestao ? ', em Ações' : ' pela gestão'}.</Aviso>
      ) : v.conciliacao ? (
        <Aviso titulo="Em conciliação">{v.emConferencia ? 'O pagamento chegou com valor diferente do total.' : 'O pagamento precisa de conferência.'} A separação fica parada até a decisão{podeGestao ? '' : ' da gestão'}.</Aviso>
      ) : null}

      {v.cobrancaAberta ? (
        <Aviso titulo="Cobrança ainda aberta">O provedor não confirmou o encerramento da cobrança deste pedido cancelado, e ela ainda pode ser paga. Encerre a cobrança no painel do provedor. Se ela for paga, o pedido volta para a conciliação.</Aviso>
      ) : null}

      {v.retida ? <Aviso titulo="Expedição retida">{podeGestao ? 'A cobrança está em contestação. Para seguir antes do resultado, use Liberar mesmo assim, em Ações.' : RETIDA}</Aviso> : null}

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
                <dt>Situação</dt><dd>{v.emConferencia ? 'Recebido com valor diferente' : PAYMENT_LABEL[v.payment]}</dd>
                <dt>Subtotal</dt><dd>{reais(v.subtotalCents)}</dd>
                <dt>Descontos{v.couponCode ? ` (cupom ${v.couponCode})` : ''}</dt><dd>{v.discountCents ? `- ${reais(v.discountCents)}` : reais(0)}</dd>
                {v.descontoDaLojaCents ? <><dt>Desconto dado pela loja, já incluído</dt><dd>{reais(v.descontoDaLojaCents)}</dd></> : null}
                <dt>Entrega</dt><dd>{reais(v.shippingCents)}</dd>
                <dt>Total</dt><dd><strong style={{ fontWeight: 500, fontSize: 18 }}>{reais(v.totalCents)}</strong></dd>
                {v.recebidoCents !== undefined ? <><dt>Valor recebido</dt><dd>{reais(v.recebidoCents)}</dd></> : null}
                {v.devolvidoCents > 0 ? <><dt>Devolvido ao cliente</dt><dd>{reais(v.devolvidoCents)}</dd></> : null}
              </dl>
            </section>
          ) : null}

          {v.contestacoes.length > 0 ? (
            <section className={styles.secao} aria-labelledby="contestacao-titulo">
              <h2 id="contestacao-titulo">Contestação da cobrança</h2>
              <ul className={styles.history}>
                {v.contestacoes.map((d) => (
                  <li key={d.id}>
                    <time dateTime={d.openedAt}>{dataHora(d.openedAt)}, {quemRegistrou(d.openedBy)}</time>
                    {reais(d.amountCents)}, avisada pelo provedor em {d.notifiedOn.split('-').reverse().join('/')}. Motivo: {d.reason}
                    {d.release ? <span className={styles.sub}>Expedição liberada por {d.release.by} em {dataHora(d.release.at)}. Motivo: {d.release.reason}</span> : null}
                    <span className={styles.sub}>
                      {d.closed ? `${RESULTADO_CONTESTACAO[d.closed.result]}. Encerrada por ${d.closed.by} em ${dataHora(d.closed.at)}. Observação: ${d.closed.note}` : 'Aberta, à espera do resultado'}
                    </span>
                  </li>
                ))}
              </ul>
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
                  {v.comRastreio ? <><dt>Código de rastreio</dt><dd>{v.trackingCode ?? 'ainda não informado'}</dd></> : null}
                  {v.needsProtection ? <><dt>Embalagem</dt><dd>exige proteção</dd></> : null}
                </dl>
              </>
            )}
            {/* Quem combina a entrega ou a retirada precisa falar com o cliente. */}
            <dl className={styles.kv}>
              <dt style={{ alignSelf: 'center' }}>Telefone do cliente</dt>
              <dd>{v.telefone ? <a href={`tel:+55${v.telefone}`} className={styles.linkAcao}>{telefone(v.telefone)}</a> : 'não informado'}</dd>
              <dt style={{ alignSelf: 'center' }}>E-mail do cliente</dt>
              <dd>{v.email ? <a href={`mailto:${v.email}`} className={styles.linkAcao} style={{ overflowWrap: 'anywhere' }}>{v.email}</a> : 'não informado'}</dd>
            </dl>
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
                {comunicacao.trocas.map(({ t, falta, opcoes }) => (
                  <li key={t.id} className={styles.mensagem}>
                    <ProtocoloTroca protocolo={t} item={comunicacao.itens.find((i) => i.sku === t.sku)} faltaCents={falta} opcoes={opcoes} podeGestao={podeGestao} />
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

          {v.fotos.length > 0 || v.acessos.length > 0 ? <FotosDaExpedicao orderId={v.id} fotos={v.fotos} acessos={v.acessos} /> : null}

          <section className={styles.secao} aria-labelledby="historico-titulo">
            <h2 id="historico-titulo">Histórico</h2>
            <ol className={styles.history}>
              {v.events.map((e, idx) => (
                <li key={`${e.at}-${idx}`}><time dateTime={e.at}>{dataHora(e.at)}, {quemRegistrou(e.actor)}</time>{e.text}</li>
              ))}
            </ol>
          </section>
        </div>

        <section className={styles.quadro} aria-labelledby="acoes-titulo">
          <h2 id="acoes-titulo" style={{ marginBottom: 18 }}>Ações</h2>
          <OrderActions
            orderId={v.id}
            podeGestao={podeGestao}
            {...v.acoes}
            retirada={!!v.retirada}
            trackingCode={v.trackingCode}
            emConciliacao={v.conciliacao}
          />
          <p className={styles.nota}>Cada ação registra quem fez e o horário.</p>
        </section>
      </div>
    </>
  );
}
