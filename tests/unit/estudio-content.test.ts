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
  editContentVersion,
  findJob,
  gerarNovasVersoes,
  listJobs,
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
    expect((await rejectContentJob(id, `${id}-v1`, 'Trocar o enquadramento', 'Ana', NOW)).ok).toBe(true);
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

describe('gerar novas versões', () => {
  const daPeca = () => getState().contentJobs.filter((j) => j.productId === 'p-blazer-linho');
  const gerar = () => gerarNovasVersoes('p-blazer-linho', 'Ana', NOW);

  it('a primeira vez cria uma peça por canal; a segunda leva cada uma à próxima versão, sem repetir tarefa', async () => {
    const primeira = await gerar();
    expect(primeira.ok && primeira.pecas.map((p) => [p.canais, p.versao])).toEqual([
      ['Instagram e TikTok', 1],
      ['Google Ads', 1],
      ['Meta Ads', 1],
    ]);
    const ids = daPeca().map((j) => j.id);
    const segunda = await gerar();
    expect(segunda.ok && segunda.pecas.map((p) => p.versao)).toEqual([2, 2, 2]);
    await gerar();
    expect(daPeca().map((j) => j.id)).toEqual(ids);
    expect(daPeca().map((j) => j.versions.length)).toEqual([3, 3, 3]);
  });

  it('peça rejeitada ganha a próxima versão e volta para a revisão', async () => {
    await gerar();
    await rejectContentJob(daPeca()[1].id, daPeca()[1].versions[0].id, 'Trocar a foto', 'Ana', NOW);
    await gerar();
    expect(daPeca()).toHaveLength(3);
    expect(daPeca()[1].status).toBe('pronto_para_revisao');
    expect(daPeca()[1].versions).toHaveLength(2);
  });

  it('peça aprovada não muda: o canal ganha uma peça nova, e só uma', async () => {
    await gerar();
    const aprovada = daPeca()[1];
    await approveContentJob(aprovada.id, aprovada.versions[0].id, 'Ana', NOW);
    await gerar();
    await gerar();
    expect(daPeca()).toHaveLength(4);
    expect(daPeca()[1]).toMatchObject({ id: aprovada.id, status: 'aprovado', approvedVersionId: aprovada.versions[0].id });
    expect(daPeca()[1].versions).toHaveLength(1);
    expect(daPeca()[3].channels).toEqual(['google_ads']);
    expect(daPeca()[3].versions).toHaveLength(2);
  });

  it('anúncio que serve ao Google e à Meta ganha uma versão só', async () => {
    await createContentJob({ productId: 'p-blazer-linho', channels: ['google_ads', 'meta_ads'], format: 'anuncio' }, 'Ana', NOW);
    const r = await gerar();
    expect(r.ok && r.pecas.map((p) => [p.canais, p.versao])).toEqual([
      ['Instagram e TikTok', 1],
      ['Google Ads e Meta Ads', 2],
    ]);
    expect(daPeca()).toHaveLength(2);
  });

  it('diz qual peça falhou e por quê, sem esconder as que deram certo', async () => {
    getState().products = getState().products.map((p) => (p.id === 'p-blazer-linho' ? { ...p, images: [] } : p));
    const r = await gerar();
    expect(r.ok && r.pecas.map((p) => [p.versao, Boolean(p.erro)])).toEqual([
      [undefined, true],
      [1, false],
      [1, false],
    ]);
  });

  it('refazer uma peça que falha devolve o erro, em vez de anunciar uma versão que não existe', async () => {
    const id = await novaTarefa(['instagram'], 'video_vertical');
    getState().products = getState().products.map((p) => (p.id === 'p-camisa-linho' ? { ...p, images: [] } : p));
    expect((await regenerateContentJob(id, 'Ana', NOW)).ok).toBe(false);
    expect((await findJob(id))!.job.versions).toHaveLength(1);
  });

  it('recusa peça que não está publicada', async () => {
    getState().products = getState().products.map((p) => (p.id === 'p-blazer-linho' ? { ...p, status: 'arquivado' as const } : p));
    expect((await gerar()).ok).toBe(false);
    expect(daPeca()).toHaveLength(0);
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
    const semMotivo = await rejectContentJob(id, `${id}-v1`, ' ', 'Ana', NOW);
    expect(semMotivo.ok).toBe(false);
    const ok = await rejectContentJob(id, `${id}-v1`, 'Legenda sem o preço certo', 'Ana', NOW);
    expect(ok.ok).toBe(true);
    expect(getState().audit.some((a) => a.area === 'conteudo' && a.text.includes('Legenda sem o preço certo'))).toBe(true);
  });

  it('o motivo fica na versão rejeitada e aparece na lista enquanto a peça está rejeitada', async () => {
    const id = await novaTarefa();
    const linha = async () => (await listJobs()).find((j) => j.id === id)!;
    expect((await linha()).rejeicao).toBeUndefined();
    await rejectContentJob(id, `${id}-v1`, '  Trocar o enquadramento da gola  ', 'Ana Editora', NOW);
    const rejeicao = { por: 'Ana Editora', motivo: 'Trocar o enquadramento da gola', em: NOW.toISOString() };
    expect((await linha()).rejeicao).toEqual(rejeicao);
    // Refeita, a peça volta para a revisão sem o aviso; a versão antiga continua dizendo por que foi recusada.
    await regenerateContentJob(id, 'Ana Editora', NOW);
    expect((await linha()).rejeicao).toBeUndefined();
    const versions = (await findJob(id))!.job.versions;
    expect(versions.map((v) => v.rejeicao)).toEqual([rejeicao, undefined]);
  });

  it('versão editada a partir de uma rejeitada não herda a rejeição', async () => {
    const id = await novaTarefa();
    await rejectContentJob(id, `${id}-v1`, 'Legenda curta demais', 'Ana', NOW);
    await regenerateContentJob(id, 'Ana', NOW);
    const primeira = (await findJob(id))!.job.versions[0];
    const r = await editContentVersion(
      id,
      { baseVersionId: primeira.id, channels: ['instagram'], format: 'post', legenda: 'Legenda nova e completa', texto: '', capa: '', duracao: '', cenas: '' },
      'Ana',
      NOW,
    );
    expect(r.ok).toBe(true);
    expect((await findJob(id))!.job.versions[2].rejeicao).toBeUndefined();
    expect(primeira.rejeicao?.motivo).toBe('Legenda curta demais');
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
    expect(situ[0].pendencias).toEqual(['Conta do canal conectada', 'Autorização do responsável para publicar']);
    expect(situ[1].pendencias).toEqual(['Conta de anúncios conectada', 'Integração de anúncios ligada', 'Verba autorizada pelo responsável']);
  });

  it('exportar rascunho traz legenda e o que falta, sem dados de outros clientes', async () => {
    const id = await novaTarefa(['instagram', 'google_ads']);
    const job = (await findJob(id))!.job;
    const texto = draftText(job, { name: 'Camisa de linho' }, job.versions[0], env);
    expect(texto).toContain('Camisa de linho');
    expect(texto).toContain('Falta para ativar: Conta do canal conectada; Autorização do responsável para publicar');
    // Quem abre o arquivo não conhece o nome das chaves do sistema nem o código interno da peça.
    expect(texto).not.toMatch(/[A-Z]+_[A-Z]+/);
    expect(texto).not.toContain(id);
  });
});

async function publicarSemAutorizacao(id: string) {
  return publishContentJob(id, 'Ana', NOW, env);
}
