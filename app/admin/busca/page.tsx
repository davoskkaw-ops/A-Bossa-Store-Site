import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { listarClientes } from '@/components/admin/clientes';
import { PaginasDaLista } from '@/components/admin/Lista';
import { TabelaClientes } from '@/components/admin/TabelaClientes';
import { Badge, BadgeSituacao, PageHead, Peca, Vazio } from '@/components/admin/ui';
import { dataHora, reais } from '@/components/admin/format';
import { TextField } from '@/components/store/Field';
import { read } from '@/lib/data/repository';
import { contemPalavras } from '@/lib/domain/busca';
import { srcPrincipal } from '@/lib/domain/fotos';
import { comVolta, naPagina, textoDaContagem, textoDoFiltro, type Escolhas, type Parametro } from '@/lib/domain/listas';
import { paginar } from '@/lib/domain/paginacao';
import { PRODUCT_STATUS_LABEL } from '@/lib/services/admin-catalog';
import { filtrarPedidos } from '@/lib/services/fulfillment';
import styles from '../admin.module.css';

export const metadata = { title: 'Busca' };

const BASE = '/admin/busca';

export default async function Busca({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await exigirGestao();
  const sp = await searchParams;
  const q = textoDoFiltro(sp.q);
  const r = q
    ? await read((s) => {
        const pedidos = filtrarPedidos(s.orders, { q, pagina: Number(sp.paginaPedidos), porPagina: 6 });
        return {
          pedidos: { ...pedidos, itens: pedidos.itens.map((o) => ({ id: o.id, number: o.number, cliente: o.customerName, em: o.createdAt, pagamento: o.payment.status, expedicao: o.fulfillment, conciliacao: o.reconciliationNeeded, retirada: !!o.pickup, total: o.totalCents })) },
          produtos: paginar(
            s.products
              .filter((p) => contemPalavras(`${p.name} ${p.brand} ${p.variants.map((v) => v.sku).join(' ')}`, q))
              .map((p) => ({ id: p.id, nome: p.name, src: srcPrincipal(p.images), status: p.status, preco: p.priceCents })),
            Number(sp.paginaProdutos),
            10,
          ),
          clientes: paginar(listarClientes(s, q), Number(sp.paginaClientes), 20),
        };
      })
    : null;
  const vazio = r && r.pedidos.total + r.produtos.total + r.clientes.total === 0;
  const query = new URLSearchParams({ q }).toString();
  // Cada lista tem a sua página: avançar em uma não mexe nas outras.
  const escolhas: Escolhas = r ? { q, paginaPedidos: naPagina(r.pedidos), paginaProdutos: naPagina(r.produtos), paginaClientes: naPagina(r.clientes) } : {};
  return (
    <>
      <PageHead titulo={q ? `Resultados para “${q}”` : 'Buscar'} />
      <form method="get" role="search" className={styles.toolbar} aria-label="Refazer a busca">
        <TextField id="q" name="q" type="search" label="Pedido, produto ou cliente" defaultValue={q} maxLength={80} />
        <button type="submit" className="btn">Buscar</button>
      </form>
      {!r ? <Vazio>Digite um número de pedido, o nome de uma peça, um código ou o nome de um cliente.</Vazio> : null}
      {vazio ? <Vazio>Nada encontrado. Confira o número ou tente só uma parte do nome.</Vazio> : null}
      {r && r.pedidos.total > 0 ? (
        <section className={styles.secao} aria-labelledby="busca-pedidos">
          <div className={styles.quadroTopo}>
            <h2 id="busca-pedidos">Pedidos</h2>
            {r.pedidos.paginas > 1 ? <Link href={`/admin/pedidos?${query}`} className={styles.linkAcao}>Ver os {r.pedidos.total}</Link> : null}
          </div>
          <p className={styles.contagem}>{textoDaContagem(r.pedidos.total, r.pedidos.total, 'pedido', 'pedidos')}</p>
          <table className={styles.tabela}>
            <thead><tr><th scope="col">Pedido</th><th scope="col">Cliente</th><th scope="col">Criado em</th><th scope="col">Situação</th><th scope="col" className="num">Total</th></tr></thead>
            <tbody>
              {r.pedidos.itens.map((o) => (
                <tr key={o.id}>
                  <td><Link href={comVolta(`/admin/pedidos/${o.id}`, { q })} aria-label={`Pedido ${o.number}`}>#{o.number}</Link></td>
                  <td data-rotulo="Cliente">{o.cliente}</td>
                  <td data-rotulo="Criado em">{dataHora(o.em)}</td>
                  <td data-rotulo="Situação"><span><BadgeSituacao pagamento={o.pagamento} expedicao={o.expedicao} conciliacao={o.conciliacao} retirada={o.retirada} /></span></td>
                  <td className="num" data-rotulo="Total">{reais(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginasDaLista base={BASE} ancora="busca-pedidos" rotulo="Páginas de pedidos" nome="paginaPedidos" escolhas={escolhas} pagina={r.pedidos.pagina} paginas={r.pedidos.paginas} />
        </section>
      ) : null}
      {r && r.produtos.total > 0 ? (
        <section className={styles.secao} aria-labelledby="busca-produtos">
          <h2 id="busca-produtos">Produtos</h2>
          <p className={styles.contagem}>{textoDaContagem(r.produtos.total, r.produtos.total, 'produto', 'produtos')}</p>
          <table className={styles.tabela}>
            <thead><tr><th scope="col">Produto</th><th scope="col">Situação</th><th scope="col" className="num">Preço</th></tr></thead>
            <tbody>
              {r.produtos.itens.map((p) => (
                <tr key={p.id}>
                  <td><Peca src={p.src} nome={p.nome} href={comVolta(`/admin/produtos/${p.id}`, { q })} /></td>
                  <td data-rotulo="Situação"><span><Badge tom={p.status === 'publicado' ? 'ok' : 'neutro'}>{PRODUCT_STATUS_LABEL[p.status]}</Badge></span></td>
                  <td className="num" data-rotulo="Preço">{reais(p.preco)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginasDaLista base={BASE} ancora="busca-produtos" rotulo="Páginas de produtos" nome="paginaProdutos" escolhas={escolhas} pagina={r.produtos.pagina} paginas={r.produtos.paginas} />
        </section>
      ) : null}
      {r && r.clientes.total > 0 ? (
        <section className={styles.secao} aria-labelledby="busca-clientes">
          <h2 id="busca-clientes">Clientes</h2>
          <p className={styles.contagem}>{textoDaContagem(r.clientes.total, r.clientes.total, 'cliente', 'clientes')}</p>
          <TabelaClientes clientes={r.clientes.itens} escolhas={{ q }} />
          <PaginasDaLista base={BASE} ancora="busca-clientes" rotulo="Páginas de clientes" nome="paginaClientes" escolhas={escolhas} pagina={r.clientes.pagina} paginas={r.clientes.paginas} />
        </section>
      ) : null}
    </>
  );
}
