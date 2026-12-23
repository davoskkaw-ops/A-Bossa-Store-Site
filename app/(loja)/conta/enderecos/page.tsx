import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { AddressForm, RemoveAddressButton } from '@/components/store/AddressForm';
import { loadAccountAddresses } from '@/components/store/data';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = { title: 'Endereços', robots: { index: false, follow: false } };

export default async function EnderecosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser('/conta/enderecos');
  const [params, addresses] = await Promise.all([searchParams, loadAccountAddresses(user.id)]);
  const editingId = Array.isArray(params.editar) ? params.editar[0] : params.editar;
  const editing = addresses.find((a) => a.id === editingId) ?? null;

  return (
    <div className={styles.stack}>
      <h1 className="h2">Endereços</h1>

      {addresses.length === 0 ? (
        <p className="notice">Nenhum endereço salvo ainda.</p>
      ) : (
        <ul className={styles.orderList} role="list">
          {addresses.map((a) => (
            <li key={a.id} className="panel">
              <p>
                <strong>{a.label}</strong>
              </p>
              <p>
                {a.street}, {a.number}
                {a.complement ? `, ${a.complement}` : ''} · {a.district}
                <br />
                {a.city}/{a.uf} · CEP {a.cep.slice(0, 5)}-{a.cep.slice(5)}
              </p>
              <div className="row">
                <Link href={`/conta/enderecos?editar=${encodeURIComponent(a.id)}`} className="btn btn--small">
                  Editar {a.label}
                </Link>
                <RemoveAddressButton id={a.id} label={a.label} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <AddressForm
        key={editing?.id ?? 'novo'}
        initial={
          editing
            ? {
                id: editing.id,
                label: editing.label,
                cep: editing.cep,
                street: editing.street,
                number: editing.number,
                complement: editing.complement,
                district: editing.district,
                city: editing.city,
                uf: editing.uf,
              }
            : null
        }
      />
    </div>
  );
}
