import { beforeEach, describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import { getState, resetState } from '@/lib/data/store';
import type { Order, StoreState } from '@/lib/data/types';
import { validarFotoDataUrl } from '@/lib/domain/packing';
import {
  definirVolumes,
  iniciarSeparacao,
  liberarExpedicao,
  marcarEnviado,
  registrarFoto,
  reabrirSeparacao,
  resolverConciliacao,
  salvarConferencia,
  salvarRastreio,
} from '@/lib/services/fulfillment';
import { applyPaymentEvent } from '@/lib/services/payments';

const estadoLimpo = (): StoreState => structuredClone(createSeedState());
const ATOR = 'Expedição demonstração';
const AGORA = new Date('2026-12-23T12:00:00.000Z');
const PREVIA: NodeJS.ProcessEnv = { NODE_ENV: 'development' };
const SKU_A = 'CAM-LIN-MAR-M';
const SKU_B = 'BOL-COU-CAR';
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

/** Pedido 1042 do seed com um segundo item (bolsa, produto próprio), pago, com estoque baixado e sem registro. */
function pedidoDoisItens(state: StoreState): Order {
  const o = state.orders.find((x) => x.number === 1042)!;
  o.items = [
    ...o.items,
    { ...o.items[0], productId: 'p-bolsa-couro', variantId: SKU_B, sku: SKU_B, name: 'Bolsa de couro', optionsLabel: 'Caramelo' },
  ];
  Object.assign(o, {
    fulfillment: 'a_separar',
    carrier: 'Transportadora de teste',
    reconciliationNeeded: false,
    stockConsumed: true,
    needsProtection: false,
    packing: { checkedSkus: [], photos: [], released: false },
    packages: undefined,
    trackingCode: undefined,
  });
  o.payment.status = 'aprovado';
  return o;
}

function pedidoEmDoisVolumes(state: StoreState): Order {
  const o = pedidoDoisItens(state);
  expect(iniciarSeparacao(state, o.id, ATOR, AGORA).ok).toBe(true);
  expect(definirVolumes(state, o.id, [[SKU_A], [SKU_B]], ATOR, AGORA).ok).toBe(true);
  return o;
}

/** Conclui um volume (conferência, fotos com imagem, lacre e rastreio), sem liberar. */
function concluirVolume(state: StoreState, o: Order, volumeId: string, skus: string[], rastreio: string) {
  expect(salvarConferencia(state, o.id, skus, ATOR, AGORA, volumeId).ok).toBe(true);
  for (const sku of skus) {
    expect(registrarFoto(state, o.id, { step: 'fotos_produtos', sku, volumeId, dataUrl: FOTO }, ATOR, AGORA, PREVIA).ok).toBe(true);
  }
  expect(registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', volumeId, dataUrl: FOTO }, ATOR, AGORA, PREVIA).ok).toBe(true);
  expect(registrarFoto(state, o.id, { step: 'caixa_fechada', volumeId, dataUrl: FOTO }, ATOR, AGORA, PREVIA).ok).toBe(true);
  expect(salvarRastreio(state, o.id, rastreio, ATOR, AGORA, volumeId).ok).toBe(true);
}

/** Estado global da prévia: pedido em dois volumes, com o volume 1 já enviado e o volume 2 ainda na mesa. */
function pedidoComVolumeEnviado(): Order {
  resetState();
  const state = getState();
  const o = pedidoEmDoisVolumes(state);
  concluirVolume(state, o, 'vol-1', [SKU_A], 'AA111111111BR');
  expect(liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-1').ok).toBe(true);
  expect(marcarEnviado(state, o.id, { trackingCode: 'AA111111111BR', postado: true, volumeId: 'vol-1' }, ATOR, AGORA).ok).toBe(true);
  return o;
}

function estoque(sku: string): number {
  return getState().products.flatMap((p) => p.variants).find((v) => v.sku === sku)!.stock;
}

describe('estorno após envio parcial (E1)', () => {
  beforeEach(() => resetState());

  it('com volume já enviado, não repõe estoque, não cancela e manda o pedido para conciliação', async () => {
    const o = pedidoComVolumeEnviado();
    const antesA = estoque(SKU_A);
    const antesB = estoque(SKU_B);
    const r = await applyPaymentEvent({ eventId: 'evt-est-parcial-1', orderId: o.id, status: 'estornado' }, AGORA);
    expect(r.ok).toBe(true);
    expect(o.payment.status).toBe('estornado');
    expect(o.reconciliationNeeded).toBe(true);
    expect(o.fulfillment).toBe('em_separacao');
    expect(o.stockConsumed).toBe(true);
    expect(estoque(SKU_A)).toBe(antesA);
    expect(estoque(SKU_B)).toBe(antesB);
    expect(o.events.map((e) => e.text)).toContain('Pagamento estornado depois do envio de parte do pedido. A loja está conferindo.');
    expect(o.events.map((e) => e.text)).not.toContain('Pagamento estornado.');
  });

  it('conciliação manual com estornar repõe só o que não saiu no volume enviado', async () => {
    const o = pedidoComVolumeEnviado();
    await applyPaymentEvent({ eventId: 'evt-est-parcial-2', orderId: o.id, status: 'estornado' }, AGORA);
    const antesA = estoque(SKU_A);
    const antesB = estoque(SKU_B);
    const res = resolverConciliacao(getState(), o.id, 'estornar', 'Cliente desistiu do restante', ATOR, AGORA);
    expect(res.ok).toBe(true);
    expect(estoque(SKU_A)).toBe(antesA);
    expect(estoque(SKU_B)).toBe(antesB + 1);
    expect(o.payment.status).toBe('estornado');
    expect(o.fulfillment).toBe('cancelado');
    expect(o.reconciliationNeeded).toBe(false);
    expect(o.stockConsumed).toBe(false);
  });

  it('sem volume enviado, o estorno segue repondo tudo e cancelando o pedido', async () => {
    resetState();
    const state = getState();
    const o = pedidoDoisItens(state);
    const antesA = estoque(SKU_A);
    const antesB = estoque(SKU_B);
    const r = await applyPaymentEvent({ eventId: 'evt-est-sem-envio', orderId: o.id, status: 'estornado' }, AGORA);
    expect(r.ok).toBe(true);
    expect(estoque(SKU_A)).toBe(antesA + 1);
    expect(estoque(SKU_B)).toBe(antesB + 1);
    expect(o.fulfillment).toBe('cancelado');
    expect(o.reconciliationNeeded).toBeFalsy();
    expect(o.events.map((e) => e.text)).toContain('Pagamento estornado.');
  });
});

describe('rastreio do pedido com volumes (E2)', () => {
  it('ao sair o último volume, o pedido guarda os rastreios na ordem do volume', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    concluirVolume(state, o, 'vol-1', [SKU_A], 'AA111111111BR');
    concluirVolume(state, o, 'vol-2', [SKU_B], 'BB222222222BR');
    expect(liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-1').ok).toBe(true);
    expect(liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-2').ok).toBe(true);
    // O volume 2 sai primeiro: o pedido ainda não tem rastreio consolidado.
    expect(marcarEnviado(state, o.id, { trackingCode: 'BB222222222BR', postado: true, volumeId: 'vol-2' }, ATOR, AGORA).ok).toBe(true);
    expect(o.trackingCode).toBeUndefined();
    expect(marcarEnviado(state, o.id, { trackingCode: 'AA111111111BR', postado: true, volumeId: 'vol-1' }, ATOR, AGORA).ok).toBe(true);
    expect(o.fulfillment).toBe('enviado');
    expect(o.trackingCode).toBe('AA111111111BR, BB222222222BR');
  });

  it('códigos repetidos entre volumes aparecem uma vez só', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    concluirVolume(state, o, 'vol-1', [SKU_A], 'AA111111111BR');
    concluirVolume(state, o, 'vol-2', [SKU_B], 'AA111111111BR');
    liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-1');
    liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-2');
    marcarEnviado(state, o.id, { trackingCode: 'AA111111111BR', postado: true, volumeId: 'vol-1' }, ATOR, AGORA);
    expect(marcarEnviado(state, o.id, { trackingCode: 'AA111111111BR', postado: true, volumeId: 'vol-2' }, ATOR, AGORA).ok).toBe(true);
    expect(o.trackingCode).toBe('AA111111111BR');
  });

  it('dividir o pedido limpa o rastreio de nível de pedido que existia antes', () => {
    const state = estadoLimpo();
    const o = pedidoDoisItens(state);
    expect(iniciarSeparacao(state, o.id, ATOR, AGORA).ok).toBe(true);
    expect(salvarRastreio(state, o.id, 'ZZ999999999BR', ATOR, AGORA).ok).toBe(true);
    expect(o.trackingCode).toBe('ZZ999999999BR');
    expect(definirVolumes(state, o.id, [[SKU_A], [SKU_B]], ATOR, AGORA).ok).toBe(true);
    expect(o.trackingCode).toBeUndefined();
  });
});

describe('foto sem imagem (E3)', () => {
  it('com a gravação ligada, foto sem imagem é recusada e não libera volume', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    expect(salvarConferencia(state, o.id, [SKU_A], ATOR, AGORA, 'vol-1').ok).toBe(true);

    const semImagem = registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU_A, volumeId: 'vol-1' }, ATOR, AGORA, PREVIA);
    expect(semImagem.ok).toBe(false);
    if (!semImagem.ok) {
      expect(semImagem.erro).toMatch(/Foto não recebida/);
      expect(semImagem.etapa).toBe('fotos_produtos');
    }
    expect(registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU_A, volumeId: 'vol-1', dataUrl: '' }, ATOR, AGORA, PREVIA).ok).toBe(false);
    expect(o.packages?.[0].photos).toEqual([]);

    expect(registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU_A, volumeId: 'vol-1', dataUrl: FOTO }, ATOR, AGORA, PREVIA).ok).toBe(true);
    expect(registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', volumeId: 'vol-1' }, ATOR, AGORA, PREVIA).ok).toBe(false);
    expect(registrarFoto(state, o.id, { step: 'caixa_fechada', volumeId: 'vol-1' }, ATOR, AGORA, PREVIA).ok).toBe(false);
    expect(o.packages?.[0].photos.map((p) => p.step)).toEqual(['fotos_produtos']);
  });

  it('lacre sem imagem não conta: o volume não libera mesmo com rastreio salvo', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    expect(salvarConferencia(state, o.id, [SKU_A], ATOR, AGORA, 'vol-1').ok).toBe(true);
    expect(registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU_A, volumeId: 'vol-1', dataUrl: FOTO }, ATOR, AGORA, PREVIA).ok).toBe(true);
    expect(registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', volumeId: 'vol-1', dataUrl: FOTO }, ATOR, AGORA, PREVIA).ok).toBe(true);
    expect(registrarFoto(state, o.id, { step: 'caixa_fechada', volumeId: 'vol-1' }, ATOR, AGORA, PREVIA).ok).toBe(false);
    expect(salvarRastreio(state, o.id, 'AA111111111BR', ATOR, AGORA, 'vol-1').ok).toBe(true);
    const r = liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-1');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toMatch(/lacre/);
    expect(o.packages?.[0].released).toBe(false);
  });
});

