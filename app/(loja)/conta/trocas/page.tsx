import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { quantidadeTrocavel, SITUACAO_PROTOCOLO, SITUACOES_TROCA, TIPO_PROTOCOLO } from '@/lib/domain/atendimento';
import { focoDaMiniatura, PROPORCAO_MINIATURA } from '@/components/cart/miniatura';
import { DetalhesDoProtocolo } from '@/components/store/DetalhesDoProtocolo';
import { toOrderView } from '@/components/store/data';
import { FotoPeca } from '@/components/ui/FotoPeca';
import styles from '@/components/store/conta.module.css';
import { formatarDia, situacaoDoPedido } from '../situacao';

export const metadata: Metadata = { title: 'Trocas e devoluções', robots: { index: false, follow: false } };

// Protocolos e pedidos aptos para troca da própria conta. Nunca mostra trocas de outro cliente.
export default async function TrocasPage() {
  const user = await requireUser('/conta/trocas');
  const agora = new Date();
  const dados = await read((s) => {
    const meus = s.orders.filter((o) => o.customerId === user.id).sort((a, b) => b.number - a.number);
    return {
      trocas: s.exchanges
        .filter((t) => t.userId === user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((t) => {
          const pedido = meus.find((o) => o.id === t.orderId);
          const idx = pedido?.items.findIndex((i) => i.sku === t.sku) ?? -1;
          const item = pedido && idx >= 0 ? toOrderView(pedido, s.products).items[idx] : undefined;
          return { ...t, numero: pedido?.number, nome: item?.name ?? t.sku, src: item?.src };
        }),
      pedidos: meus.map((o) => toOrderView(o, s.products)),
      comPecaLivre: meus.filter((o) => o.items.some((i) => quantidadeTrocavel(o, i.sku, s.exchanges.filter((t) => t.orderId === o.id)) > 0)).map((o) => o.id),
    };
  });
  const aptos = dados.pedidos.filter((p) => SITUACOES_TROCA.includes(p.fulfillment) && dados.comPecaLivre.includes(p.id));
  const aCaminho = dados.pedidos.filter(
    (p) => !SITUACOES_TROCA.includes(p.fulfillment) && situacaoDoPedido(p, agora).etapas !== undefined,
  );

  return (
    <>
      <h1 className={`h1 ${styles.titulo}`}>Trocas e devoluções</h1>
      <p className={styles.apoio}>
        A troca ou a devolução parte da peça comprada, com motivo e protocolo. Veja as{' '}
        <Link href="/politicas/trocas">regras de troca e devolução</Link>.
      </p>

      <section aria-labelledby="trocas-abertas" className={styles.bloco}>
        <h2 id="trocas-abertas" className="h3">
          Seus protocolos
        </h2>
        {dados.trocas.length === 0 ? (
          <p className={styles.texto}>Você ainda não pediu troca nem devolução.</p>
        ) : (
          <ul className={styles.lista} aria-label="Protocolos de troca e devolução">
            {dados.trocas.map((t) => (
              <li key={t.id} className={styles.linhaDupla}>
                <div className={styles.troca}>
                  <FotoPeca src={t.src} foco={focoDaMiniatura(t.src)} alt="" proporcao={PROPORCAO_MINIATURA} sizes="76px" className={styles.mini} />
                  <div>
                    <span className={styles.protocolo}>
                      {TIPO_PROTOCOLO[t.kind ?? 'troca']}, protocolo {t.protocolo}
                    </span>
                    <p>
                      {t.nome}, {t.qty === 1 ? '1 unidade' : `${t.qty} unidades`}
                    </p>
                    <p className={styles.data}>
                      {t.numero ? (
                        <>
                          <Link href={`/conta/pedidos/${t.orderId}`}>Pedido #{t.numero}</Link>, pedida em {formatarDia(t.createdAt)}.{' '}
                        </>
                      ) : null}
                      Motivo: {t.motivo}
                    </p>
                    <DetalhesDoProtocolo protocolo={t} />
                  </div>
                </div>
                <span className="badge">{SITUACAO_PROTOCOLO[t.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="pedidos-troca" className={styles.bloco}>
        <h2 id="pedidos-troca" className="h3">
          Pedir troca ou devolução
        </h2>
        {aptos.length > 0 ? (
          <ul className={styles.lista} aria-label="Pedidos para troca ou devolução">
            {aptos.map((p) => (
              <li key={p.id} className={styles.linhaDupla}>
                <div className={styles.troca}>
                  <FotoPeca
                    src={p.items[0]?.src}
                    foco={focoDaMiniatura(p.items[0]?.src)}
                    alt=""
                    proporcao={PROPORCAO_MINIATURA}
                    sizes="76px"
                    className={styles.mini}
                  />
                  <div>
                    <span className={styles.linhaNumero}>Pedido #{p.number}</span>
                    <p className={styles.data}>{p.items.map((i) => i.name).join(', ')}</p>
                  </div>
                </div>
                <Link href={`/conta/pedidos/${p.id}#troca`} className="btn">
                  Trocar ou devolver<span className="sr-only"> no pedido #{p.number}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.texto}>Nenhum pedido entregue para trocar ou devolver agora.</p>
        )}
        {aCaminho.length > 0 ? (
          <p className={styles.nota} style={{ marginTop: 14 }}>
            {aCaminho.length === 1 ? 'O pedido ' : 'Os pedidos '}
            {aCaminho.map((p, i) => (
              <span key={p.id}>
                {i > 0 ? (i === aCaminho.length - 1 ? ' e ' : ', ') : ''}
                <Link href={`/conta/pedidos/${p.id}`}>#{p.number}</Link>
              </span>
            ))}
            {aCaminho.length === 1 ? ' poderá ter troca ou devolução' : ' poderão ter troca ou devolução'} depois da entrega.
          </p>
        ) : null}
      </section>
    </>
  );
}
