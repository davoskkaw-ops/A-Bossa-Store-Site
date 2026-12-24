import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContentChannel } from '@/lib/data/types';
import { getState, resetState } from '@/lib/data/store';
import type { EnvioAoCanal } from '@/lib/integrations/publicacao';
import {
  approveContentJob,
  cancelScheduleContentJob,
  createContentJob,
  listJobs,
  pauseContentJob,
  publishContentJob,
  scheduleContentJob,
} from '@/lib/services/content';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const mais = (minutos: number) => new Date(NOW.getTime() + minutos * 60_000);
// Valores inventados: os canais de anúncio são os únicos com estado de conexão nesta versão.
const LIGADO = {
  NODE_ENV: 'test',
  PUBLISH_ENABLED: 'true',
  GOOGLE_ADS_DEVELOPER_TOKEN: 'teste',
  GOOGLE_ADS_CUSTOMER_ID: 'teste',
  META_ADS_ACCESS_TOKEN: 'teste',
  META_ADS_ACCOUNT_ID: 'teste',
} as NodeJS.ProcessEnv;

beforeEach(() => resetState());

async function agendada(channels: ContentChannel[] = ['google_ads']) {
  const r = await createContentJob({ productId: 'p-camisa-linho', channels, format: 'anuncio' }, 'Ana', NOW);
  if (!r.ok) throw new Error(r.error);
  await approveContentJob(r.jobId, `${r.jobId}-v1`, 'Ana', NOW);
  await scheduleContentJob(r.jobId, '2026-12-24', '10:30', 'Ana', NOW);
  return r.jobId;
}
const doId = (id: string) => getState().contentJobs.find((j) => j.id === id)!;
const confirma = (codigo: string) => vi.fn<EnvioAoCanal>(async () => ({ ok: true, id: codigo, em: mais(6).toISOString() }));

describe('publicar sem envio implementado', () => {
  it('falha com o motivo, continua agendada e aceita nova tentativa', async () => {
    const id = await agendada();
    const r = await publishContentJob(id, 'Ana', mais(5), LIGADO);
    expect(r).toEqual({ ok: false, error: 'O envio para Google Ads ainda não está disponível.' });
    expect(doId(id).status).toBe('agendado');
    expect(doId(id).publicacoes).toMatchObject([{ channel: 'google_ads', situacao: 'falhou', tentativas: 1, por: 'Ana', motivo: 'O envio para Google Ads ainda não está disponível.' }]);
    expect(getState().audit.at(-1)!.text).toBe(`Publicação da peça ${id} não concluída: O envio para Google Ads ainda não está disponível.`);
    // De novo: a mesma linha, com a tentativa contada, e não uma segunda publicação.
    expect((await publishContentJob(id, 'Ana', mais(7), LIGADO)).ok).toBe(false);
    expect(doId(id).publicacoes).toHaveLength(1);
    expect(doId(id).publicacoes![0].tentativas).toBe(2);
    expect((await listJobs()).find((j) => j.id === id)!.publicacoes).toHaveLength(1);
  });

  it('bloqueada antes de tentar, não guarda tentativa', async () => {
    const id = await agendada();
    expect((await publishContentJob(id, 'Ana', NOW, { ...LIGADO, PUBLISH_ENABLED: undefined })).ok).toBe(false);
    expect(doId(id).publicacoes).toBeUndefined();
  });
});

