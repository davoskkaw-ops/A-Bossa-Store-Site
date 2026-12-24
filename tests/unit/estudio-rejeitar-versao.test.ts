import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import { approveContentJob, createContentJob, findJob, listJobs, regenerateContentJob, rejectContentJob, studioOverview } from '@/lib/services/content';

const NOW = new Date('2026-12-23T12:00:00.000Z');

beforeEach(() => resetState());

async function pecaComVersoes(total: number) {
  const r = await createContentJob({ productId: 'p-camisa-linho', channels: ['instagram'], format: 'post' }, 'Ana', NOW);
  if (!r.ok) throw new Error(r.error);
  for (let i = 1; i < total; i++) await regenerateContentJob(r.jobId, 'Ana', NOW);
  return r.jobId;
}
const job = async (id: string) => (await findJob(id))!.job;

describe('rejeitar a versão que está na tela', () => {
  it('a rejeição de uma versão antiga fica nela e não derruba a mais nova', async () => {
    const id = await pecaComVersoes(3);
    const r = await rejectContentJob(id, `${id}-v1`, 'A versão 1 cortou a manga', 'Ana', NOW);
    expect(r).toEqual({ ok: true, versionNumber: 1, versaoEmRevisao: 3 });
    const j = await job(id);
    expect(j.versions.map((v) => v.rejeicao?.motivo)).toEqual(['A versão 1 cortou a manga', undefined, undefined]);
    expect(j.status).toBe('pronto_para_revisao');
    expect((await listJobs()).find((x) => x.id === id)!.rejeicao).toBeUndefined();
    expect(getState().audit.at(-1)!.text).toBe(`Peça ${id}, versão 1, rejeitada por Ana. A versão 3 continua em revisão. Motivo: A versão 1 cortou a manga`);
    // A versão em revisão ainda pode ser aprovada.
    expect((await approveContentJob(id, `${id}-v3`, 'Ana', NOW)).ok).toBe(true);
  });

  it('a rejeição da versão mais nova muda a situação da peça', async () => {
    const id = await pecaComVersoes(2);
    expect(await rejectContentJob(id, `${id}-v2`, 'Trocar a foto', 'Ana', NOW)).toEqual({ ok: true, versionNumber: 2 });
    expect((await job(id)).status).toBe('rejeitado');
    expect((await job(id)).versions[1].rejeicao?.motivo).toBe('Trocar a foto');
  });

  it('versão que não existe e versão já rejeitada são recusadas, sem apagar o motivo guardado', async () => {
    const id = await pecaComVersoes(2);
    expect((await rejectContentJob(id, '', 'Trocar a foto', 'Ana', NOW)).ok).toBe(false);
    expect((await rejectContentJob(id, `${id}-v9`, 'Trocar a foto', 'Ana', NOW)).ok).toBe(false);
    await rejectContentJob(id, `${id}-v1`, 'Primeiro motivo', 'Ana', NOW);
    expect((await rejectContentJob(id, `${id}-v1`, 'Outro motivo', 'Bia', NOW)).ok).toBe(false);
    expect((await job(id)).versions[0].rejeicao).toMatchObject({ por: 'Ana', motivo: 'Primeiro motivo' });
    expect((await job(id)).status).toBe('pronto_para_revisao');
  });

  it('a visão geral conta as peças rejeitadas, que esperam ser refeitas', async () => {
    const id = await pecaComVersoes(1);
    expect((await studioOverview()).rejeitadas).toBe(0);
    await rejectContentJob(id, `${id}-v1`, 'Trocar a foto', 'Ana', NOW);
    expect((await studioOverview()).rejeitadas).toBe(1);
    await regenerateContentJob(id, 'Ana', NOW);
    expect((await studioOverview()).rejeitadas).toBe(0);
  });
});
