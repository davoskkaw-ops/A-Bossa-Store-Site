import Link from 'next/link';
import { requireRole } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { inicioDoPeriodo } from '@/lib/services/admin-catalog';
import { filtrarPedidos, type FiltroExpedicao, type FiltroPagamento } from '@/lib/services/fulfillment';
import type { Order } from '@/lib/data/types';
import { movimentoDoPedido } from '@/lib/domain/finance';
import { contestacaoAberta, expedicaoRetida } from '@/lib/domain/contestacao';
import { PAYMENT_LABEL, rotuloDoFiltro } from '@/lib/domain/orders';
import { pedidosDaConta } from '@/components/admin/clientes';
import { Badge, BadgeExpedicao, BadgePagamento, PageHead, Paginacao, Vazio, Voltar } from '@/components/admin/ui';
import { dataHora, reais } from '@/components/admin/format';
import { diasDoPeriodo, janelaDosPedidos, lerPeriodo, PERIODO_LABEL, PERIODOS } from '@/components/admin/periodo';
import { SelectField, TextField } from '@/components/store/Field';
import styles from '@/app/admin/admin.module.css';

export const metadata = { title: 'Pedidos' };

type SP = { q?: string; cliente?: string; pagamento?: string; expedicao?: string; pagina?: string; periodo?: string };
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

const PAG_OPCOES: FiltroPagamento[] = ['todos', 'vendas', 'pendente', 'aprovado', 'conciliacao', 'contestacao', 'recusado', 'expirado', 'estornado'];
const ROTULO_PAG: Record<string, string> = { todos: 'Todos', vendas: 'Vendas e devoluções', conciliacao: 'Em conciliação', contestacao: 'Em contestação', ...PAYMENT_LABEL };
const EXP_OPCOES: FiltroExpedicao[] = ['todos', 'a_separar', 'em_separacao', 'embalado', 'enviado', 'entregue', 'cancelado'];

function movimentoNoPeriodo(o: Order, desde: number | undefined): number {
  const m = movimentoDoPedido(o, desde);
  return m.vendaCents - m.devolvidoCents;
}

