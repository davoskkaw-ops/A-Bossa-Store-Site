import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { FulfillmentStatus, Order, Packing, StoreState } from '@/lib/data/types';
import {
  cancelarPedido,
  definirVolumes,
  iniciarSeparacao,
  liberarExpedicao,
  marcarDisponivelParaRetirada,
  marcarEntregue,
  marcarEnviado,
  reabrirSeparacao,
  registrarFoto,
  salvarConferencia,
  salvarRastreio,
  type Resultado,
} from '@/lib/services/fulfillment';

const ATOR = 'Expedição demonstração';
const AGORA = new Date('2026-12-24T12:00:00.000Z');
const CAMISA = 'CAM-LIN-MAR-M';
const BOLSA = 'BOL-COU-CAF';
const RASTREIO = 'AB123456789BR';
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

const SITUACOES: FulfillmentStatus[] = ['a_separar', 'em_separacao', 'embalado', 'enviado', 'entregue', 'cancelado'];
type Acao =
  | 'iniciar separação' | 'dividir em volumes' | 'conferência' | 'foto' | 'rastreio' | 'liberar'
  | 'enviar' | 'disponível para retirada' | 'entregue ou retirado' | 'reabrir' | 'cancelar';

/** Cada ação com tudo o que ela pede já pronto: o que decide é só a situação do pedido. */
const ACOES: Record<Acao, (s: StoreState, id: string) => Resultado> = {
  'iniciar separação': (s, id) => iniciarSeparacao(s, id, ATOR, AGORA),
  'dividir em volumes': (s, id) => definirVolumes(s, id, [[CAMISA], [BOLSA]], ATOR, AGORA),
  conferência: (s, id) => salvarConferencia(s, id, [CAMISA], ATOR, AGORA),
  foto: (s, id) => registrarFoto(s, id, { step: 'fotos_produtos', sku: CAMISA, dataUrl: FOTO.replace('Rg==', 'Rk==') }, ATOR, AGORA),
  rastreio: (s, id) => salvarRastreio(s, id, 'CD123456789BR', ATOR, AGORA),
  liberar: (s, id) => liberarExpedicao(s, id, ATOR, AGORA),
  enviar: (s, id) => marcarEnviado(s, id, { trackingCode: RASTREIO, entregador: 'João Silva', postado: true }, ATOR, AGORA),
  'disponível para retirada': (s, id) => marcarDisponivelParaRetirada(s, id, ATOR, AGORA),
  'entregue ou retirado': (s, id) => marcarEntregue(s, id, ATOR, AGORA),
  reabrir: (s, id) => reabrirSeparacao(s, id, 'Peça trocada', ATOR, AGORA),
  cancelar: (s, id) => cancelarPedido(s, id, 'Cliente desistiu', ATOR, AGORA),
};

/** Para onde cada ação leva o pedido pago. Situação ausente = a ação é recusada. */
type Linha = Partial<Record<FulfillmentStatus, FulfillmentStatus>>;
const EM_SEPARACAO: Linha = { em_separacao: 'em_separacao' };
const ENTREGA: Record<Acao, Linha> = {
  'iniciar separação': { a_separar: 'em_separacao' },
  'dividir em volumes': EM_SEPARACAO,
  conferência: EM_SEPARACAO,
  foto: EM_SEPARACAO,
  rastreio: EM_SEPARACAO,
  liberar: { em_separacao: 'embalado' },
  enviar: { embalado: 'enviado' },
  'disponível para retirada': {},
  'entregue ou retirado': { enviado: 'entregue' },
  reabrir: { embalado: 'em_separacao' },
  cancelar: {},
};
/** A própria loja entrega: não há código de rastreio a registrar. */
const ENTREGA_DA_LOJA: Record<Acao, Linha> = { ...ENTREGA, rastreio: {} };
const RETIRADA: Record<Acao, Linha> = {
  ...ENTREGA,
  'dividir em volumes': {},
  rastreio: {},
  enviar: {},
  'disponível para retirada': { embalado: 'enviado' },
};

