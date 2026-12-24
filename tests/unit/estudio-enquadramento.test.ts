import { beforeEach, describe, expect, it } from 'vitest';
import { interpretarAjuste, type Rascunho } from '@/components/studio/ajuste';
import type { EnquadramentoDaPeca, QuadroDaPeca } from '@/lib/data/types';
import { getState, resetState } from '@/lib/data/store';
import {
  efeitoDoEnquadramento,
  enquadramentoDeSaida,
  estiloDoEnquadramento,
  limitesDoEnquadramento,
  QUADROS,
  quadrosDaPeca,
  ZOOM_MAXIMO,
} from '@/lib/domain/enquadramento';
import { approveContentJob, createContentJob, draftText, editContentVersion, findJob, regenerateContentJob, type VersionEditInput } from '@/lib/services/content';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const CORPO = '/fotos/camisa-de-linho/corpo';

beforeEach(() => resetState());

async function nova(format = 'post', channels = ['instagram']) {
  const r = await createContentJob({ productId: 'p-camisa-linho', channels, format }, 'Ana', NOW);
  if (!r.ok) throw new Error(r.error);
  return r.jobId;
}
const versoes = async (id: string) => (await findJob(id))!.job.versions;
const imagemCorpo = () => getState().products.find((p) => p.id === 'p-camisa-linho')!.images.find((i) => i.src === CORPO)!.id;
function edicao(parte: Partial<VersionEditInput> = {}): VersionEditInput {
  return { channels: ['instagram'], format: 'post', legenda: 'Legenda da peça', texto: '', capa: '', duracao: '', cenas: '', imagemId: imagemCorpo(), ...parte };
}

describe('quadros de cada peça', () => {
  it('seguem o formato e os canais', () => {
    expect(quadrosDaPeca('video_vertical', ['instagram', 'tiktok'])).toEqual(['vertical']);
    expect(quadrosDaPeca('post', ['instagram'])).toEqual(['retrato']);
    expect(quadrosDaPeca('anuncio', ['google_ads', 'meta_ads'])).toEqual(['horizontal', 'quadrado']);
    expect(quadrosDaPeca('anuncio', ['meta_ads'])).toEqual(['quadrado']);
    expect(quadrosDaPeca('anuncio', ['instagram'])).toEqual(['quadrado']);
  });
});

/** Quanto do quadro mostra a metade central da foto, no eixo e no valor dados. */
function sobreAPeca(visivel: number, valor: number): number {
  const inicio = (1 - valor / 100) * (1 - visivel);
  return (Math.min(inicio + visivel, 0.75) - Math.max(inicio, 0.25)) / visivel;
}

describe('limites: a peça não sai do quadro', () => {
  it('em qualquer foto, formato e aproximação, os extremos ainda mostram a peça', () => {
    for (const proporcao of [0.4, 0.6, 2 / 3, 0.94, 1.3, 1.79]) {
      for (const quadro of Object.keys(QUADROS) as QuadroDaPeca[]) {
        for (let zoom = 100; zoom <= ZOOM_MAXIMO; zoom += 5) {
          const lim = limitesDoEnquadramento(quadro, [{ proporcao, alfa: false }], zoom);
          const q = QUADROS[quadro].proporcao;
          const visivel = { x: (Math.min(1, q / proporcao) * 100) / zoom, y: (Math.min(1, proporcao / q) * 100) / zoom };
          for (const eixo of ['x', 'y'] as const) {
            expect(lim[eixo]).toBeLessThanOrEqual(50);
            for (const valor of [lim[eixo], 100 - lim[eixo]]) expect(sobreAPeca(visivel[eixo], valor)).toBeGreaterThanOrEqual(0.399);
          }
        }
      }
    }
  });

  it('com várias fotos vale o limite mais apertado', () => {
    const larga = { proporcao: 1.79, alfa: false };
    const alta = { proporcao: 0.67, alfa: false };
    expect(limitesDoEnquadramento('vertical', [alta], 100).x).toBe(0);
    expect(limitesDoEnquadramento('vertical', [alta, larga], 100)).toEqual(limitesDoEnquadramento('vertical', [larga], 100));
    expect(limitesDoEnquadramento('vertical', [larga], 100).x).toBeGreaterThan(0);
  });

  it('diz em qual direção a foto tem folga para se mover', () => {
    const alta = { proporcao: 0.67, alfa: false };
    expect(efeitoDoEnquadramento('retrato', [alta], 100)).toEqual({ x: false, y: true });
    expect(efeitoDoEnquadramento('vertical', [alta], 100)).toEqual({ x: true, y: false });
    expect(efeitoDoEnquadramento('vertical', [alta], 110)).toEqual({ x: true, y: true });
    expect(efeitoDoEnquadramento('quadrado', [{ proporcao: 0.8, alfa: true }], 100)).toEqual({ x: true, y: false });
  });
});

describe('estilo da foto', () => {
  it('menos leva a peça para a esquerda e para cima, na foto que preenche e no recorte', () => {
    expect(estiloDoEnquadramento({ x: 20, y: 60, zoom: 120 }, false)).toEqual({ '--foco': '80% 40%', '--origem': '80% 40%', '--aproximacao': 1.2 });
    expect(estiloDoEnquadramento({ x: 20, y: 60, zoom: 120 }, true)).toEqual({ '--foco': '20% 60%', '--origem': '80% 40%', '--aproximacao': 1.2 });
  });
});

