import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { Order, StoreState } from '@/lib/data/types';
import {
  bytesDoDataUrl,
  etapaPendenteRegistro,
  MAX_FOTO_BYTES,
  pacotesDoPedido,
  validarFotoDataUrl,
} from '@/lib/domain/packing';
import { fotosDisponiveis } from '@/lib/integrations/packing-photos';
import {
  definirVolumes,
  etapaPendenteExpedicao,
  iniciarSeparacao,
  liberarExpedicao,
  marcarEnviado,
  registrarFoto,
  reabrirSeparacao,
  salvarConferencia,
  salvarRastreio,
} from '@/lib/services/fulfillment';

const estadoLimpo = (): StoreState => structuredClone(createSeedState());
const ATOR = 'Expedição demonstração';
const AGORA = new Date('2026-12-23T12:00:00.000Z');
const PREVIA: NodeJS.ProcessEnv = { NODE_ENV: 'development' };
const PRODUCAO: NodeJS.ProcessEnv = { NODE_ENV: 'production' };
const SKU_A = 'CAM-LIN-MAR-M';
const SKU_B = 'BOL-COU-CAR';
const FOTO_PEQUENA = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

/** Data URL com o tamanho binário pedido (aproximado pelo comprimento do base64). Começa com cabeçalho JPEG válido. */
function fotoDeBytes(bytes: number): string {
  return `data:image/jpeg;base64,/9j/4A${'A'.repeat(Math.ceil((bytes * 4) / 3) - 6)}`;
}

/** Pedido 1042 do seed com um segundo item, para ter dois SKUs e poder dividir em volumes. */
function pedidoDoisItens(state: StoreState): Order {
  const o = state.orders.find((x) => x.number === 1042)!;
  o.items = [...o.items, { ...o.items[0], sku: SKU_B, name: 'Bolsa de couro', optionsLabel: '' }];
  Object.assign(o, {
    fulfillment: 'a_separar',
    carrier: 'Transportadora de teste',
    packing: { checkedSkus: [], photos: [], released: false },
    packages: undefined,
    needsProtection: false,
  });
  return o;
}