describe('publicar com um canal de teste', () => {
  it('só vira Publicado com o identificador e o horário que o canal devolveu', async () => {
    const id = await agendada();
    const google = confirma('g-123');
    expect(await publishContentJob(id, 'Ana', mais(5), LIGADO, { google_ads: google })).toEqual({ ok: true });
    expect(google).toHaveBeenCalledTimes(1);
    expect(google.mock.calls[0][0]).toMatchObject({ jobId: id, versionId: `${id}-v1`, channel: 'google_ads' });
    expect(doId(id)).toMatchObject({ status: 'publicado', publicacoes: [{ situacao: 'confirmada', confirmacao: { id: 'g-123', em: mais(6).toISOString() } }] });
    // Publicada não publica de novo.
    expect((await publishContentJob(id, 'Ana', mais(8), LIGADO, { google_ads: google })).ok).toBe(false);
    expect(google).toHaveBeenCalledTimes(1);
  });

  it('resposta sem identificador ou sem horário não é confirmação', async () => {
    for (const resposta of [{ ok: true, id: ' ', em: NOW.toISOString() }, { ok: true, id: 'x', em: 'ontem' }] as const) {
      const id = await agendada();
      expect(await publishContentJob(id, 'Ana', mais(5), LIGADO, { google_ads: async () => resposta })).toEqual({ ok: false, error: 'Google Ads não confirmou a publicação.' });
      expect(doId(id).status).toBe('agendado');
    }
  });

  it('com dois canais, o que falhou é tentado de novo com a mesma chave e o confirmado não é reenviado', async () => {
    const id = await agendada(['google_ads', 'meta_ads']);
    const google = confirma('g-1');
    const meta = vi.fn<EnvioAoCanal>().mockResolvedValueOnce({ ok: false, motivo: 'A Meta recusou a imagem.' }).mockResolvedValueOnce({ ok: true, id: 'm-1', em: mais(9).toISOString() });
    expect(await publishContentJob(id, 'Ana', mais(5), LIGADO, { google_ads: google, meta_ads: meta })).toEqual({ ok: false, error: 'A Meta recusou a imagem.' });
    expect(doId(id).status).toBe('agendado');
    expect(doId(id).publicacoes!.map((p) => p.situacao)).toEqual(['confirmada', 'falhou']);
    expect((await publishContentJob(id, 'Ana', mais(8), LIGADO, { google_ads: google, meta_ads: meta })).ok).toBe(true);
    expect(google).toHaveBeenCalledTimes(1);
    expect(meta.mock.calls[0][0].chave).toBe(meta.mock.calls[1][0].chave);
    expect(doId(id).publicacoes![1].motivo).toBeUndefined();
    expect(doId(id).status).toBe('publicado');
  });

  it('erro no envio vira falha com explicação, sem detalhe técnico', async () => {
    const id = await agendada();
    const r = await publishContentJob(id, 'Ana', mais(5), LIGADO, { google_ads: async () => { throw new Error('ECONNRESET 10.0.0.1'); } });
    expect(r).toEqual({ ok: false, error: 'O envio para Google Ads não respondeu. Tente de novo.' });
    expect(doId(id).status).toBe('agendado');
  });

  it('dois cliques ao mesmo tempo fazem um envio só; durante o envio, nada de pausar, cancelar ou reagendar', async () => {
    const id = await agendada();
    let liberar = () => {};
    const espera = new Promise<void>((r) => { liberar = r; });
    const google = vi.fn<EnvioAoCanal>(async () => { await espera; return { ok: true, id: 'g-1', em: mais(6).toISOString() }; });
    const primeiro = publishContentJob(id, 'Ana', mais(5), LIGADO, { google_ads: google });
    const segundo = await publishContentJob(id, 'Bia', mais(5), LIGADO, { google_ads: google });
    expect(segundo).toEqual({ ok: false, error: 'A publicação está em andamento. Espere a resposta do canal.' });
    expect((await pauseContentJob(id, 'Bia', mais(5))).ok).toBe(false);
    expect((await cancelScheduleContentJob(id, 'Bia', mais(5))).ok).toBe(false);
    expect((await scheduleContentJob(id, '2026-12-25', '10:30', 'Bia', mais(5))).ok).toBe(false);
    liberar();
    expect((await primeiro).ok).toBe(true);
    expect(google).toHaveBeenCalledTimes(1);
  });

  it('envio que ficou sem resposta pode ser retomado depois, com a mesma chave', async () => {
    const id = await agendada();
    void publishContentJob(id, 'Ana', mais(5), LIGADO, { google_ads: () => new Promise(() => {}) });
    await Promise.resolve();
    const google = confirma('g-9');
    expect((await publishContentJob(id, 'Ana', mais(10), LIGADO, { google_ads: google })).ok).toBe(false);
    expect((await publishContentJob(id, 'Ana', mais(16), LIGADO, { google_ads: google })).ok).toBe(true);
    expect(doId(id).status).toBe('publicado');
  });
});
