// Relatório da expedição de um pedido: volumes, itens, quem fez, quando, rastreio, fotos atuais e histórico.
// Sem endereço nem telefone: quem analisa a embalagem não precisa deles.
import type { Order, OrderEvent } from '@/lib/data/types';
import { fotosDoPedido } from './fotos-expedicao';
import { pacotesDoPedido, skusUnicos } from './packing';

const DA_EXPEDICAO = /separação|conferência|foto registrada|código de rastreio registrado|expedição liberada|marcado como|saiu para entrega|pedido dividido/i;

type Marco = Pick<OrderEvent, 'at' | 'actor'> | null;

/** Último registro do histórico que começa com o texto dado. */
function marco(o: Order, inicio: string): Marco {
  const e = o.events.filter((x) => x.text.startsWith(inicio)).at(-1);
  return e ? { at: e.at, actor: e.actor } : null;
}

export function relatorioDaExpedicao(o: Order) {
  const fotos = fotosDoPedido(o);
  const volumes = pacotesDoPedido(o).map((p) => {
    const prefixo = p.multiplo ? `Volume ${p.numero} · ` : '';
    return {
      numero: p.numero,
      itens: skusUnicos(o.items.filter((i) => p.skus.includes(i.sku))).map((sku) => {
        const iguais = o.items.filter((i) => i.sku === sku);
        return { sku, name: iguais[0].name, optionsLabel: iguais[0].optionsLabel, qty: iguais.reduce((s, i) => s + i.qty, 0), conferido: p.checkedSkus.includes(sku) };
      }),
      rastreio: p.trackingCode,
      liberado: p.released ? marco(o, `${prefixo}expedição liberada`) : null,
      entregador: p.courier?.name,
      saida: p.enviado ? marco(o, `${prefixo}saiu para entrega`) ?? marco(o, `${prefixo}marcado como enviado`) ?? marco(o, 'marcado como disponível') : null,
      fotos: fotos.filter((f) => f.volume === p.numero),
    };
  });
  return {
    volumes,
    inicio: marco(o, 'separação iniciada'),
    entrega: o.fulfillment === 'entregue' ? marco(o, 'marcado como entregue') ?? marco(o, 'marcado como retirado') : null,
    operadores: [...new Set(o.events.filter((e) => DA_EXPEDICAO.test(e.text)).map((e) => e.actor))],
    historico: o.events.filter((e) => !e.soGestao).map(({ at, actor, text }) => ({ at, actor, text })),
  };
}