/** Conclui um volume inteiro (conferência, fotos, lacre e rastreio) sem liberar. */
function concluirVolume(state: StoreState, o: Order, volumeId: string, skus: string[], rastreio: string) {
  expect(salvarConferencia(state, o.id, skus, ATOR, AGORA, volumeId).ok).toBe(true);
  for (const sku of skus) {
    expect(registrarFoto(state, o.id, { step: 'fotos_produtos', sku, volumeId, dataUrl: FOTO_PEQUENA }, ATOR, AGORA, PREVIA).ok).toBe(true);
  }
  expect(registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', volumeId, dataUrl: FOTO_PEQUENA }, ATOR, AGORA, PREVIA).ok).toBe(true);
  expect(registrarFoto(state, o.id, { step: 'caixa_fechada', volumeId, dataUrl: FOTO_PEQUENA }, ATOR, AGORA, PREVIA).ok).toBe(true);
  expect(salvarRastreio(state, o.id, rastreio, ATOR, AGORA, volumeId).ok).toBe(true);
}

/** Pedido dividido em dois volumes, separação iniciada e nenhum volume registrado. */
function pedidoEmDoisVolumes(state: StoreState): Order {
  const o = pedidoDoisItens(state);
  expect(iniciarSeparacao(state, o.id, ATOR, AGORA).ok).toBe(true);
  expect(definirVolumes(state, o.id, [[SKU_A], [SKU_B]], ATOR, AGORA).ok).toBe(true);
  return o;
}

describe('divisão do pedido em volumes', () => {
  it('pedido sem volumes vira um volume só, com o registro atual', () => {
    const state = estadoLimpo();
    const o = state.orders.find((x) => x.number === 1042)!;
    const pacotes = pacotesDoPedido(o);
    expect(pacotes).toHaveLength(1);
    expect(pacotes[0]).toMatchObject({ id: 'principal', multiplo: false, skus: [SKU_A] });
  });

  it('exige de 2 volumes em diante, sem SKU repetido e sem volume vazio', () => {
    const state = estadoLimpo();
    const o = pedidoDoisItens(state);
    iniciarSeparacao(state, o.id, ATOR, AGORA);
    expect(definirVolumes(state, o.id, [[SKU_A, SKU_B]], ATOR, AGORA).ok).toBe(false);
    expect(definirVolumes(state, o.id, [[SKU_A], []], ATOR, AGORA).ok).toBe(false);
    expect(definirVolumes(state, o.id, [[SKU_A], [SKU_A, SKU_B]], ATOR, AGORA).ok).toBe(false);
    expect(definirVolumes(state, o.id, [[SKU_A], ['SKU-DE-OUTRO']], ATOR, AGORA).ok).toBe(false);
    expect(o.packages).toBeUndefined();
    expect(definirVolumes(state, o.id, [[SKU_A], [SKU_B]], ATOR, AGORA).ok).toBe(true);
    expect(o.packages?.map((p) => [p.numero, p.skus])).toEqual([
      [1, [SKU_A]],
      [2, [SKU_B]],
    ]);
  });

  it('não divide depois que já há conferência ou foto', () => {
    const state = estadoLimpo();
    const o = pedidoDoisItens(state);
    iniciarSeparacao(state, o.id, ATOR, AGORA);
    salvarConferencia(state, o.id, [SKU_A], ATOR, AGORA);
    expect(definirVolumes(state, o.id, [[SKU_A], [SKU_B]], ATOR, AGORA).ok).toBe(false);
  });

  it('conferência de um volume não vale para o outro', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    expect(salvarConferencia(state, o.id, [SKU_B], ATOR, AGORA, 'vol-1').ok).toBe(false);
    expect(salvarConferencia(state, o.id, [SKU_A], ATOR, AGORA, 'vol-1').ok).toBe(true);
    expect(o.packages?.find((p) => p.id === 'vol-1')?.checkedSkus).toEqual([SKU_A]);
    expect(o.packages?.find((p) => p.id === 'vol-2')?.checkedSkus).toEqual([]);
  });

  it('com volumes, a ação exige dizer qual volume', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    const r = salvarConferencia(state, o.id, [SKU_A], ATOR, AGORA);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toMatch(/volume/i);
  });

  it('cada volume é liberado sozinho; o pedido só fica embalado com todos liberados', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    concluirVolume(state, o, 'vol-1', [SKU_A], 'AA111111111BR');
    expect(liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-1').ok).toBe(true);
    expect(o.fulfillment).toBe('em_separacao');
    expect(o.packages?.[0].released).toBe(true);
    expect(o.packages?.[1].released).toBe(false);
    concluirVolume(state, o, 'vol-2', [SKU_B], 'BB222222222BR');
    expect(liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-2').ok).toBe(true);
    expect(o.fulfillment).toBe('embalado');
  });

  it('volume sem rastreio não libera e a pendência aponta a etapa 4 do volume', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    salvarConferencia(state, o.id, [SKU_A], ATOR, AGORA, 'vol-1');
    registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU_A, volumeId: 'vol-1', dataUrl: FOTO_PEQUENA }, ATOR, AGORA, PREVIA);
    registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', volumeId: 'vol-1', dataUrl: FOTO_PEQUENA }, ATOR, AGORA, PREVIA);
    registrarFoto(state, o.id, { step: 'caixa_fechada', volumeId: 'vol-1', dataUrl: FOTO_PEQUENA }, ATOR, AGORA, PREVIA);
    const r = liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-1');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erro).toMatch(/rastreio/i);
      expect(r.etapa).toBe('caixa_fechada');
    }
    expect(etapaPendenteExpedicao(o)?.rotulo).toMatch(/^Volume 1, etapa 4 · /);
  });

  it('envio por volume: cada um com rastreio próprio; pedido enviado só com todos', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    concluirVolume(state, o, 'vol-1', [SKU_A], 'AA111111111BR');
    concluirVolume(state, o, 'vol-2', [SKU_B], 'BB222222222BR');
    liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-1');
    liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-2');
    expect(marcarEnviado(state, o.id, { trackingCode: 'AA111111111BR', postado: true }, ATOR, AGORA).ok).toBe(false);
    expect(marcarEnviado(state, o.id, { trackingCode: 'AA111111111BR', postado: false, volumeId: 'vol-1' }, ATOR, AGORA).ok).toBe(false);
    expect(marcarEnviado(state, o.id, { trackingCode: 'AA111111111BR', postado: true, volumeId: 'vol-1' }, ATOR, AGORA).ok).toBe(true);
    expect(o.fulfillment).toBe('embalado');
    expect(marcarEnviado(state, o.id, { trackingCode: 'AA111111111BR', postado: true, volumeId: 'vol-1' }, ATOR, AGORA).ok).toBe(false);
    expect(marcarEnviado(state, o.id, { trackingCode: 'BB222222222BR', postado: true, volumeId: 'vol-2' }, ATOR, AGORA).ok).toBe(true);
    expect(o.fulfillment).toBe('enviado');
    expect(o.packages?.map((p) => p.trackingCode)).toEqual(['AA111111111BR', 'BB222222222BR']);
    expect(etapaPendenteExpedicao(o)).toBeNull();
  });

  it('reabrir um volume liberado não mexe no outro', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    concluirVolume(state, o, 'vol-1', [SKU_A], 'AA111111111BR');
    concluirVolume(state, o, 'vol-2', [SKU_B], 'BB222222222BR');
    liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-1');
    liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-2');
    expect(reabrirSeparacao(state, o.id, 'Etiqueta trocada', ATOR, AGORA, 'vol-1').ok).toBe(true);
    expect(o.packages?.[0].released).toBe(false);
    expect(o.packages?.[1].released).toBe(true);
    expect(o.fulfillment).toBe('em_separacao');
  });
});

