import Link from 'next/link';
import { requireRole } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { expedicaoRetida } from '@/lib/domain/contestacao';
import { etapaPendenteExpedicao, filtrarFila, SITUACOES_DA_FILA } from '@/lib/services/fulfillment';
import { rotuloDoFiltro } from '@/lib/domain/orders';
import { pacotesDoPedido } from '@/lib/domain/packing';
import { exigeRastreio } from '@/lib/domain/shipping';
import { Badge, BadgeExpedicao, fotoDoItem, Miniatura, PageHead, Paginacao, Vazio, Voltar } from '@/components/admin/ui';
import { lerPeriodo } from '@/components/admin/periodo';
import { textoEtapa } from '@/components/admin/etapas';
import { SelectField, TextField } from '@/components/store/Field';
import styles from '../admin.module.css';
import { dataHora } from '@/components/admin/format';

export const metadata = { title: 'Expedição' };

type SP = { q?: string; situacao?: string; pagina?: string; periodo?: string };
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function Expedicao({ searchParams }: { searchParams: Promise<SP> }) {
  const usuario = await requireRole(['gestao', 'expedicao'], '/admin/expedicao');
  // O período da visão geral volta junto; a fila em si traz todos os pedidos pagos a enviar.
  const sp = await searchParams;
  const periodo = lerPeriodo(um(sp.periodo));
  const q = um(sp.q).slice(0, 80);
  const situacao = SITUACOES_DA_FILA.find((x) => x === um(sp.situacao));
  const fila = await read((s) => {
    const r = filtrarFila(s.orders, { q, situacao, pagina: Number(um(sp.pagina)) });
    const itens = r.itens.map((o) => {
      const pendente = etapaPendenteExpedicao(o);
      const retida = expedicaoRetida(o);
      return {
        id: o.id,
        retida,
        number: o.number,
        src: fotoDoItem(s.products, o.items[0]),
        unidades: o.items.reduce((n, i) => n + i.qty, 0),
        customerName: o.customerName,
        cidade: o.pickup ? 'Retirada' : `${o.address.city}/${o.address.uf}`,
        fulfillment: o.fulfillment,
        retirada: !!o.pickup,
        conferidas: pacotesDoPedido(o).flatMap((v) => Object.values(v.conferidas)).reduce((n, q) => n + q, 0),
        proxima: retida ? 'Aguardar a gestão' : pacotesDoPedido(o).every((v) => v.released)
          ? o.pickup ? 'Liberado: avisar que está disponível' : exigeRastreio(o) ? 'Liberado: aguardando postagem' : 'Liberado: registrar a saída para entrega'
          : pendente
            ? textoEtapa(pendente)
            : 'Pronto para liberar',
        criadoEm: o.createdAt,
      };
    });
    return { ...r, itens, temRetirada: s.orders.some((o) => o.pickup) };
  });
  // Busca, situação e página seguem na paginação e na volta do registro do pedido.
  const query: Record<string, string> = { ...(q ? { q } : {}), ...(situacao ? { situacao } : {}), ...(periodo ? { periodo } : {}) };
  const aqui = new URLSearchParams({ ...query, ...(fila.pagina > 1 ? { pagina: String(fila.pagina) } : {}) }).toString();
  const sufixo = aqui ? `?${new URLSearchParams({ volta: `/admin/expedicao?${aqui}` })}` : '';
  const filtrada = !!q.trim() || !!situacao;

  return (
    <>
      {periodo && usuario.roles.includes('gestao') ? <Voltar href={`/admin?periodo=${periodo}`}>Visão geral</Voltar> : null}
      <PageHead titulo="Expedição" texto="Pedidos pagos para separar, fotografar e enviar." />
      {fila.naFila > 0 ? (
        <form method="get" role="search" className={styles.toolbar} data-colunas="" aria-label="Filtrar a fila da expedição">
          <TextField id="q" name="q" type="search" label="Número, cliente, produto ou código" defaultValue={q} />
          <SelectField id="situacao" name="situacao" label="Situação" defaultValue={situacao ?? ''}>
            <option value="">Todas</option>
            {SITUACOES_DA_FILA.map((x) => <option key={x} value={x}>{x === 'retida' ? 'Retida' : rotuloDoFiltro(x, fila.temRetirada)}</option>)}
          </SelectField>
          {periodo ? <input type="hidden" name="periodo" value={periodo} /> : null}
          <button type="submit" className="btn">Filtrar</button>
        </form>
      ) : null}
      <p className={styles.contagem} aria-live="polite">{filtrada && fila.naFila ? `${fila.total} de ` : ''}{fila.naFila} {fila.naFila === 1 ? 'pedido para enviar' : 'pedidos para enviar'}</p>
      {fila.naFila === 0 ? (
        <Vazio>Nenhum pedido pago aguardando separação.</Vazio>
      ) : fila.total === 0 ? (
        <Vazio>Nenhum pedido com estes filtros. <Link href={`/admin/expedicao${periodo ? `?periodo=${periodo}` : ''}`}>Limpar os filtros</Link></Vazio>
      ) : (
        <table className={styles.tabela}>
          <caption className="sr-only">Pedidos para separar e enviar</caption>
          <thead>
            <tr>
              <th scope="col">Pedido</th>
              <th scope="col">Situação</th>
              <th scope="col">Próxima etapa</th>
              <th scope="col">Conferidos</th>
              <th scope="col">Cidade</th>
              <th scope="col">Criado em</th>
            </tr>
          </thead>
          <tbody>
            {fila.itens.map((p) => (
              <tr key={p.id}>
                <td>
                  <span className={styles.peca}>
                    <Miniatura src={p.src} />
                    <span>
                      <Link href={`/admin/expedicao/${p.id}${sufixo}`} aria-label={`Conferir o pedido ${p.number}`}>#{p.number}</Link>
                      <span className={styles.sub}>{p.customerName}, {p.unidades} {p.unidades === 1 ? 'unidade' : 'unidades'}</span>
                    </span>
                  </span>
                </td>
                <td data-rotulo="Situação"><span className={styles.selos}><BadgeExpedicao status={p.fulfillment} retirada={p.retirada} />{p.retida ? <Badge tom="alerta">Retida</Badge> : null}</span></td>
                <td data-rotulo="Próxima etapa">{p.proxima}</td>
                <td data-rotulo="Conferidos">{p.conferidas} de {p.unidades} {p.unidades === 1 ? 'unidade' : 'unidades'}</td>
                <td data-rotulo="Cidade">{p.cidade}</td>
                <td data-rotulo="Criado em">{dataHora(p.criadoEm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Paginacao base="/admin/expedicao" pagina={fila.pagina} paginas={fila.paginas} query={query} />
    </>
  );
}
