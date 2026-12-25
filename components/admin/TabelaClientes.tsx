import Link from 'next/link';
import styles from '@/app/admin/admin.module.css';
import { comVolta, type Escolhas } from '@/lib/domain/listas';
import type { ClienteLinha } from './clientes';
import { dataHora, reais } from './format';

/** "escolhas": a busca e a página de onde a linha saiu, para os pedidos da conta saberem voltar. */
export function TabelaClientes({ clientes, escolhas }: { clientes: ClienteLinha[]; escolhas: Escolhas }) {
  return (
    <table className={styles.tabela}>
      <caption className="sr-only">Clientes</caption>
      <thead>
        <tr>
          <th scope="col">Cliente</th>
          <th scope="col" className="num">Pedidos</th>
          <th scope="col" className="num">Total pago</th>
          <th scope="col">Último pedido</th>
          <th scope="col">Ação</th>
        </tr>
      </thead>
      <tbody>
        {clientes.map((c) => (
          <tr key={c.id}>
            <td>{c.nome}{c.email ? <span className={styles.sub}>{c.email}</span> : null}</td>
            <td className="num" data-rotulo="Pedidos">{c.pedidos}</td>
            <td className="num" data-rotulo="Total pago">{reais(c.pagoCents)}</td>
            <td data-rotulo="Último pedido">{c.ultimo ? dataHora(c.ultimo) : 'Nenhum'}</td>
            <td>{c.pedidos > 0 ? <Link className={styles.linkAcao} href={comVolta(`/admin/pedidos?${new URLSearchParams({ cliente: c.id })}`, escolhas)} aria-label={`Ver pedidos de ${c.nome}`}>Ver pedidos</Link> : null}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