describe('fotos do registro', () => {
  it('aceita JPEG pequeno e recusa acima de 300 KB e tipo que não é imagem', () => {
    expect(validarFotoDataUrl(FOTO_PEQUENA)).toBeNull();
    expect(validarFotoDataUrl(fotoDeBytes(MAX_FOTO_BYTES))).toBeNull();
    expect(validarFotoDataUrl(fotoDeBytes(MAX_FOTO_BYTES + 1))).toMatch(/300 KB/);
    expect(validarFotoDataUrl('data:text/plain;base64,AAAA')).toMatch(/JPEG, PNG ou WebP/);
    expect(bytesDoDataUrl('data:image/png;base64,AAAA')).toBe(3);
  });

  it('foto comprimida fica guardada no estado da prévia', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    salvarConferencia(state, o.id, [SKU_A], ATOR, AGORA, 'vol-1');
    const r = registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU_A, volumeId: 'vol-1', dataUrl: FOTO_PEQUENA }, ATOR, AGORA, PREVIA);
    expect(r.ok).toBe(true);
    expect(o.packages?.[0].photos[0].dataUrl).toBe(FOTO_PEQUENA);
  });

  it('a mesma requisição repetida não cria segundo registro, e uma foto nova substitui com registro', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    salvarConferencia(state, o.id, [SKU_A], ATOR, AGORA, 'vol-1');
    const produto = { step: 'fotos_produtos' as const, sku: SKU_A, volumeId: 'vol-1' };
    const enviar = (foto: Parameters<typeof registrarFoto>[2], minutos: number) =>
      registrarFoto(state, o.id, foto, ATOR, new Date(AGORA.getTime() + minutos * 60_000), PREVIA);
    enviar({ ...produto, dataUrl: FOTO_PEQUENA }, 0);
    const primeira = structuredClone(o);
    const auditoria = state.audit.length;

    expect(enviar({ ...produto, dataUrl: FOTO_PEQUENA }, 1).ok).toBe(true);
    expect(o).toEqual(primeira);
    expect(state.audit.length).toBe(auditoria);

    // "Repetir a foto" com outra captura: troca a imagem e fica no histórico.
    expect(enviar({ ...produto, dataUrl: fotoDeBytes(60) }, 2).ok).toBe(true);
    expect(o.packages?.[0].photos).toHaveLength(1);
    expect(o.packages?.[0].photos[0].id).not.toBe(primeira.packages?.[0].photos[0].id);
    expect(o.events.length).toBe(primeira.events.length + 1);

    // A mesma imagem em outra etapa é outro registro.
    const eventos = o.events.length;
    expect(enviar({ step: 'caixa_aberta', tipo: 'geral', volumeId: 'vol-1', dataUrl: fotoDeBytes(60) }, 3).ok).toBe(true);
    expect(enviar({ step: 'caixa_aberta', tipo: 'geral', volumeId: 'vol-1', dataUrl: fotoDeBytes(60) }, 4).ok).toBe(true);
    expect(o.events.length).toBe(eventos + 1);
  });

  it('foto acima de 300 KB é recusada e nada é gravado', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    salvarConferencia(state, o.id, [SKU_A], ATOR, AGORA, 'vol-1');
    const r = registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU_A, volumeId: 'vol-1', dataUrl: fotoDeBytes(MAX_FOTO_BYTES + 1) }, ATOR, AGORA, PREVIA);
    expect(r.ok).toBe(false);
    expect(o.packages?.[0].photos).toEqual([]);
  });

  it('em produção a foto é recusada com mensagem clara e nada é gravado', () => {
    expect(fotosDisponiveis(PRODUCAO)).toBe(false);
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    salvarConferencia(state, o.id, [SKU_A], ATOR, AGORA, 'vol-1');
    const r = registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU_A, volumeId: 'vol-1', dataUrl: FOTO_PEQUENA }, ATOR, AGORA, PRODUCAO);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toMatch(/armazenamento de fotos/i);
    expect(o.packages?.[0].photos).toEqual([]);
  });

  it('BOSSA_PREVIEW=1 em produção libera a prévia, identificada como simulação', () => {
    expect(fotosDisponiveis({ NODE_ENV: 'production', BOSSA_PREVIEW: '1' })).toBe(true);
    expect(fotosDisponiveis(PREVIA)).toBe(true);
  });
});

describe('etapa 4: caixa fechada exige lacre e rastreio separado', () => {
  it('pendência muda para a etapa 4 até haver rastreio, mesmo com o lacre', () => {
    const foto = { id: 'p', step: 'caixa_fechada' as const, label: 'lacre', takenAt: 'x' };
    const geral = { id: 'g', step: 'caixa_aberta' as const, label: 'geral', takenAt: 'x' };
    const produto = { id: 'f', step: 'fotos_produtos' as const, sku: SKU_A, label: 'Produto', takenAt: 'x' };
    const base = { checkedSkus: [SKU_A], photos: [produto, geral, foto], released: false };
    expect(etapaPendenteRegistro([SKU_A], base, false)?.etapa).toBe('caixa_fechada');
    expect(etapaPendenteRegistro([SKU_A], { ...base, trackingCode: 'BR123456789' }, false)).toBeNull();
  });
});
