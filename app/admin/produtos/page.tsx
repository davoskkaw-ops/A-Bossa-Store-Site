import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Vazio } from '@/components/admin/ui';
import { dataHora } from '@/components/admin/format';
import { produtoTemEstoqueBaixo, PRODUCT_STATUS_LABEL } from '@/lib/services/admin-catalog';
import { read } from '@/lib/data/repository';
import { availableOf } from '@/lib/domain/stock';
import { normalizeText } from '@/lib/domain/catalog';
import styles from '@/app/admin/admin.module.css';

export const metadata = { title: 'Produtos' };

type SP = { q?: string; status?: string; estoque?: string };
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function Produtos({ searchParams }: { searchParams: Promise<SP> }) {
  await exigirGestao();
  const sp = await searchParams;
  const q = um(sp.q).slice(0, 80);
  const status = um(sp.status);
  const estoque = um(sp.estoque);

  const lista = await read((s) => {
    const limiar = s.settings.lowStockThreshold;
    const termo = normalizeText(q);
    return s.products
      .filter((p) => !status || p.status === status)
      .filter((p) => !termo || normalizeText(`${p.name} ${p.brand} ${p.variants.map((v) => v.sku).join(' ')}`).includes(termo))
      .filter((p) => estoque !== 'baixo' || produtoTemEstoqueBaixo(p, limiar))
      .map((p) => ({
        id: p.id,
        name: p.name,
        brand: p.brand,
        status: p.status,
        variantes: p.variants.length,
        fisico: p.variants.reduce((acc, v) => acc + v.stock, 0),
        disponivel: p.variants.reduce((acc, v) => acc + availableOf(v), 0),
        baixo: produtoTemEstoqueBaixo(p, limiar),
        pedidos: s.orders.filter((o) => o.items.some((i) => i.productId === p.id)).length,
        atualizado: p.updatedAt,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  });

  return (
    <>
      <PageHead titulo="Produtos" texto="Cadastro, preço, status e variações. Produto com pedidos é arquivado, nunca apagado.">
        <Link className="btn btn--primary" href="/admin/produtos/novo">Novo produto</Link>
      </PageHead>

      <form method="get" role="search" className={styles.toolbar} aria-label="Filtrar produtos">
        <div className="field">
          <label className="label" htmlFor="q">Buscar</label>
          <input className="input" id="q" name="q" type="search" defaultValue={q} placeholder="Título, marca ou SKU" />
        </div>
        <div className="field">
          <label className="label" htmlFor="status">Status</label>
          <select className="select" id="status" name="status" defaultValue={status}>
            <option value="">Todos</option>
            {Object.entries(PRODUCT_STATUS_LABEL).map(([k, rotulo]) => <option key={k} value={k}>{rotulo}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="estoque">Estoque</label>
          <select className="select" id="estoque" name="estoque" defaultValue={estoque}>
            <option value="">Todos</option>
            <option value="baixo">Estoque baixo</option>
          </select>
        </div>
        <button type="submit" className="btn btn--primary">Filtrar</button>
      </form>

      {lista.length === 0 ? (
        <Vazio>Nenhum produto com estes filtros. <Link href="/admin/produtos">Limpar filtros</Link>.</Vazio>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Produtos cadastrados</caption>
            <thead>
              <tr>
                <th scope="col">Produto</th>
                <th scope="col">Status</th>
                <th scope="col" className="num">Variações</th>
                <th scope="col" className="num">Estoque físico</th>
                <th scope="col" className="num">Disponível</th>
                <th scope="col">Atualizado</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/admin/produtos/${p.id}`}>{p.name}</Link>
                    <span className="muted" style={{ display: 'block', fontSize: 13 }}>{p.brand}{p.pedidos ? ` · ${p.pedidos} pedido(s)` : ''}</span>
                  </td>
                  <td>
                    <Badge tom={p.status === 'publicado' ? 'ok' : 'neutro'}>{PRODUCT_STATUS_LABEL[p.status]}</Badge>
                    {p.baixo ? <> <Badge tom="alerta">Estoque baixo</Badge></> : null}
                  </td>
                  <td className="num">{p.variantes}</td>
                  <td className="num">{p.fisico}</td>
                  <td className="num">{p.disponivel}</td>
                  <td>{dataHora(p.atualizado)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