describe('rastreio em volume ou pedido já liberado (E4)', () => {
  it('volume liberado não aceita troca de rastreio', () => {
    const state = estadoLimpo();
    const o = pedidoEmDoisVolumes(state);
    concluirVolume(state, o, 'vol-1', [SKU_A], 'AA111111111BR');
    expect(liberarExpedicao(state, o.id, ATOR, AGORA, 'vol-1').ok).toBe(true);
    const r = salvarRastreio(state, o.id, 'CC333333333BR', ATOR, AGORA, 'vol-1');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toMatch(/Reabra o volume/);
    expect(o.packages?.[0].trackingCode).toBe('AA111111111BR');
  });

  it('pedido de um volume só: liberado não aceita rastreio, reaberto aceita de novo', () => {
    const state = estadoLimpo();
    const o = state.orders.find((x) => x.number === 1042)!;
    Object.assign(o, {
      fulfillment: 'a_separar',
      carrier: 'Transportadora de teste',
      packing: { checkedSkus: [], photos: [], released: false },
      packages: undefined,
      trackingCode: undefined,
    });
    expect(iniciarSeparacao(state, o.id, ATOR, AGORA).ok).toBe(true);
    expect(salvarConferencia(state, o.id, [SKU_A], ATOR, AGORA).ok).toBe(true);
    expect(registrarFoto(state, o.id, { step: 'fotos_produtos', sku: SKU_A, dataUrl: FOTO }, ATOR, AGORA, PREVIA).ok).toBe(true);
    expect(registrarFoto(state, o.id, { step: 'caixa_aberta', tipo: 'geral', dataUrl: FOTO }, ATOR, AGORA, PREVIA).ok).toBe(true);
    expect(registrarFoto(state, o.id, { step: 'caixa_fechada', dataUrl: FOTO }, ATOR, AGORA, PREVIA).ok).toBe(true);
    expect(salvarRastreio(state, o.id, 'AA111111111BR', ATOR, AGORA).ok).toBe(true);
    expect(liberarExpedicao(state, o.id, ATOR, AGORA).ok).toBe(true);

    const bloqueado = salvarRastreio(state, o.id, 'CC333333333BR', ATOR, AGORA);
    expect(bloqueado.ok).toBe(false);
    if (!bloqueado.ok) expect(bloqueado.erro).toMatch(/Reabra a separação/);
    expect(o.trackingCode).toBe('AA111111111BR');

    expect(reabrirSeparacao(state, o.id, 'Etiqueta trocada', ATOR, AGORA).ok).toBe(true);
    expect(salvarRastreio(state, o.id, 'CC333333333BR', ATOR, AGORA).ok).toBe(true);
    expect(o.trackingCode).toBe('CC333333333BR');
  });
});

