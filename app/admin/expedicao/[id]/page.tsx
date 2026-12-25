import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/session';
import { read, write } from '@/lib/data/repository';
import { expedicaoRetida } from '@/lib/domain/contestacao';
import { recusaDaAcao, RETIDA } from '@/lib/domain/orders';
import { exigeRastreio } from '@/lib/domain/shipping';
import * as Expedicao from '@/lib/services/fulfillment';
import { etapaPendenteRegistro, evaluateRegistro, pacotesDoPedido, unidadesDoPedido } from '@/lib/domain/packing';
import { fotosDisponiveis } from '@/lib/integrations/packing-photos';
import { Aviso, BadgeExpedicao, fotoDoItem, PageHead, Voltar } from '@/components/admin/ui';
import { dataHora } from '@/components/admin/format';
import { PackingFlow } from '@/components/admin/PackingFlow';
import { lerPeriodo } from '@/components/admin/periodo';
import styles from '@/app/admin/admin.module.css';

export const metadata = { title: 'Registro de expedição' };

export default async function RegistroExpedicao({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ periodo?: string }> }) {
  const periodo = lerPeriodo((await searchParams).periodo);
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
    // A página leva só rótulo e horário. A miniatura vem de uma rota própria, que confere a função a cada pedido.
    const pacotes = pacotesDoPedido(o).map((p) => {
      const reg = { checkedSkus: p.checkedSkus, photos: p.photos, released: p.released, trackingCode: p.trackingCode, semRastreio: !exigeRastreio(o) };
      const pendente = etapaPendenteRegistro(p.skus, reg, o.needsProtection);
      return {
        id: p.id,
        numero: p.numero,
        multiplo: p.multiplo,
        skus: p.skus,
        unidades: p.unidades,
        conferidas: p.conferidas,
        fotos: p.photos.map((f) => ({ id: f.id, step: f.step, sku: f.sku, label: f.label, takenAt: f.takenAt, imagem: !!f.dataUrl })),
        liberado: p.released,
        enviado: p.enviado,
        rastreio: p.trackingCode,
        entregador: p.courier?.name,
        faltam: evaluateRegistro(p.skus, reg, o.needsProtection).missing,
        etapaPendente: pendente,
        ultimoSalvamento: p.lastSavedAt,
      };
    });
    const ultimoSalvamento = pacotes.map((p) => p.ultimoSalvamento).filter(Boolean).sort().at(-1);
    const jaRegistrou = pacotes.some((p) => p.fotos.length > 0 || Object.values(p.conferidas).some((n) => n > 0));
    return {
      id: o.id,
      number: o.number,
      customerName: o.customerName,
      retirada: o.pickup?.instructions,
      comRastreio: exigeRastreio(o),
      endereco: `${o.address.street}, ${o.address.number}${o.address.complement ? `, ${o.address.complement}` : ''}, ${o.address.district}, ${o.address.city}/${o.address.uf}, CEP ${o.address.cep}`,
      itens: itens.map((i) => ({ src: fotoDoItem(s.products, i), sku: i.sku, name: i.name, optionsLabel: i.optionsLabel, qty: unidadesDoPedido(o.items)[i.sku] })),
      protecao: { exigida: o.needsProtection, daPeca: o.needsProtection && !o.protectionAddedBy },
      fulfillment: o.fulfillment,
      pagamentoOk,
      retida: expedicaoRetida(o),
      pacotes,
      podeDividir: !recusaDaAcao(o, 'dividir') && !o.packages?.length && !jaRegistrou && o.items.reduce((n, i) => n + i.qty, 0) >= 2,
      ultimoSalvamento,
      recusa: {
        iniciar: recusaDaAcao(o, 'iniciar'),
        registrar: recusaDaAcao(o, 'registrar'),
        enviar: recusaDaAcao(o, 'enviar'),
        disponivel: recusaDaAcao(o, 'disponivel'),
        reabrir: recusaDaAcao(o, 'reabrir'),
      },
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
      <Voltar href={`/admin/expedicao${periodo ? `?periodo=${periodo}` : ''}`}>Expedição</Voltar>
      <PageHead titulo={`Pedido #${v.number}`} texto={`${v.customerName}. ${v.pacotes.length > 1 ? `${v.pacotes.length} volumes` : 'Um volume'}. Operador: ${usuario.name}.`}>
        <BadgeExpedicao status={v.fulfillment} retirada={!!v.retirada} />
      </PageHead>

      {!v.pagamentoOk ? (
        <Aviso titulo="Conferência bloqueada">O pagamento não está aprovado ou está em conciliação.</Aviso>
      ) : null}
      {v.retida ? <Aviso titulo="Não envie este pedido">{RETIDA}</Aviso> : null}
      {!fotosOk ? (
        <Aviso tipo="erro" titulo="Fotos indisponíveis">
          O armazenamento privado das fotos ainda não está ligado. Sem as fotos, a expedição não é liberada.
        </Aviso>
      ) : null}

      <PackingFlow
        orderId={v.id}
        itens={v.itens}
        protecao={{ ...v.protecao, podeDispensar: !v.protecao.daPeca || usuario.roles.includes('gestao') }}
        retirada={!!v.retirada}
        comRastreio={v.comRastreio}
        recusa={v.recusa}
        pacotes={v.pacotes}
        podeDividir={v.podeDividir}
        fotosDisponiveis={fotosOk}
        fotosEmPrevia={fotosOk && emPrevia}
        acessos={v.acessos}
      />

      <section className={styles.secao} aria-labelledby="endereco-titulo">
        <h2 id="endereco-titulo">{v.retirada ? 'Retirada combinada' : 'Endereço para envio'}</h2>
        <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{v.retirada ?? v.endereco}</p>
        <p className={styles.nota}>{v.retirada ? '' : 'Não fotografe a etiqueta. '}{v.ultimoSalvamento ? `Último registro salvo em ${dataHora(v.ultimoSalvamento)}.` : 'Nenhum registro salvo ainda.'}</p>
      </section>
    </>
  );
}
