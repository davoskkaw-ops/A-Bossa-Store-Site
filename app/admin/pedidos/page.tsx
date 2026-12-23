import Link from 'next/link';
import { requireRole } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { filtrarPedidos, type FiltroExpedicao, type FiltroPagamento } from '@/lib/services/fulfillment';
import { FULFILLMENT_LABEL, PAYMENT_LABEL } from '@/lib/domain/orders';
import { BadgeExpedicao, BadgePagamento, PageHead, Paginacao, Vazio } from '@/components/admin/ui';
import { dataHora, reais } from '@/components/admin/format';
import styles from '@/app/admin/admin.module.css';

export const metadata = { title: 'Pedidos' };

type SP = { q?: string; pagamento?: string; expedicao?: string; pagina?: string; periodo?: string };
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

const PAG_OPCOES: FiltroPagamento[] = ['todos', 'pendente', 'aprovado', 'conciliacao', 'recusado', 'expirado', 'estornado'];
const ROTULO_PAG: Record<string, string> = { todos: 'Todos', conciliacao: 'Em conciliação', ...PAYMENT_LABEL };
const EXP_OPCOES: FiltroExpedicao[] = ['todos', 'a_separar', 'em_separacao', 'embalado', 'enviado', 'entregue', 'cancelado'];

export default async function Pedidos({ searchParams }: { searchParams: Promise<SP> }) {
  const usuario = await requireRole(['gestao', 'expedicao'], '/admin/pedidos');
  const podeGestao = usuario.roles.includes('gestao');
  const sp = await searchParams;
  const q = um(sp.q).slice(0, 80);
  const pagamento = (PAG_OPCOES as string[]).includes(um(sp.pagamento)) ? (um(sp.pagamento) as FiltroPagamento) : 'todos';
  const expedicao = (EXP_OPCOES as string[]).includes(um(sp.expedicao)) ? (um(sp.expedicao) as FiltroExpedicao) : 'todos';
  const pagina = Number(um(sp.pagina)) || 1;
  const dias = [7, 30, 90].includes(Number(um(sp.periodo))) ? Number(um(sp.periodo)) : undefined;

  const pag = await read((s) => {
    const r = filtrarPedidos(s.orders, { q, pagamento, expedicao, pagina, dias, agora: new Date() });
    return {
      ...r,
      itens: r.itens.map((o) => ({
        id: o.id,
        number: o.number,
        customerName: o.customerName,
        createdAt: o.createdAt,
        qtdItens: o.items.reduce((acc, i) => acc + i.qty, 0),
        payment: o.payment.status,
        conciliacao: o.reconciliationNeeded,
        fulfillment: o.fulfillment,
        totalCents: o.totalCents,
      })),
    };
  });
  const query = { q, pagamento, expedicao };

  return (
    <>
      <PageHead
        titulo="Pedidos"
        texto={podeGestao ? 'Busque por número, cliente, produto ou SKU. Abra um pedido para ver itens, pagamento, entrega e histórico.' : 'Consulta de pedidos: endereço e itens para separação. Valores ficam com a gestão.'}
      />
      <form method="get" role="search" className={styles.toolbar} aria-label="Filtrar pedidos">
        <div className="field">
          <label className="label" htmlFor="q">Buscar</label>
          <input className="input" id="q" name="q" type="search" defaultValue={q} placeholder="Número, cliente, produto ou SKU" />
        </div>
        <div className="field">
          <label className="label" htmlFor="pagamento">Pagamento</label>
          <select className="select" id="pagamento" name="pagamento" defaultValue={pagamento}>
            {PAG_OPCOES.map((o) => <option key={o} value={o}>{ROTULO_PAG[o]}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="expedicao">Expedição</label>
          <select className="select" id="expedicao" name="expedicao" defaultValue={expedicao}>
            {EXP_OPCOES.map((o) => <option key={o} value={o}>{o === 'todos' ? 'Todas' : FULFILLMENT_LABEL[o]}</option>)}
          </select>
        </div>
        <button type="submit" className="btn btn--primary">Filtrar</button>
      </form>

      <p className="muted" aria-live="polite">{pag.total} pedido(s) encontrado(s).</p>

      {pag.itens.length === 0 ? (
        <Vazio>
          Nenhum pedido com estes filtros. <Link href="/admin/pedidos">Limpar filtros</Link> e ver todos os pedidos.
        </Vazio>
      ) : (
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="table">
            <caption className="sr-only">Lista de pedidos</caption>
            <thead>
              <tr>
                <th scope="col">Pedido</th>
                <th scope="col">Cliente</th>
                <th scope="col">Criado em</th>
                <th scope="col" className="num">Itens</th>
                <th scope="col">Pagamento</th>
                <th scope="col">Expedição</th>
                {podeGestao ? <th scope="col" className="num">Total</th> : null}
              </tr>
            </thead>
            <tbody>
              {pag.itens.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/admin/pedidos/${o.id}`}>Pedido #{o.number}</Link></td>
                  <td>{o.customerName}</td>
                  <td>{dataHora(o.createdAt)}</td>
                  <td className="num">{o.qtdItens}</td>
                  <td><BadgePagamento status={o.payment} conciliacao={o.conciliacao} /></td>
                  <td><BadgeExpedicao status={o.fulfillment} /></td>
                  {podeGestao ? <td className="num">{reais(o.totalCents)}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Paginacao base="/admin/pedidos" pagina={pag.pagina} paginas={pag.paginas} query={query} />
    </>
  );
}
