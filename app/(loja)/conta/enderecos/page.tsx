import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { AddressForm, RemoveAddressButton } from '@/components/store/AddressForm';
import { loadAccountAddresses } from '@/components/store/data';
import styles from '@/components/store/conta.module.css';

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
    <>
      <h1 className={`h1 ${styles.titulo}`}>Endereços</h1>

      {addresses.length === 0 ? (
        <p className={styles.texto}>Nenhum endereço salvo. O primeiro que você guardar aqui aparece pronto no checkout.</p>
      ) : (
        <ul className={styles.lista} role="list">
          {addresses.map((a) => (
            <li key={a.id} className={styles.linhaDupla}>
              <div>
                <h2 className={styles.linhaNumero}>{a.label}</h2>
                <p>
                  {a.street}, {a.number}
                  {a.complement ? `, ${a.complement}` : ''}, {a.district}
                  <br />
                  {a.city}/{a.uf}, CEP {a.cep.slice(0, 5)}-{a.cep.slice(5)}
                </p>
              </div>
              <div className={styles.acoes}>
                <Link href={`/conta/enderecos?editar=${encodeURIComponent(a.id)}#endereco`} className={styles.link}>
                  Editar<span className="sr-only"> endereço {a.label}</span>
                </Link>
                <RemoveAddressButton id={a.id} label={a.label} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <div id="endereco" className={styles.secao} data-sem-traco={addresses.length > 0}>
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
    </>
  );
}
