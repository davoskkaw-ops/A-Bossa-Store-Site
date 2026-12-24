import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { cuponsElegiveisParaCliente } from '@/lib/domain/pricing';
import { formatBRL } from '@/lib/domain/money';
import { categoryLabel } from '@/components/store/labels';
import styles from '@/components/store/conta.module.css';
import { formatarDia } from '../situacao';

export const metadata: Metadata = { title: 'Cupons', robots: { index: false, follow: false } };

// Cupons que o cliente pode usar agora: ativos, no período e dentro do limite por pessoa.
// Não lista cupons de outros clientes; o uso conta só os pedidos desta conta.
export default async function CuponsPage() {
  const user = await requireUser('/conta/cupons');
  const agora = new Date();
  const cupons = await read((s) => cuponsElegiveisParaCliente(s.coupons, s.orders, user.id, agora));

  return (
    <>
      <h1 className={`h1 ${styles.titulo}`}>Cupons</h1>
      {cupons.length === 0 ? (
        <div className={styles.vazio}>
          <p>Nenhum cupom disponível para a sua conta agora.</p>
          <Link href="/novidades" className={styles.link}>
            Ver novidades
          </Link>
        </div>
      ) : (
        <>
          <p className={styles.apoio}>Digite o código na sacola ou no checkout. O desconto entra no total antes de você confirmar.</p>
          <ul className={styles.lista} aria-label="Cupons disponíveis">
            {cupons.map((c) => (
              <li key={c.code} className={styles.linhaDupla}>
                <div>
                  <h2 className={styles.codigo}>{c.code}</h2>
                  <p>
                    {c.percent ? `${c.percent}% de desconto` : `${formatBRL(c.fixedCents ?? 0)} de desconto`}
                    {c.minSubtotalCents > 0 ? ` em compras a partir de ${formatBRL(c.minSubtotalCents)}` : ''}.
                    {c.categories?.length ? ` Somente em: ${c.categories.map(categoryLabel).join(', ')}.` : ''}
                  </p>
                  {c.perCustomerLimit !== undefined ? (
                    <p className={styles.data}>
                      {c.perCustomerLimit === 1 ? 'Um uso por pessoa' : `Até ${c.perCustomerLimit} usos por pessoa`}. Você usou{' '}
                      {c.usosDoCliente}.
                    </p>
                  ) : null}
                </div>
                <span className={styles.data}>Válido até {formatarDia(c.expiresAt)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