describe('editor guarda o enquadramento na versão', () => {
  it('a nova versão leva o enquadramento e a anterior não muda', async () => {
    const id = await nova();
    const r = await editContentVersion(id, edicao({ enquadramentos: { retrato: { x: 50, y: 30, zoom: 120 } } }), 'Ana', NOW);
    expect(r.ok).toBe(true);
    expect((await versoes(id)).map((v) => v.enquadramentos)).toEqual([undefined, { retrato: { x: 50, y: 30, zoom: 120 } }]);
    // Outra edição sem mexer no enquadramento o mantém; uma versão gerada de novo volta ao recorte padrão.
    await editContentVersion(id, edicao({ legenda: 'Outra legenda' }), 'Ana', NOW);
    expect((await versoes(id))[2].enquadramentos).toEqual({ retrato: { x: 50, y: 30, zoom: 120 } });
    await editContentVersion(id, edicao({ enquadramentos: {} }), 'Ana', NOW);
    expect((await versoes(id))[3].enquadramentos).toBeUndefined();
    await regenerateContentJob(id, 'Ana', NOW);
    expect((await versoes(id))[4].enquadramentos).toBeUndefined();
  });

  it('recusa valor que tira a peça do quadro ou que não é enquadramento', async () => {
    const id = await nova('anuncio', ['google_ads']);
    const google = (e: unknown) => editContentVersion(id, edicao({ channels: ['google_ads'], format: 'anuncio', enquadramentos: { horizontal: e } }), 'Ana', NOW);
    for (const ruim of [
      { x: 50, y: 0, zoom: 150 },
      { x: 101, y: 50, zoom: 100 },
      { x: 50, y: 50, zoom: 99 },
      { x: 50, y: 50, zoom: ZOOM_MAXIMO + 1 },
      { x: 50.5, y: 50, zoom: 100 },
      { x: '50', y: 50, zoom: 100 },
      null,
      'centro',
    ]) {
      expect(await google(ruim)).toMatchObject({ ok: false, field: 'enquadramento' });
    }
    const outro = await editContentVersion(id, edicao({ enquadramentos: { redondo: { x: 50, y: 50, zoom: 100 } } as never }), 'Ana', NOW);
    expect(outro).toMatchObject({ ok: false, field: 'enquadramento' });
    expect(await versoes(id)).toHaveLength(1);
    expect((await google({ x: 50, y: 20, zoom: 150 })).ok).toBe(true);
  });

  it('o rascunho exportado diz o enquadramento de cada quadro', async () => {
    const id = await nova('anuncio', ['google_ads', 'meta_ads']);
    await editContentVersion(id, edicao({ channels: ['google_ads', 'meta_ads'], format: 'anuncio', enquadramentos: { horizontal: { x: 50, y: 40, zoom: 110 } } }), 'Ana', NOW);
    await approveContentJob(id, `${id}-v2`, 'Ana', NOW);
    const { job, product } = (await findJob(id))!;
    const texto = draftText(job, product!, job.versions[1], env);
    expect(texto).toContain('Enquadramento, Horizontal 16:10: posição horizontal 50, posição vertical 40, aproximação de 110%');
    expect(texto).toContain('Enquadramento, Quadrado 1:1: recorte padrão do formato');
  });
});

describe('assistente', () => {
  const base: Rascunho = { legenda: 'Camisa de linho.', texto: '', capa: '', duracao: '15', cenas: 'Gola\nManga', formato: 'video_vertical', canais: ['instagram'], imagem: 'i-1' };
  const torto: EnquadramentoDaPeca = { x: 20, y: 50, zoom: 130 };

  it('centraliza a peça e mantém a aproximação escolhida', () => {
    const r = interpretarAjuste('encurte para 10 segundos e mantenha o produto centralizado', { ...base, enquadramentos: { vertical: torto } });
    expect(r.rascunho).toMatchObject({ duracao: '10', enquadramentos: { vertical: { x: 50, y: 50, zoom: 130 } } });
    expect(r.mudancas).toHaveLength(2);
    expect(r.aviso).toBeUndefined();
  });

  it('no anúncio dos dois canais, centraliza os dois quadros', () => {
    const r = interpretarAjuste('centralize a peça', { ...base, formato: 'anuncio', canais: ['google_ads', 'meta_ads'], cenas: '', duracao: '' });
    expect(r.rascunho.enquadramentos).toEqual({ horizontal: { x: 50, y: 50, zoom: 100 }, quadrado: undefined });
  });

  it('já no centro, diz que nada mudou', () => {
    const r = interpretarAjuste('centralize a peça', base);
    expect(r.mudancas).toEqual([]);
    expect(r.aviso).toContain('já está no centro');
    expect(r.aviso).not.toMatch(/fixo/);
  });
});

describe('ponto de partida do controle', () => {
  it('é o recorte que a prévia já mostra', () => {
    expect(enquadramentoDeSaida('vertical', CORPO)).toEqual({ x: 50, y: 50, zoom: 100 });
    expect(enquadramentoDeSaida('retrato', CORPO)).toEqual({ x: 50, y: 90, zoom: 100 });
    // Recorte sem fundo fica inteiro no quadro: já está no centro.
    expect(enquadramentoDeSaida('retrato', '/fotos/camisa-de-linho/recorte')).toEqual({ x: 50, y: 50, zoom: 100 });
  });
});
