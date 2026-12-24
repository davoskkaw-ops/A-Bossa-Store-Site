import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import { approveContentJob, cancelScheduleContentJob, createContentJob, pauseContentJob, resumeContentJob, scheduleContentJob } from '@/lib/services/content';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const DEPOIS = new Date('2026-12-26T12:00:00.000Z');

beforeEach(() => resetState());

async function pausada() {
  const r = await createContentJob({ productId: 'p-camisa-linho', channels: ['instagram'], format: 'post' }, 'Ana', NOW);
  if (!r.ok) throw new Error(r.error);
  await approveContentJob(r.jobId, `${r.jobId}-v1`, 'Ana', NOW);
  await scheduleContentJob(r.jobId, '2026-12-24', '10:30', 'Ana', NOW);
  await pauseContentJob(r.jobId, 'Ana', NOW);
  return r.jobId;
}
const doId = (id: string) => getState().contentJobs.find((j) => j.id === id)!;

describe('peça pausada com o horário vencido', () => {
  it('retoma com novo horário direto do calendário, sem perder a aprovação', async () => {
    const id = await pausada();
    expect(await resumeContentJob(id, 'Ana', DEPOIS)).toEqual({ ok: false, error: 'O horário agendado já passou. Escolha um novo horário para retomar.' });
    expect(await scheduleContentJob(id, '2026-12-28', '09:00', 'Bia', DEPOIS)).toEqual({ ok: true, scheduledAt: '2026-12-28T12:00:00.000Z' });
    expect(doId(id)).toMatchObject({ status: 'agendado', approvedVersionId: `${id}-v1`, scheduledAt: '2026-12-28T12:00:00.000Z' });
    expect(getState().audit.at(-1)).toMatchObject({ actor: 'Bia', at: DEPOIS.toISOString() });
    expect(getState().audit.at(-1)!.text).toContain('retomado por Bia com novo horário');
  });

  it('horário no passado não retoma', async () => {
    const id = await pausada();
    expect(await scheduleContentJob(id, '2026-12-25', '09:00', 'Ana', DEPOIS)).toMatchObject({ ok: false, field: 'horario' });
    expect(doId(id).status).toBe('pausado');
  });

  it('com o horário ainda por vir, dá para retomar no mesmo horário, trocar ou cancelar', async () => {
    const a = await pausada();
    expect((await resumeContentJob(a, 'Ana', NOW)).ok).toBe(true);
    const b = await pausada();
    expect((await scheduleContentJob(b, '2026-12-30', '09:00', 'Ana', NOW)).ok).toBe(true);
    const c = await pausada();
    expect((await cancelScheduleContentJob(c, 'Ana', NOW)).ok).toBe(true);
  });

  it('peça que não foi aprovada continua sem poder ser agendada', async () => {
    expect((await scheduleContentJob('job-camisa-1', '2026-12-30', '09:00', 'Ana', NOW)).ok).toBe(false);
  });
});
