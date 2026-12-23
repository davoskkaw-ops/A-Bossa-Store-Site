import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/session';
import { read, write } from '@/lib/data/repository';
import * as Expedicao from '@/lib/services/fulfillment';
import { etapaPendenteRegistro, evaluateRegistro, pacotesDoPedido } from '@/lib/domain/packing';
import { skusDoPedido } from '@/lib/services/fulfillment';
import { fotosDisponiveis } from '@/lib/integrations/packing-photos';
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

  const fotosOk = fotosDisponiveis(process.env);
  const emPrevia = process.env.NODE_ENV !== 'production';

  const v = await read((s) => {
    const o = s.orders.find((x) => x.id === id);
    if (!o) return null;
    const itens = Array.from(new Map(o.items.map((i) => [i.sku, i])).values());
    const pagamentoOk = o.payment.status === 'aprovado' && !o.reconciliationNeeded;
    // Os originais das fotos nunca vão para o navegador: só rótulo, horário e a imagem comprimida no servidor.
    const pacotes = pacotesDoPedido(o).map((p) => {
      const reg = { checkedSkus: p.checkedSkus, photos: p.photos, released: p.released, trackingCode: p.trackingCode };
      const pendente = etapaPendenteRegistro(p.skus, reg, o.needsProtection);
      return {
        id: p.id,
        numero: p.numero,
        multiplo: p.multiplo,
        skus: p.skus,
        marcados: p.checkedSkus,
        fotos: p.photos.map((f) => ({ id: f.id, step: f.step, sku: f.sku, label: f.label, takenAt: f.takenAt })),
        liberado: p.released,
        enviado: p.enviado,
        rastreio: p.trackingCode,
        faltam: evaluateRegistro(p.skus, reg, o.needsProtection).missing,
        etapaPendente: pendente,
        ultimoSalvamento: p.lastSavedAt,
      };
    });
    const ultimoSalvamento = pacotes.map((p) => p.ultimoSalvamento).filter(Boolean).sort().at(-1);
    const jaRegistrou = pacotes.some((p) => p.marcados.length > 0 || p.fotos.length > 0);
    return {
      id: o.id,
      number: o.number,
      customerName: o.customerName,
      endereco: `${o.address.street}, ${o.address.number}${o.address.complement ? `, ${o.address.complement}` : ''} · ${o.address.district} · ${o.address.city}/${o.address.uf} · CEP ${o.address.cep}`,
      itens: itens.map((i) => ({ sku: i.sku, name: i.name, optionsLabel: i.optionsLabel, qty: i.qty })),
      skus: skusDoPedido(o),
      precisaProtecao: o.needsProtection,
      fulfillment: o.fulfillment,
      pagamentoOk,
      pacotes,
      multiplo: !!o.packages?.length,
      podeDividir:
        o.fulfillment === 'em_separacao' && pagamentoOk && !o.packages?.length && !jaRegistrou && skusDoPedido(o).length >= 2,
      ultimoSalvamento,
      podeIniciar: o.fulfillment === 'a_separar' && pagamentoOk,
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
      {fotosOk && emPrevia ? (
        <Pendencia>
          Prévia (simulação): as fotos são comprimidas no aparelho, até 300 KB, e guardadas só no estado desta prévia.
          O armazenamento privado dos originais ainda não está ligado.
        </Pendencia>
      ) : null}
      {!fotosOk ? (
        <Pendencia>
          Armazenamento de fotos indisponível neste ambiente. Nenhuma foto pode ser registrada, e a expedição não é liberada
          até o armazenamento privado ser ligado.
        </Pendencia>
      ) : null}

      <section className="panel" style={{ marginBottom: 16 }} aria-labelledby="endereco-titulo">
        <h2 id="endereco-titulo" className="h3" style={{ fontSize: 20 }}>Endereço para envio</h2>
        <p style={{ margin: '6px 0 0' }}>{v.endereco}</p>
      </section>

      <PackingFlow
        orderId={v.id}
        itens={v.itens}
        skus={v.skus}
        precisaProtecao={v.precisaProtecao}
        fulfillment={v.fulfillment}
        pagamentoOk={v.pagamentoOk}
        pacotes={v.pacotes}
        multiplo={v.multiplo}
        podeDividir={v.podeDividir}
        fotosDisponiveis={fotosOk}
        fotosEmPrevia={fotosOk && emPrevia}
        acessos={v.acessos}
        podeIniciar={v.podeIniciar}
      />
    </>
  );
}