export default async function Pedidos({ searchParams }: { searchParams: Promise<SP> }) {
  const usuario = await requireRole(['gestao', 'expedicao'], '/admin/pedidos');
  const podeGestao = usuario.roles.includes('gestao');
  const sp = await searchParams;
  const q = um(sp.q).slice(0, 80);
  // Quem é da expedição sabe que o pedido está retido, mas a contestação em si e os valores são da gestão.
  const opcoesPagamento = PAG_OPCOES.filter((o) => podeGestao || (o !== 'contestacao' && o !== 'vendas'));
  const pagamento = (opcoesPagamento as string[]).includes(um(sp.pagamento)) ? (um(sp.pagamento) as FiltroPagamento) : 'todos';
  const expedicao = (EXP_OPCOES as string[]).includes(um(sp.expedicao)) ? (um(sp.expedicao) as FiltroExpedicao) : 'todos';
  const pagina = Number(um(sp.pagina)) || 1;
  // "Ver pedidos" em Clientes, que é da gestão.
  const cliente = podeGestao ? um(sp.cliente).slice(0, 80) : '';
  const periodo = lerPeriodo(um(sp.periodo));
  const agora = new Date();

  const dias = periodo ? diasDoPeriodo(periodo) : undefined;
  const janela = dias === undefined ? {} : janelaDosPedidos(dias, agora);
  const desde = dias === undefined ? undefined : inicioDoPeriodo(agora, dias);
  const pag = await read((s) => {
    const conta = cliente ? pedidosDaConta(s, cliente) : null;
    const r = filtrarPedidos(cliente ? conta?.pedidos ?? [] : s.orders, { q, pagamento, expedicao, pagina, ...janela });
    return {
      ...r,
      // O e-mail distingue contas com o mesmo nome.
      conta: conta ? [conta.nome, conta.email].filter(Boolean).join(', ') : '',
      temRetirada: s.orders.some((o) => o.pickup),
      itens: r.itens.map((o) => ({
        id: o.id,
        number: o.number,
        customerName: o.customerName,
        createdAt: o.createdAt,
        qtdItens: o.items.reduce((acc, i) => acc + i.qty, 0),
        payment: o.payment.status,
        conciliacao: o.reconciliationNeeded,
        contestacao: podeGestao && !!contestacaoAberta(o),
        retida: expedicaoRetida(o),
        fulfillment: o.fulfillment,
        retirada: !!o.pickup,
        totalCents: podeGestao ? o.totalCents : 0,
        // O que este pedido soma ou tira do indicador que abriu a lista.
        noPeriodoCents: pagamento === 'vendas' ? movimentoNoPeriodo(o, desde) : null,
      })),
    };
  });
  // Os filtros seguem na paginação e na volta do detalhe do pedido.
  const query: Record<string, string> = {
    ...(cliente ? { cliente } : {}),
    ...(q ? { q } : {}),
    ...(pagamento !== 'todos' ? { pagamento } : {}),
    ...(expedicao !== 'todos' ? { expedicao } : {}),
    ...(periodo ? { periodo } : {}),
  };
  const volta = new URLSearchParams({ ...query, ...(pag.pagina > 1 ? { pagina: String(pag.pagina) } : {}) }).toString();
  const sufixo = volta ? `?${new URLSearchParams({ volta })}` : '';

  return (
    <>
      {cliente ? <Voltar href="/admin/clientes">Clientes</Voltar> : podeGestao && periodo ? <Voltar href={`/admin?periodo=${periodo}`}>Visão geral</Voltar> : null}
      <PageHead titulo="Pedidos" texto={pag.conta ? `Só os pedidos desta conta: ${pag.conta}.` : undefined}>
        {cliente ? <Link href="/admin/pedidos" className={styles.linkAcao}>Ver os pedidos de todos</Link> : null}
      </PageHead>
      <form method="get" role="search" className={styles.toolbar} data-colunas="" aria-label="Filtrar pedidos">
        <TextField id="q" name="q" type="search" label="Número, cliente, produto ou código" defaultValue={q} />
        <SelectField id="pagamento" name="pagamento" label="Pagamento" defaultValue={pagamento}>
          {opcoesPagamento.map((o) => <option key={o} value={o}>{ROTULO_PAG[o]}</option>)}
        </SelectField>
        <SelectField id="expedicao" name="expedicao" label="Expedição" defaultValue={expedicao}>
          {EXP_OPCOES.map((o) => <option key={o} value={o}>{o === 'todos' ? 'Todas' : rotuloDoFiltro(o, pag.temRetirada)}</option>)}
        </SelectField>
        <SelectField id="periodo" name="periodo" label="Período" defaultValue={periodo ?? ''}>
          <option value="">Todo o período</option>
          {PERIODOS.map((p) => <option key={p} value={p}>{PERIODO_LABEL[p]}</option>)}
        </SelectField>
        {cliente ? <input type="hidden" name="cliente" value={cliente} /> : null}
        <button type="submit" className="btn">Filtrar</button>
      </form>

      <p className={styles.contagem} aria-live="polite">{pag.total} {pag.total === 1 ? 'pedido' : 'pedidos'}{pagamento === 'vendas' ? `. Vendas menos devoluções: ${reais(pag.movimentoCents)}` : ''}</p>

      {pag.itens.length === 0 ? (
        <Vazio>Nenhum pedido com estes filtros. <Link href="/admin/pedidos">Ver todos os pedidos</Link></Vazio>
      ) : (
        <table className={styles.tabela}>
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
                <td><Link href={`/admin/pedidos/${o.id}${sufixo}`} aria-label={`Pedido ${o.number}`}>#{o.number}</Link></td>
                <td data-rotulo="Cliente">{o.customerName}</td>
                <td data-rotulo="Criado em">{dataHora(o.createdAt)}</td>
                <td className="num" data-rotulo="Itens">{o.qtdItens}</td>
                <td data-rotulo="Pagamento"><BadgePagamento status={o.payment} conciliacao={o.conciliacao} contestacao={o.contestacao} /></td>
                <td data-rotulo="Expedição"><span className={styles.selos}><BadgeExpedicao status={o.fulfillment} retirada={o.retirada} />{o.retida ? <Badge tom="alerta">Retida</Badge> : null}</span></td>
                {podeGestao ? <td className="num" data-rotulo="Total"><span>{reais(o.totalCents)}{o.noPeriodoCents !== null && o.noPeriodoCents !== o.totalCents ? <span className={styles.sub}>Conta {reais(o.noPeriodoCents)}</span> : null}</span></td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Paginacao base="/admin/pedidos" pagina={pag.pagina} paginas={pag.paginas} query={query} />
    </>
  );
}
