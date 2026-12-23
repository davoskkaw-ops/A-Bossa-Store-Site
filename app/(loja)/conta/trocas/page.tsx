import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { FULFILLMENT_LABEL } from '@/lib/domain/orders';
import { SITUACOES_TROCA } from '@/lib/domain/atendimento';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = { title: 'Trocas e devoluções', robots: { index: false, follow: false } };

const SITUACAO_TROCA: Record<string, string> = {
  solicitada: 'Solicitada',
  em_analise: 'Em análise',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
  concluida: 'Concluída',
};

// Protocolos e pedidos aptos para troca da própria conta. Nunca mostra trocas de outro cliente.
export default async function TrocasPage() {
  const user = await requireUser('/conta/trocas');
  const dados = await read((s) => ({
    trocas: s.exchanges
      .filter((t) => t.userId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    pedidos: s.orders
      .filter((o) => o.customerId === user.id)
      .map((o) => ({ id: o.id, number: o.number, fulfillment: o.fulfillment }))
      .sort((a, b) => b.number - a.number),
  }));

  return (
    <div className={styles.stack}>
      <h1 className="h2">Trocas e devoluções</h1>
      <p className="muted">
        A troca pede parte de um pedido entregue, com motivo e protocolo. As regras estão em{' '}
        <Link href="/politicas/trocas">Trocas e devoluções</Link>.
      </p>

      <section aria-labelledby="trocas-abertas">
        <h2 id="trocas-abertas" className="h3">
          Seus protocolos
        </h2>
        {dados.trocas.length === 0 ? (
          <p className="panel">Você ainda não pediu trocas.</p>
        ) : (
          <ul className={styles.stack} aria-label="Protocolos de troca">
            {dados.trocas.map((t) => (
              <li key={t.id} className="panel">
                <strong>{t.protocolo}</strong> · {t.qty}× {t.sku} · {SITUACAO_TROCA[t.status] ?? t.status}
                <p className="hint">
                  Pedido #{dados.pedidos.find((p) => p.id === t.orderId)?.number ?? '—'} · {t.motivo}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="pedidos-troca">
        <h2 id="pedidos-troca" className="h3">
          Pedir troca
        </h2>
        <ul className={styles.stack} aria-label="Pedidos para troca">
          {dados.pedidos.map((p) => (
            <li key={p.id} className="panel">
              Pedido #{p.number} · {FULFILLMENT_LABEL[p.fulfillment]}
              {SITUACOES_TROCA.includes(p.fulfillment) ? (
                <>
                  {' '}
                  <Link href={`/conta/pedidos/${p.id}#troca`} className="btn btn--small">
                    Pedir troca
                  </Link>
                </>
              ) : (
                <span className="hint"> · a troca fica disponível depois da entrega</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
