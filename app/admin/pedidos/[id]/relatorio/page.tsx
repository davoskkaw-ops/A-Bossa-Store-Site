import { notFound } from 'next/navigation';
import { exigirGestao } from '@/components/admin/access';
import { BotaoImprimir } from '@/components/admin/BotaoImprimir';
import { dataHora, quemRegistrou } from '@/components/admin/format';
import { BadgeExpedicao, PageHead, Voltar } from '@/components/admin/ui';
import { read, write } from '@/lib/data/repository';
import { relatorioDaExpedicao } from '@/lib/domain/relatorio-expedicao';
import { exigeRastreio } from '@/lib/domain/shipping';
import { registrarConsultaExpedicao } from '@/lib/services/fulfillment';
import styles from '@/app/admin/admin.module.css';
import cls from '@/components/admin/relatorio-expedicao.module.css';

export const metadata = { title: 'Relatório da expedição' };

const quando = (m: { at: string; actor: string } | null, vazio: string) => (m ? `${dataHora(m.at)}, por ${quemRegistrou(m.actor)}` : vazio);

export default async function RelatorioDaExpedicao({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const usuario = await exigirGestao();
  const agora = new Date();
  // Abrir o relatório conta como acesso às fotos.
  await write((s) => registrarConsultaExpedicao(s, id, usuario.name, agora, 'relatorio'));
  const v = await read((s) => {
    const o = s.orders.find((x) => x.id === id);
    if (!o) return null;
    return {
      ...relatorioDaExpedicao(o),
      number: o.number,
      customerName: o.customerName,
      createdAt: o.createdAt,
      fulfillment: o.fulfillment,
      retirada: !!o.pickup,
      comRastreio: exigeRastreio(o),
      envio: o.shippingLabel,
      destino: o.pickup ? null : `${o.address.city}/${o.address.uf}`,
      protecao: o.needsProtection,
    };
  });
  if (!v) notFound();
  const emVolumes = v.volumes.length > 1;
  // Pedido que já saiu sem marco no histórico (anterior ao registro por etapas) não está "ainda" por fazer.
  const falta = (texto: string) => (v.fulfillment === 'enviado' || v.fulfillment === 'entregue' ? 'sem registro' : texto);

  return (
    <article className={cls.folha}>
      <div className={cls.foraDoPapel}><Voltar href={`/admin/pedidos/${id}`}>Pedido #{v.number}</Voltar></div>
      <PageHead titulo="Relatório da expedição" texto={`Pedido #${v.number}, de ${v.customerName}, criado em ${dataHora(v.createdAt)}`}>
        <BadgeExpedicao status={v.fulfillment} retirada={v.retirada} />
        <BotaoImprimir />
      </PageHead>

      <section aria-labelledby="resumo-titulo" className={styles.secao} style={{ marginTop: 0 }}>
        <h2 id="resumo-titulo">Resumo</h2>
        <dl className={`${styles.kv} ${cls.dados}`}>
          <dt>Forma de envio</dt><dd>{v.envio}</dd>
          {v.destino ? <><dt>Destino</dt><dd>{v.destino}</dd></> : null}
          <dt>Volumes</dt><dd>{v.volumes.length}</dd>
          {v.protecao ? <><dt>Embalagem</dt><dd>exige proteção</dd></> : null}
          <dt>Separação iniciada</dt><dd>{quando(v.inicio, falta('ainda não iniciada'))}</dd>
          <dt>{v.retirada ? 'Retirada pelo cliente' : 'Entrega'}</dt><dd>{quando(v.entrega, 'ainda não registrada')}</dd>
          <dt>Quem trabalhou no pedido</dt><dd>{v.operadores.map(quemRegistrou).join(', ') || falta('ninguém ainda')}</dd>
        </dl>
      </section>

      {v.volumes.map((p) => (
        <section key={p.numero} aria-labelledby={`volume-${p.numero}`} className={`${styles.secao} ${cls.volume}`}>
          <h2 id={`volume-${p.numero}`}>{emVolumes ? `Volume ${p.numero}` : 'Volume único'}</h2>
          <table className={styles.tabela}>
            <caption className="sr-only">Itens do volume {p.numero}</caption>
            <thead><tr><th scope="col">Produto</th><th scope="col">Código</th><th scope="col" className="num">Quantidade</th><th scope="col">Conferência</th></tr></thead>
            <tbody>
              {p.itens.map((i) => (
                <tr key={i.sku}>
                  <td>{[i.name, i.optionsLabel].filter(Boolean).join(', ')}</td>
                  <td data-rotulo="Código">{i.sku}</td>
                  <td data-rotulo="Quantidade" className="num">{i.qty}</td>
                  <td data-rotulo="Conferência">{i.conferido ? 'Conferido' : i.conferidas ? `${i.conferidas} de ${i.qty} unidades` : 'Falta conferir'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className={`${styles.kv} ${cls.dados}`}>
            <dt>Liberado</dt><dd>{quando(p.liberado, falta('ainda não liberado'))}</dd>
            <dt>{v.retirada ? 'Disponível para retirada' : v.comRastreio || p.rastreio ? 'Enviado' : 'Saiu para entrega'}</dt><dd>{quando(p.saida, falta('ainda não'))}</dd>
            {p.entregador ? <><dt>Quem entrega</dt><dd>{p.entregador}</dd></> : null}
            {!v.comRastreio && !p.rastreio ? null : <><dt>Código de rastreio</dt><dd>{p.rastreio ?? 'ainda não informado'}</dd></>}
          </dl>
          {p.fotos.length === 0 ? <p style={{ margin: '18px 0 0' }}>Nenhuma foto registrada.</p> : (
            <ul className={cls.fotos} aria-label={`Fotos do volume ${p.numero}`}>
              {p.fotos.map((f) => (
                <li key={f.atual.id}>
                  <figure>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/admin/expedicao/${id}/foto/${f.atual.id}?de=relatorio`} alt={f.rotulo} />
                    <figcaption>
                      {f.rotulo}
                      <span>{f.etapa}</span>
                      <span>{dataHora(f.atual.takenAt)}{f.atual.by ? `, por ${f.atual.by}` : ''}</span>
                    </figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}

      <section aria-labelledby="historico-titulo" className={styles.secao}>
        <h2 id="historico-titulo">Histórico</h2>
        <ol className={styles.history}>
          {v.historico.map((e, i) => <li key={`${e.at}-${i}`}><time dateTime={e.at}>{dataHora(e.at)}, {quemRegistrou(e.actor)}</time>{e.text.charAt(0).toUpperCase() + e.text.slice(1)}</li>)}
        </ol>
      </section>
      <p className={styles.nota}>Aberto por {usuario.name} em {dataHora(agora.toISOString())}. Uso interno: esta abertura fica registrada no pedido.</p>
    </article>
  );
}
