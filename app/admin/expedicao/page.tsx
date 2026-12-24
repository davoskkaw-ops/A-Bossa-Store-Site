import Link from 'next/link';
import { requireRole } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { expedicaoRetida } from '@/lib/domain/contestacao';
import { etapaPendenteExpedicao, filaExpedicao } from '@/lib/services/fulfillment';
import { pacotesDoPedido } from '@/lib/domain/packing';
import { exigeRastreio } from '@/lib/domain/shipping';
import { Badge, BadgeExpedicao, fotoDoItem, Miniatura, PageHead, Vazio, Voltar } from '@/components/admin/ui';
import { lerPeriodo } from '@/components/admin/periodo';
import { textoEtapa } from '@/components/admin/etapas';
import styles from '../admin.module.css';
import { dataHora } from '@/components/admin/format';

export const metadata = { title: 'Expedição' };

export default async function Expedicao({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const usuario = await requireRole(['gestao', 'expedicao'], '/admin/expedicao');
  // O período da visão geral volta junto; a fila em si traz todos os pedidos pagos a enviar.
  const periodo = lerPeriodo((await searchParams).periodo);
  const sufixo = periodo ? `?periodo=${periodo}` : '';
  const fila = await read((s) =>
    filaExpedicao(s.orders).map((o) => {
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
        // Com volumes, conta por volume: cada caixa tem a própria conferência.
        conferidos: pacotesDoPedido(o).reduce((n, v) => n + v.checkedSkus.filter((s) => v.skus.includes(s)).length, 0),
        totalSkus: pacotesDoPedido(o).reduce((n, v) => n + v.skus.length, 0),
        proxima: retida ? 'Aguardar a gestão' : pacotesDoPedido(o).every((v) => v.released)
          ? o.pickup ? 'Liberado: avisar que está disponível' : exigeRastreio(o) ? 'Liberado: aguardando postagem' : 'Liberado: registrar a saída para entrega'
          : pendente
            ? textoEtapa(pendente)
            : 'Pronto para liberar',
        criadoEm: o.createdAt,
      };
    }),
  );

  return (
    <>
      {periodo && usuario.roles.includes('gestao') ? <Voltar href={`/admin?periodo=${periodo}`}>Visão geral</Voltar> : null}
      <PageHead titulo="Expedição" texto="Pedidos pagos para separar, fotografar e enviar." />
      <p className={styles.contagem}>{fila.length} {fila.length === 1 ? 'pedido para enviar' : 'pedidos para enviar'}</p>
      {fila.length === 0 ? (
        <Vazio>Nenhum pedido pago aguardando separação.</Vazio>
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
            {fila.map((p) => (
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
                <td data-rotulo="Conferidos">{p.conferidos} de {p.totalSkus} {p.totalSkus === 1 ? 'item' : 'itens'}</td>
                <td data-rotulo="Cidade">{p.cidade}</td>
                <td data-rotulo="Criado em">{dataHora(p.criadoEm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
