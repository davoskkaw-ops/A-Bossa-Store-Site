import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import type { Order } from '@/lib/data/types';
import { acessosDoPedido, fotosDoPedido, MAX_VERSOES_ANTERIORES } from '@/lib/domain/fotos-expedicao';
import { relatorioDaExpedicao } from '@/lib/domain/relatorio-expedicao';
import { iniciarSeparacao, liberarExpedicao, marcarEnviado, registrarConsultaExpedicao, registrarFoto, salvarConferencia, salvarRastreio } from '@/lib/services/fulfillment';

const sessao = vi.hoisted(() => ({ user: null as { id: string; name: string; roles: string[] } | null }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth/session', () => ({ getSessionUser: async () => sessao.user }));

const GESTAO = { id: 'u-gestao', name: 'Gestão demonstração', roles: ['gestao'] };
const EXPEDICAO = { id: 'u-expedicao', name: 'Expedição demonstração', roles: ['expedicao'] };
const SKU = 'CAM-LIN-MAR-M';
const quando = (min: number) => new Date(Date.parse('2026-12-24T12:00:00.000Z') + min * 60_000);
const imagem = (n: number) => `data:image/jpeg;base64,/9j/4AAQ${Buffer.from([n, n, n]).toString('base64')}`;
let o: Order;
const fotografar = (n: number, por = EXPEDICAO.name) => registrarFoto(getState(), o.id, { step: 'fotos_produtos', sku: SKU, dataUrl: imagem(n) }, por, quando(n), { NODE_ENV: 'development' });
const abrir = async (foto: string, consulta = '', pedido = o.id) => {
  const { GET } = await import('@/app/admin/expedicao/[id]/foto/[foto]/route');
  return GET(new Request(`http://loja/foto${consulta}`), { params: Promise.resolve({ id: pedido, foto }) });
};

beforeEach(() => {
  resetState();
  sessao.user = null;
  o = getState().orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'a_separar', carrier: 'Transportadora de teste', packing: { checkedSkus: [], photos: [], released: false }, packages: undefined, needsProtection: false, events: [], trackingCode: undefined, pickup: undefined });
  o.items = [{ ...o.items[0], sku: SKU, variantId: SKU, name: 'Camisa de linho', optionsLabel: 'Marfim · M', qty: 1 }];
  iniciarSeparacao(getState(), o.id, EXPEDICAO.name, quando(0));
});

describe('P8a: versões anteriores de cada foto', () => {
  it('a foto nova passa a ser a atual e a anterior fica guardada com quem enviou e quando', () => {
    fotografar(1);
    fotografar(2, 'Outra pessoa');
    fotografar(3);
    expect(o.packing.photos).toHaveLength(1);
    const [f] = fotosDoPedido(o);
    expect(f).toMatchObject({ rotulo: 'Camisa de linho, Marfim · M', etapa: 'Fotos dos produtos', atual: { by: EXPEDICAO.name, takenAt: quando(3).toISOString() } });
    expect(f.anteriores.map((v) => [v.by, v.takenAt])).toEqual([['Outra pessoa', quando(2).toISOString()], [EXPEDICAO.name, quando(1).toISOString()]]);
    expect(JSON.stringify(f)).not.toContain('base64');
  });

  it('guarda no máximo cinco, as mais novas, e a mesma imagem não cria versão', () => {
    for (let n = 1; n <= 8; n++) fotografar(n);
    fotografar(8);
    const anteriores = o.packing.photos[0].previous!;
    expect(MAX_VERSOES_ANTERIORES).toBe(5);
    expect(anteriores.map((v) => v.dataUrl)).toEqual([7, 6, 5, 4, 3].map(imagem));
    expect(anteriores.every((v) => !('previous' in v))).toBe(true);
  });
});

