import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/session';
import { read, write } from '@/lib/data/repository';
import * as Expedicao from '@/lib/services/fulfillment';
import { evaluatePacking } from '@/lib/domain/packing';
import { etapaPendenteExpedicao, skusDoPedido } from '@/lib/services/fulfillment';
import { BadgeExpedicao, PageHead, Pendencia } from '@/components/admin/ui';
import { dataHora } from '@/components/admin/format';
import { PackingFlow } from '@/components/admin/PackingFlow';
import styles from '@/app/admin/admin.module.css';

export const metadata = { title: 'Registro de expedição' };

export default async function RegistroExpedicao({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const usuario = await requireRole(['gestao', 'expedicao'], `/admin/expedicao/${id}`);
  // Cada abertura do registro fica no histórico com operador e horário (registro de acessos, etapa 6).
  await write((st) => Expedicao.registrarConsultaExpedicao(st, id, usuario.name, new Date()));

  const v = await read((s) => {
    const o = s.orders.find((x) => x.id === id);
    if (!o) return null;
    const check = evaluatePacking(o);
    const pendente = etapaPendenteExpedicao(o);
    const itens = Array.from(new Map(o.items.map((i) => [i.sku, i])).values());
    return {
      id: o.id,
      number: o.number,
      customerName: o.customerName,
      endereco: `${o.address.street}, ${o.address.number}${o.address.complement ? `, ${o.address.complement}` : ''} · ${o.address.district} · ${o.address.city}/${o.address.uf} · CEP ${o.address.cep}`,
      itens: itens.map((i) => ({ sku: i.sku, name: i.name, optionsLabel: i.optionsLabel, qty: i.qty })),
      skus: skusDoPedido(o),
      marcados: o.packing.checkedSkus,
      fotos: o.packing.photos.map((p) => ({ id: p.id, step: p.step, sku: p.sku, label: p.label, takenAt: p.takenAt })),
      precisaProtecao: o.needsProtection,
      rastreio: o.trackingCode,
      liberado: o.packing.released,
      fulfillment: o.fulfillment,
      pagamentoOk: o.payment.status === 'aprovado' && !o.reconciliationNeeded,
      ultimoSalvamento: o.packing.lastSavedAt,
      faltam: check.missing,
      etapaPendente: pendente,
      acessos: s.audit
        .filter((e) => e.text.startsWith(`Pedido #${o.number}:`) && e.text.includes('expedição consultado'))
        .slice(-10)
        .reverse()
        .map((e) => ({ at: e.at, actor: e.actor })),
    };
  });
  if (!v) notFound();

  return (
    <>
      <p style={{ margin: '0 0 8px' }}><Link href="/admin/expedicao">← Expedição</Link></p>
      <PageHead titulo={`Registro de expedição · Pedido #${v.number}`} texto={`${v.customerName}. Cada passo é salvo ao confirmar. Se algo falhar, o que você preencheu continua na tela.`}>
        <div className={styles.actions}>
          <BadgeExpedicao status={v.fulfillment} />
          <span className="muted">Último salvamento: {dataHora(v.ultimoSalvamento)}</span>
        </div>
      </PageHead>

      {!v.pagamentoOk ? (
        <Pendencia>Pagamento não aprovado ou em conciliação. O registro fica bloqueado até a regularização.</Pendencia>
      ) : null}
      <Pendencia>
        Upload de imagem real ainda não está ligado. Cada foto registra o rótulo e o horário no pedido, e o original fica
        pendente de armazenamento privado.
      </Pendencia>

      <section className="panel" style={{ marginBottom: 16 }} aria-labelledby="endereco-titulo">
        <h2 id="endereco-titulo" className="h3" style={{ fontSize: 20 }}>Endereço para envio</h2>
        <p style={{ margin: '6px 0 0' }}>{v.endereco}</p>
      </section>

      <PackingFlow
        orderId={v.id}
        itens={v.itens}
        skus={v.skus}
        marcados={v.marcados}
        fotos={v.fotos}
        precisaProtecao={v.precisaProtecao}
        rastreio={v.rastreio}
        liberado={v.liberado}
        fulfillment={v.fulfillment}
        pagamentoOk={v.pagamentoOk}
        faltam={v.faltam}
        etapaPendente={v.etapaPendente}
        acessos={v.acessos}
        ultimoSalvamento={v.ultimoSalvamento}
        podeIniciar={v.fulfillment === 'a_separar' && v.pagamentoOk}
      />
    </>
  );
}
