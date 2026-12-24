import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { listarClientes } from '@/components/admin/clientes';
import { TabelaClientes } from '@/components/admin/TabelaClientes';
import { Badge, BadgeSituacao, PageHead, Peca, Vazio } from '@/components/admin/ui';
import { dataHora, reais } from '@/components/admin/format';
import { TextField } from '@/components/store/Field';
import { read } from '@/lib/data/repository';
import { normalizeText } from '@/lib/domain/catalog';
import { srcPrincipal } from '@/lib/domain/fotos';
import { PRODUCT_STATUS_LABEL } from '@/lib/services/admin-catalog';
import { filtrarPedidos } from '@/lib/services/fulfillment';
import styles from '../admin.module.css';

export const metadata = { title: 'Busca' };

export default async function Busca({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await exigirGestao();
  const q = String((await searchParams).q ?? '').trim().slice(0, 80);
  const r = q
    ? await read((s) => {
        const termo = normalizeText(q);
        const pedidos = filtrarPedidos(s.orders, { q, porPagina: 6 });
        return {
          totalPedidos: pedidos.total,
          pedidos: pedidos.itens.map((o) => ({ id: o.id, number: o.number, cliente: o.customerName, em: o.createdAt, pagamento: o.payment.status, expedicao: o.fulfillment, conciliacao: o.reconciliationNeeded, retirada: !!o.pickup, total: o.totalCents })),
          produtos: s.products
            .filter((p) => normalizeText(`${p.name} ${p.brand} ${p.variants.map((v) => v.sku).join(' ')}`).includes(termo))
            .map((p) => ({ id: p.id, nome: p.name, src: srcPrincipal(p.images), status: p.status, preco: p.priceCents })),
          clientes: listarClientes(s, q),
        };
      })
    : null;
  const vazio = r && r.totalPedidos + r.produtos.length + r.clientes.length === 0;
  const query = new URLSearchParams({ q }).toString();
  return (
    <>
      <PageHead titulo={q ? `Resultados para “${q}”` : 'Buscar'} />
      <form method="get" role="search" className={styles.toolbar} aria-label="Refazer a busca">
        <TextField id="q" name="q" type="search" label="Pedido, produto ou cliente" defaultValue={q} maxLength={80} />
        <button type="submit" className="btn">Buscar</button>
      </form>
      {!r ? <Vazio>Digite um número de pedido, o nome de uma peça, um código ou o nome de um cliente.</Vazio> : null}
      {vazio ? <Vazio>Nada encontrado. Confira o número ou tente só uma parte do nome.</Vazio> : null}
      {r && r.pedidos.length > 0 ? (
        <section className={styles.secao} aria-labelledby="busca-pedidos">
          <div className={styles.quadroTopo}>
            <h2 id="busca-pedidos">Pedidos</h2>
            {r.totalPedidos > r.pedidos.length ? <Link href={`/admin/pedidos?${query}`} className={styles.linkAcao}>Ver os {r.totalPedidos}</Link> : null}
          </div>
          <table className={styles.tabela}>
            <thead><tr><th scope="col">Pedido</th><th scope="col">Cliente</th><th scope="col">Criado em</th><th scope="col">Situação</th><th scope="col" className="num">Total</th></tr></thead>
            <tbody>
              {r.pedidos.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/admin/pedidos/${o.id}`} aria-label={`Pedido ${o.number}`}>#{o.number}</Link></td>
                  <td data-rotulo="Cliente">{o.cliente}</td>
                  <td data-rotulo="Criado em">{dataHora(o.em)}</td>
                  <td data-rotulo="Situação"><span><BadgeSituacao pagamento={o.pagamento} expedicao={o.expedicao} conciliacao={o.conciliacao} retirada={o.retirada} /></span></td>
                  <td className="num" data-rotulo="Total">{reais(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
      {r && r.produtos.length > 0 ? (
        <section className={styles.secao} aria-labelledby="busca-produtos">
          <h2 id="busca-produtos">Produtos</h2>
          <table className={styles.tabela}>
            <thead><tr><th scope="col">Produto</th><th scope="col">Situação</th><th scope="col" className="num">Preço</th></tr></thead>
            <tbody>
              {r.produtos.map((p) => (
                <tr key={p.id}>
                  <td><Peca src={p.src} nome={p.nome} href={`/admin/produtos/${p.id}`} /></td>
                  <td data-rotulo="Situação"><span><Badge tom={p.status === 'publicado' ? 'ok' : 'neutro'}>{PRODUCT_STATUS_LABEL[p.status]}</Badge></span></td>
                  <td className="num" data-rotulo="Preço">{reais(p.preco)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
      {r && r.clientes.length > 0 ? (
        <section className={styles.secao} aria-labelledby="busca-clientes">
          <h2 id="busca-clientes">Clientes</h2>
          <TabelaClientes clientes={r.clientes} />
        </section>
      ) : null}
    </>
  );
}
