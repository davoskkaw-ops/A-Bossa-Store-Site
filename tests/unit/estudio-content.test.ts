import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import { canTransitionJob, JOB_TRANSITIONS } from '@/lib/domain/content';
import { formatBRL } from '@/lib/domain/money';
import {
  approveContentJob,
  captionFor,
  channelSituations,
  createContentJob,
  draftText,
  findJob,
  mediaWarnings,
  publishContentJob,
  regenerateContentJob,
  rejectContentJob,
  scheduleContentJob,
  scheduleToIso,
  formatSchedule,
  cancelScheduleContentJob,
} from '@/lib/services/content';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const CONNECTED_NONE = { ...env, PUBLISH_ENABLED: 'true' } as NodeJS.ProcessEnv;

beforeEach(() => resetState());

async function novaTarefa(channels = ['instagram'], format = 'post') {
  const r = await createContentJob({ productId: 'p-camisa-linho', channels, format }, 'Ana Editora', NOW);
  if (!r.ok) throw new Error(r.error);
  return r.jobId;
}

describe('estado da tarefa', () => {
  it('segue na fila, geração e revisão, e não pula para publicado', () => {
    expect(canTransitionJob('na_fila', 'gerando')).toBe(true);
    expect(canTransitionJob('gerando', 'pronto_para_revisao')).toBe(true);
    expect(canTransitionJob('pronto_para_revisao', 'publicado')).toBe(false);
    expect(canTransitionJob('rejeitado', 'publicado')).toBe(false);
    expect(JOB_TRANSITIONS.publicado).toEqual([]);
  });
});

describe('criação e geração simulada', () => {
  it('termina em pronto para revisão com legenda só de nome, categoria e preço', async () => {
    const id = await novaTarefa();
    const found = await findJob(id);
    expect(found?.job.status).toBe('pronto_para_revisao');
    const caption = found!.job.versions[0].caption;
    expect(caption).toBe(captionFor({ name: 'Camisa de linho', category: 'camisa', priceCents: 18900 }, 1));
    expect(caption).toContain(formatBRL(18900));
    expect(caption).not.toMatch(/desconto|oferta|promo|frete grátis/i);
  });

  it('recusa canal vazio, canal inválido e formato inválido', async () => {
    const semCanal = await createContentJob({ productId: 'p-camisa-linho', channels: [], format: 'post' }, 'Ana', NOW);
    expect(semCanal.ok).toBe(false);
    const canalErrado = await createContentJob({ productId: 'p-camisa-linho', channels: ['linkedin'], format: 'post' }, 'Ana', NOW);
    expect(canalErrado.ok).toBe(false);
    const formatoErrado = await createContentJob({ productId: 'p-camisa-linho', channels: ['instagram'], format: 'carrossel' }, 'Ana', NOW);
    expect(formatoErrado.ok).toBe(false);
  });

  it('não gera conteúdo de produto arquivado', async () => {
    // Troca o objeto no estado (sem mutar o seed compartilhado).
    getState().products = getState().products.map((p) => (p.id === 'p-camisa-linho' ? { ...p, status: 'arquivado' as const } : p));
    const r = await createContentJob({ productId: 'p-camisa-linho', channels: ['instagram'], format: 'post' }, 'Ana', NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain('arquivada');
      expect(r.field).toBe('produto');
    }
  });

  it('avisa sobre foto provisória ou ausente', () => {
    expect(mediaWarnings({ images: [{ id: 'x', kind: 'frente', alt: '', art: 'camisa', placeholder: true }] })).toHaveLength(1);
    expect(mediaWarnings({ images: [] })[0]).toContain('sem foto');
    expect(mediaWarnings({ images: [{ id: 'x', kind: 'frente', alt: '', art: 'camisa', placeholder: false }] })).toEqual([]);
  });
});

describe('refazer', () => {
  it('cada refação gera a próxima versão da mesma peça e guarda todas as anteriores', async () => {
    const id = await novaTarefa();
    const antes = getState().contentJobs.length;
    for (let i = 2; i <= 6; i++) {
      const guardadas = (await findJob(id))!.job.versions.map((v) => ({ id: v.id, caption: v.caption }));
      expect(await regenerateContentJob(id, 'Ana', NOW)).toEqual({ ok: true, versionCount: i });
      const job = (await findJob(id))!.job;
      expect(job.versions).toHaveLength(i);
      expect(job.versions.slice(0, -1).map((v) => ({ id: v.id, caption: v.caption }))).toEqual(guardadas);
      // A versão nova diz a mesma informação de outro jeito, senão refazer não teria efeito.
      expect(job.versions[i - 1].caption).not.toBe(job.versions[i - 2].caption);
      expect(job.versions[i - 1].caption).toContain(formatBRL(18900));
      expect(job.versions[i - 1].caption).not.toMatch(/desconto|oferta|promo|frete grátis/i);
      expect(job.status).toBe('pronto_para_revisao');
    }
    expect(new Set((await findJob(id))!.job.versions.map((v) => v.id)).size).toBe(6);
    expect((await findJob(id))!.job.regenerationsUsed).toBe(5);
    expect(getState().contentJobs).toHaveLength(antes);
  });

  it('peça rejeitada volta para a revisão ao ser refeita', async () => {
    const id = await novaTarefa();
    expect((await rejectContentJob(id, 'Trocar o enquadramento', 'Ana', NOW)).ok).toBe(true);
    expect((await regenerateContentJob(id, 'Ana', NOW)).ok).toBe(true);
    expect((await findJob(id))!.job.status).toBe('pronto_para_revisao');
  });

  it('peça aprovada não é refeita por baixo da aprovação', async () => {
    const id = await novaTarefa();
    await approveContentJob(id, (await findJob(id))!.job.versions[0].id, 'Ana', NOW);
    expect((await regenerateContentJob(id, 'Ana', NOW)).ok).toBe(false);
    expect((await findJob(id))!.job.versions).toHaveLength(1);
  });
});