const registro = (completo: boolean, released: boolean, skus = [CAMISA, BOLSA]): Packing => ({
  checkedSkus: completo ? skus : [],
  photos: completo
    ? [
        ...skus.map((sku) => ({ id: `ph-${sku}`, step: 'fotos_produtos' as const, sku, label: `Produto ${sku}`, takenAt: 'x', dataUrl: FOTO })),
        { id: 'ph-geral', step: 'caixa_aberta' as const, label: 'geral', takenAt: 'x', dataUrl: FOTO },
        { id: 'ph-lacre', step: 'caixa_fechada' as const, label: 'lacre', takenAt: 'x', dataUrl: FOTO },
      ]
    : [],
  released,
});

type Modo = 'transportadora' | 'loja' | 'retirada';

function pedido(state: StoreState, situacao: FulfillmentStatus, modo: Modo, completo: boolean): Order {
  const o = state.orders.find((x) => x.number === 1042)!;
  const bolsa = state.orders.find((x) => x.number === 1040)!.items[0];
  const liberado = situacao === 'embalado' || situacao === 'enviado' || situacao === 'entregue';
  Object.assign(o, {
    items: [o.items[0], bolsa],
    fulfillment: situacao,
    pickup: modo === 'retirada' ? { instructions: 'Combine o horário.' } : undefined,
    carrier: modo === 'transportadora' ? 'Transportadora de teste' : undefined,
    trackingCode: modo === 'transportadora' && completo ? RASTREIO : undefined,
    packing: registro(completo, liberado),
    needsProtection: false,
  } satisfies Partial<Order>);
  return o;
}

const novo = (): StoreState => structuredClone(createSeedState());

describe.each([
  ['transportadora', ENTREGA],
  ['loja', ENTREGA_DA_LOJA],
  ['retirada', RETIRADA],
] as const)('P1: tabela de situações da expedição, pedido por %s', (modo, tabela) => {
  const retirada = modo === 'retirada';
  for (const acao of Object.keys(ACOES) as Acao[]) {
    for (const situacao of SITUACOES) {
      const destino = tabela[acao][situacao];
      it(`${acao} em "${situacao}": ${destino ? `leva a "${destino}"` : 'recusada'}`, () => {
        const state = novo();
        // Dividir só cabe antes de qualquer registro; as outras ações recebem o registro completo.
        const comRegistro = acao !== 'dividir em volumes' && situacao !== 'a_separar';
        const o = pedido(state, situacao, modo, comRegistro);
        const antes = structuredClone(state);
        const r = ACOES[acao](state, o.id);
        expect(r.ok).toBe(!!destino);
        if (destino) {
          expect(o.fulfillment).toBe(destino);
          expect(o.events.length).toBeGreaterThan(antes.orders.find((x) => x.id === o.id)!.events.length);
        } else {
          expect(state).toEqual(antes);
          expect(!r.ok && r.erro.length).toBeGreaterThan(15);
        }
      });
    }
  }

  it('pagamento não aprovado ou em conciliação para toda a expedição', () => {
    const daExpedicao = (Object.keys(ACOES) as Acao[]).filter((a) => a !== 'cancelar' && a !== 'entregue ou retirado');
    for (const impedimento of [{ reconciliationNeeded: true }, { pagamento: 'pendente' as const }]) {
      for (const acao of daExpedicao) {
        for (const situacao of ['a_separar', 'em_separacao', 'embalado'] as const) {
          const state = novo();
          const o = pedido(state, situacao, modo, acao !== 'dividir em volumes' && situacao !== 'a_separar');
          if ('pagamento' in impedimento) o.payment.status = 'pendente';
          else o.reconciliationNeeded = true;
          const antes = structuredClone(state);
          expect(ACOES[acao](state, o.id).ok, `${acao} em ${situacao}`).toBe(false);
          expect(state).toEqual(antes);
        }
      }
    }
  });

  it('a mesma ação pedida duas vezes não estraga o pedido', () => {
    const state = novo();
    const o = pedido(state, 'a_separar', modo, false);
    const passo = (acao: Acao) => {
      expect(ACOES[acao](state, o.id).ok).toBe(true);
      const depois = structuredClone(state);
      expect(ACOES[acao](state, o.id).ok).toBe(false);
      expect(state).toEqual(depois);
    };
    passo('iniciar separação');
    o.packing = registro(true, false);
    if (modo === 'transportadora') o.trackingCode = RASTREIO;
    passo('liberar');
    // Outra aba, ainda com a tela antiga.
    expect(ACOES['iniciar separação'](state, o.id).ok).toBe(false);
    expect(o).toMatchObject({ fulfillment: 'embalado', packing: { released: true } });
    passo(retirada ? 'disponível para retirada' : 'enviar');
    passo('entregue ou retirado');
    expect(o.fulfillment).toBe('entregue');
  });
});

