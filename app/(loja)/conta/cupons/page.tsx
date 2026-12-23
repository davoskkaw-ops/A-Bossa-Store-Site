import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { cuponsElegiveisParaCliente } from '@/lib/domain/pricing';
import { formatBRL } from '@/lib/domain/money';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = { title: 'Cupons', robots: { index: false, follow: false } };

const DATA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric' });

// Cupons que o cliente pode usar agora: ativos, no período e dentro do limite por pessoa.
// Não lista cupons de outros clientes; o uso conta só os pedidos desta conta.
export default async function CuponsPage() {
  const user = await requireUser('/conta/cupons');
  const agora = new Date();
  const cupons = await read((s) => cuponsElegiveisParaCliente(s.coupons, s.orders, user.id, agora));

  return (
    <div className={styles.stack}>
      <h1 className="h2">Cupons</h1>
      <p className="muted">Cupons ativos e válidos para a sua conta. O desconto é aplicado na sacola, no servidor.</p>
      {cupons.length === 0 ? (
        <p className="panel">Nenhum cupom disponível para a sua conta agora.</p>
      ) : (
        <ul className={styles.stack} aria-label="Cupons disponíveis">
          {cupons.map((c) => (
            <li key={c.code} className="panel">
              <h2 className="h3">{c.code}</h2>
              <p>
                {c.percent ? `${c.percent}% de desconto` : `${formatBRL(c.fixedCents ?? 0)} de desconto`}
                {c.minSubtotalCents > 0 ? ` em compras a partir de ${formatBRL(c.minSubtotalCents)}` : ''}.
              </p>
              <p className="hint">
                Válido até {DATA.format(new Date(c.expiresAt))}
                {c.categories?.length ? ` · Somente: ${c.categories.join(', ')}` : ''}
                {c.perCustomerLimit !== undefined
                  ? ` · Limite de ${c.perCustomerLimit} uso(s) por pessoa (você já usou ${c.usosDoCliente})`
                  : ''}
                .
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
