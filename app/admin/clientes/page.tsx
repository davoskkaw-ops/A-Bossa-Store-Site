import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { PageHead, Vazio } from '@/components/admin/ui';
import { read } from '@/lib/data/repository';

export const metadata = { title: 'Clientes' };

export default async function ClientesPage() {
  await exigirGestao();
  const clientes = await read((s) =>
    s.users
      .filter((u) => u.roles.includes('cliente'))
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        pedidos: s.orders.filter((o) => o.customerId === u.id).length,
        createdAt: u.createdAt,
      })),
  );

  return (
    <>
      <PageHead titulo="Clientes" texto="Dados necessários para atendimento. Exportação e custos ficam restritos à gestão." />
      {clientes.length === 0 ? (
        <Vazio>Nenhum cliente cadastrado.</Vazio>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">E-mail</th>
                <th scope="col">Pedidos</th>
                <th scope="col">Desde</th>
              </tr>
            </thead>
            <tbody>
              {clientes.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.email}</td>
                  <td>
                    <Link href={`/admin/pedidos?cliente=${encodeURIComponent(c.email)}`}>{c.pedidos}</Link>
                  </td>
                  <td>{c.createdAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