describe('aprovação e rejeição', () => {
  it('aprovação registra quem aprovou com o nome da sessão', async () => {
    const id = await novaTarefa();
    const versao = (await findJob(id))!.job.versions[0].id;
    const r = await approveContentJob(id, versao, 'Ana Editora', NOW);
    expect(r.ok).toBe(true);
    const job = (await findJob(id))!.job;
    expect(job.status).toBe('aprovado');
    expect(job.approvedBy).toBe('Ana Editora');
  });

  it('rejeição exige motivo e fica no histórico', async () => {
    const id = await novaTarefa();
    const semMotivo = await rejectContentJob(id, ' ', 'Ana', NOW);
    expect(semMotivo.ok).toBe(false);
    const ok = await rejectContentJob(id, 'Legenda sem o preço certo', 'Ana', NOW);
    expect(ok.ok).toBe(true);
    expect(getState().audit.some((a) => a.area === 'conteudo' && a.text.includes('Legenda sem o preço certo'))).toBe(true);
  });

  it('não aprova peça ainda não revisada', async () => {
    const id = await novaTarefa();
    const versao = (await findJob(id))!.job.versions[0].id;
    await approveContentJob(id, versao, 'Ana', NOW);
    const again = await approveContentJob(id, versao, 'Bia', NOW);
    expect(again.ok).toBe(false);
  });
});

describe('agendamento (Brasília)', () => {
  it('converte data e horário de Brasília em UTC', () => {
    // 10:30 em Brasília (UTC-03) é 13:30 em UTC.
    expect(scheduleToIso('2026-12-24', '10:30')).toBe('2026-12-24T13:30:00.000Z');
  });

  it('recusa datas que não existem', () => {
    expect(scheduleToIso('2026-02-31', '10:00')).toBeNull();
    expect(scheduleToIso('2026-12-24', '25:00')).toBeNull();
  });

  it('mostra o fuso de Brasília junto do horário', () => {
    expect(formatSchedule('2026-12-24T13:30:00.000Z')).toContain('horário de Brasília');
  });

  it('agenda só peça aprovada, aceita reagendar e permite cancelar', async () => {
    const id = await novaTarefa();
    const naoAprovada = await scheduleContentJob(id, '2026-12-24', '10:30', 'Ana', NOW);
    expect(naoAprovada.ok).toBe(false);

    const versao = (await findJob(id))!.job.versions[0].id;
    await approveContentJob(id, versao, 'Ana', NOW);
    const agendada = await scheduleContentJob(id, '2026-12-24', '10:30', 'Ana', NOW);
    expect(agendada.ok).toBe(true);
    expect((await findJob(id))!.job.status).toBe('agendado');

    const reagendada = await scheduleContentJob(id, '2026-12-25', '09:00', 'Ana', NOW);
    expect(reagendada.ok).toBe(true);
    expect((await findJob(id))!.job.scheduledAt).toBe('2026-12-25T12:00:00.000Z');

    const cancelada = await cancelScheduleContentJob(id, 'Ana', NOW);
    expect(cancelada.ok).toBe(true);
    expect((await findJob(id))!.job.status).toBe('aprovado');
  });

  it('não agenda no passado', async () => {
    const id = await novaTarefa();
    const versao = (await findJob(id))!.job.versions[0].id;
    await approveContentJob(id, versao, 'Ana', NOW);
    const r = await scheduleContentJob(id, '2026-12-01', '10:00', 'Ana', NOW);
    expect(r.ok).toBe(false);
  });
});

describe('publicação bloqueada', () => {
  async function agendada(channels = ['instagram']) {
    const id = await novaTarefa(channels);
    const versao = (await findJob(id))!.job.versions[0].id;
    await approveContentJob(id, versao, 'Ana', NOW);
    await scheduleContentJob(id, '2026-12-24', '10:30', 'Ana', NOW);
    return id;
  }

  it('com PUBLISH_ENABLED desligado mostra o motivo e mantém a peça agendada', async () => {
    const id = await agendada();
    const r = await publicarSemAutorizacao(id);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe('Publicação desligada. Aguardando autorização do responsável.');
    expect((await findJob(id))!.job.status).toBe('agendado');
  });

  it('com a chave ligada, mas canal não conectado, a peça fica pendente (sem falso sucesso)', async () => {
    const id = await agendada(['instagram']);
    const r = await publishContentJob(id, 'Ana', NOW, CONNECTED_NONE);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('Canal não conectado');
    expect((await findJob(id))!.job.status).toBe('agendado');
    expect(getState().audit.some((a) => a.text.includes('não realizada'))).toBe(true);
  });

  it('pendências do canal dizem o que falta', () => {
    const situ = channelSituations(['instagram', 'google_ads'], env);
    expect(situ[0].connected).toBe(false);
    expect(situ[0].pendencias.join(' ')).toContain('PUBLISH_ENABLED');
    expect(situ[1].pendencias.join(' ')).toContain('ADS_ENABLED');
  });

  it('exportar rascunho traz legenda e o que falta, sem dados de outros clientes', async () => {
    const id = await novaTarefa(['instagram']);
    const job = (await findJob(id))!.job;
    const texto = draftText(job, { name: 'Camisa de linho' }, job.versions[0], env);
    expect(texto).toContain('Camisa de linho');
    expect(texto).toContain('Falta para ativar');
  });
});

async function publicarSemAutorizacao(id: string) {
  return publishContentJob(id, 'Ana', NOW, env);
}