describe('P1: pedido em volumes', () => {
  function emVolumes(state: StoreState, situacao: FulfillmentStatus): Order {
    const o = pedido(state, situacao, 'transportadora', false);
    o.packing = registro(false, false);
    o.packages = [
      { id: 'vol-1', numero: 1, skus: [CAMISA], trackingCode: RASTREIO, shippedAt: 'x', ...registro(true, true, [CAMISA]) },
      { id: 'vol-2', numero: 2, skus: [BOLSA], trackingCode: 'CD123456789BR', ...registro(true, true, [BOLSA]) },
    ];
    return o;
  }

  it('volume liberado de pedido cancelado não reabre nem é enviado', () => {
    const state = novo();
    const o = emVolumes(state, 'cancelado');
    const antes = structuredClone(state);
    expect(reabrirSeparacao(state, o.id, 'Peça trocada', ATOR, AGORA, 'vol-2').ok).toBe(false);
    expect(marcarEnviado(state, o.id, { trackingCode: 'CD123456789BR', postado: true, volumeId: 'vol-2' }, ATOR, AGORA).ok).toBe(false);
    expect(state).toEqual(antes);
  });

  it('em conciliação, ou com o pagamento estornado, o volume que falta não sai', () => {
    for (const impedimento of ['conciliacao', 'estornado']) {
      const state = novo();
      const o = emVolumes(state, 'embalado');
      if (impedimento === 'conciliacao') o.reconciliationNeeded = true;
      else o.payment.status = 'estornado';
      expect(marcarEnviado(state, o.id, { trackingCode: 'CD123456789BR', postado: true, volumeId: 'vol-2' }, ATOR, AGORA).ok).toBe(false);
    }
  });

  it('volume liberado e ainda não enviado sai ou reabre; o já enviado, não', () => {
    const state = novo();
    const o = emVolumes(state, 'embalado');
    expect(reabrirSeparacao(state, o.id, 'Peça trocada', ATOR, AGORA, 'vol-1').ok).toBe(false);
    expect(iniciarSeparacao(state, o.id, ATOR, AGORA).ok).toBe(false);
    expect(reabrirSeparacao(state, o.id, 'Peça trocada', ATOR, AGORA, 'vol-2').ok).toBe(true);
    expect(o.fulfillment).toBe('em_separacao');
    expect(liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-2').ok).toBe(true);
    expect(marcarEnviado(state, o.id, { trackingCode: 'CD123456789BR', postado: true, volumeId: 'vol-2' }, ATOR, AGORA).ok).toBe(true);
    expect(o.fulfillment).toBe('enviado');
  });
});

describe('P1: cancelamento', () => {
  it('só cabe em pedido à espera de pagamento', () => {
    const caso = (status: Order['payment']['status'], situacao: FulfillmentStatus) => {
      const state = novo();
      const o = pedido(state, situacao, 'transportadora', false);
      o.payment.status = status;
      return cancelarPedido(state, o.id, 'Cliente desistiu', ATOR, AGORA).ok;
    };
    expect(caso('pendente', 'a_separar')).toBe(true);
    expect(caso('aprovado', 'a_separar')).toBe(false);
    // Estorno com parte já enviada: quem encerra o pedido é a conciliação, que devolve as peças ao estoque.
    expect(caso('estornado', 'em_separacao')).toBe(false);
    expect(caso('expirado', 'cancelado')).toBe(false);
  });
});