describe('assinatura real da foto (E5)', () => {
  const base64 = (bytes: Buffer) => bytes.toString('base64');

  it('aceita JPEG, PNG e WebP com cabeçalho de imagem', () => {
    const jpeg = base64(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]));
    const png = base64(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]));
    const webp = base64(Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x24, 0x00, 0x00, 0x00]), Buffer.from('WEBPVP8 ')]));
    expect(validarFotoDataUrl(`data:image/jpeg;base64,${jpeg}`)).toBeNull();
    expect(validarFotoDataUrl(`data:image/png;base64,${png}`)).toBeNull();
    expect(validarFotoDataUrl(`data:image/webp;base64,${webp}`)).toBeNull();
  });

  it('recusa HTML codificado em base64 rotulado como JPEG', () => {
    const html = base64(Buffer.from('<html><script>alert(1)</script></html>'));
    expect(validarFotoDataUrl(`data:image/jpeg;base64,${html}`)).toMatch(/JPEG, PNG ou WebP/);
  });

  it('recusa cabeçalho de outro formato, cabeçalho incompleto e base64 malformado sem lançar erro', () => {
    const png = base64(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]));
    expect(validarFotoDataUrl(`data:image/jpeg;base64,${png}`)).toMatch(/JPEG, PNG ou WebP/);
    expect(validarFotoDataUrl('data:image/webp;base64,UklGRg==')).toMatch(/JPEG, PNG ou WebP/);
    expect(validarFotoDataUrl('data:image/png;base64,AAAAA')).toMatch(/JPEG, PNG ou WebP/);
  });
});
