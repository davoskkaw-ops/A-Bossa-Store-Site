import Link from 'next/link';
import { requireRole } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { etapaPendenteExpedicao, filaExpedicao } from '@/lib/services/fulfillment';
import { pacotesDoPedido } from '@/lib/domain/packing';
import { BadgeExpedicao, PageHead, Vazio } from '@/components/admin/ui';
import { dataHora } from '@/components/admin/format';

export const metadata = { title: 'Expedição' };

export default async function Expedicao() {
  await requireRole(['gestao', 'expedicao'], '/admin/expedicao');
  const fila = await read((s) =>
    filaExpedicao(s.orders).map((o) => {
      const pendente = etapaPendenteExpedicao(o);
      return {
        id: o.id,
        number: o.number,
        customerName: o.customerName,
        cidade: `${o.address.city}/${o.address.uf}`,
        fulfillment: o.fulfillment,
        // Com volumes, conta por volume: cada caixa tem a própria conferência.
        conferidos: pacotesDoPedido(o).reduce((n, v) => n + v.checkedSkus.filter((s) => v.skus.includes(s)).length, 0),
        totalSkus: pacotesDoPedido(o).reduce((n, v) => n + v.skus.length, 0),
        proxima: pacotesDoPedido(o).every((v) => v.released)
          ? 'Liberado: aguardando postagem'
          : pendente
            ? pendente.rotulo
            : 'Pronto para liberar',
        criadoEm: o.createdAt,
      };
    }),
  );

  return (
    <>
      <PageHead
        titulo="Expedição"
        texto="Pedidos pagos para separar e enviar. Abra um pedido para fazer o registro em 6 passos: conferência, fotos, caixa aberta, lacre, liberação e consulta restrita."
      />
      {fila.length === 0 ? (
        <Vazio>Nenhum pedido pago aguardando separação. Pedidos em conciliação aparecem em Pedidos, filtro Pagamento.</Vazio>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Pedidos para separar e enviar</caption>
            <thead>
              <tr>
                <th scope="col">Pedido</th>
                <th scope="col">Situação</th>
                <th scope="col">Conferidos</th>
                <th scope="col">Próxima etapa</th>
                <th scope="col">Cidade</th>
                <th scope="col">Criado em</th>
              </tr>
            </thead>
            <tbody>
              {fila.map((p) => (
                <tr key={p.id}>
                  <td><Link href={`/admin/expedicao/${p.id}`}>Pedido #{p.number}</Link><span className="muted" style={{ display: 'block', fontSize: 13 }}>{p.customerName}</span></td>
                  <td><BadgeExpedicao status={p.fulfillment} /></td>
                  <td>{p.conferidos} de {p.totalSkus} SKUs</td>
                  <td>{p.proxima}</td>
                  <td>{p.cidade}</td>
                  <td>{dataHora(p.criadoEm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted" style={{ marginTop: 16, fontSize: 14 }}>
        Endereço completo aparece só no pedido. Fotos e registros não mostram endereço, telefone ou documentos.
      </p>
    </>
  );
}