describe('P8b: quem abre um original fica registrado', () => {
  it('cada abertura da foto atual e da versão antiga registra pessoa, foto e horário', async () => {
    fotografar(1);
    fotografar(2);
    const atual = o.packing.photos[0];
    sessao.user = EXPEDICAO;
    expect((await abrir(atual.id)).status).toBe(200);
    expect((await abrir(atual.id, '?de=ampliada')).status).toBe(200);
    sessao.user = GESTAO;
    const antiga = await abrir(atual.previous![0].id, '?de=registro');
    expect(antiga.status).toBe(200);
    expect(antiga.headers.get('Cache-Control')).toBe('private, no-store');
    expect(getState().photoAccesses).toEqual([
      expect.objectContaining({ orderId: o.id, photoId: atual.id, userId: EXPEDICAO.id, actor: EXPEDICAO.name, from: 'registro', at: expect.any(String) }),
      expect.objectContaining({ photoId: atual.id, from: 'ampliada' }),
      expect.objectContaining({ photoId: atual.previous![0].id, userId: GESTAO.id, from: 'versao' }),
    ]);
    expect(JSON.stringify(getState().photoAccesses)).not.toContain('base64');
  });

  it('cliente, estúdio, visitante, foto de outro pedido e versão antiga para a expedição: recusa sem corpo e sem registro', async () => {
    fotografar(1);
    fotografar(2);
    const { id, previous } = o.packing.photos[0];
    for (const user of [null, { id: 'u-c', name: 'Cliente', roles: ['cliente'] }, { id: 'u-e', name: 'Estúdio', roles: ['estudio'] }]) {
      sessao.user = user;
      for (const f of [id, previous![0].id]) {
        const r = await abrir(f);
        expect([r.status, (await r.arrayBuffer()).byteLength]).toEqual([404, 0]);
      }
    }
    sessao.user = EXPEDICAO;
    expect((await abrir(previous![0].id)).status).toBe(404);
    expect((await abrir(id, '', 'ord-1041')).status).toBe(404);
    expect(getState().photoAccesses ?? []).toEqual([]);
  });

  it('a gestão lê os acessos juntos: aberturas do mesmo minuto em uma linha, com as fotos e as consultas', async () => {
    fotografar(1);
    const s = getState();
    const foto = { orderId: o.id, userId: 'u', actor: 'Ana', at: quando(5).toISOString() };
    s.photoAccesses = [
      { ...foto, photoId: 'a', photo: 'Camisa de linho', from: 'registro' },
      { ...foto, photoId: 'b', photo: 'Caixa fechada com o lacre', from: 'registro' },
      { ...foto, photoId: 'a', photo: 'Camisa de linho', from: 'ampliada', at: quando(9).toISOString() },
      { ...foto, photoId: 'z', photo: 'De outro pedido', from: 'registro', orderId: 'ord-1041' },
    ];
    registrarConsultaExpedicao(s, o.id, 'Bia', quando(20), 'relatorio');
    registrarConsultaExpedicao(s, o.id, 'Bia', quando(20), 'relatorio');
    expect(acessosDoPedido(s, o)).toEqual([
      { at: quando(20).toISOString(), actor: 'Bia', text: 'Abriu o relatório da expedição.' },
      { at: quando(9).toISOString(), actor: 'Ana', text: 'Ampliou: Camisa de linho.' },
      { at: quando(5).toISOString(), actor: 'Ana', text: 'Viu as fotos no registro: Camisa de linho; Caixa fechada com o lacre.' },
    ]);
  });
});

describe('P8c: relatório da expedição', () => {
  it('traz volume, itens, operadores, datas, rastreio, fotos atuais e histórico, sem anotação interna', () => {
    const s = getState();
    const foto = (step: 'caixa_aberta' | 'caixa_fechada', tipo?: 'geral') => registrarFoto(s, o.id, { step, tipo, dataUrl: imagem(9) }, EXPEDICAO.name, quando(4), { NODE_ENV: 'development' });
    salvarConferencia(s, o.id, [SKU], EXPEDICAO.name, quando(1));
    fotografar(2);
    fotografar(3);
    foto('caixa_aberta', 'geral');
    foto('caixa_fechada');
    salvarRastreio(s, o.id, 'AB123456789BR', EXPEDICAO.name, quando(5));
    expect(liberarExpedicao(s, o.id, EXPEDICAO.name, quando(6)).ok).toBe(true);
    expect(marcarEnviado(s, o.id, { trackingCode: 'AB123456789BR', postado: true }, GESTAO.name, quando(7)).ok).toBe(true);
    o.events.push({ at: quando(8).toISOString(), actor: 'Gestão', text: 'contestação registrada', soGestao: true });

    const r = relatorioDaExpedicao(o);
    expect(r.inicio).toEqual({ at: quando(0).toISOString(), actor: EXPEDICAO.name });
    expect(r.operadores).toEqual([EXPEDICAO.name, GESTAO.name]);
    expect(r.volumes).toHaveLength(1);
    expect(r.volumes[0]).toMatchObject({
      numero: 1,
      rastreio: 'AB123456789BR',
      itens: [{ sku: SKU, qty: 1, conferido: true }],
      liberado: { at: quando(6).toISOString(), actor: EXPEDICAO.name },
      saida: { at: quando(7).toISOString(), actor: GESTAO.name },
    });
    expect(r.volumes[0].fotos.map((f) => f.etapa)).toEqual(['Fotos dos produtos', 'Caixa aberta', 'Caixa fechada e lacre']);
    expect(r.historico.some((e) => e.text.includes('contestação'))).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/base64|Rua|cep/i);
  });
});
