import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import {
  canEditVersion,
  canTransitionJob,
  isPaginaDestinoValida,
  isOrigem,
  MIN_LADO_FOTO_PX,
  parseCenas,
  progressoDaTarefa,
  validarEdicaoVersao,
} from '@/lib/domain/content';
import { createCampaign } from '@/lib/services/campaigns';
import {
  approveContentJob,
  createContentJob,
  editContentVersion,
  filaDeProducao,
  findJob,
  GERACAO_SIMULADA,
  libraryRows,
  mediaWarnings,
  pauseContentJob,
  resumeContentJob,
  scheduleContentJob,
  toJobRow,
} from '@/lib/services/content';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const DEPOIS = new Date('2027-01-11T12:00:00.000Z');

beforeEach(() => resetState());

function slugDaCamisa(): string {
  return getState().products.find((p) => p.id === 'p-camisa-linho')!.slug;
}

async function novaTarefa(format = 'post', productId = 'p-camisa-linho') {
  const r = await createContentJob({ productId, channels: ['instagram'], format }, 'Ana Editora', NOW);
  if (!r.ok) throw new Error(r.error);
  return r.jobId;
}

async function tarefaAgendada() {
  const id = await novaTarefa();
  const { job } = (await findJob(id))!;
  const aprov = await approveContentJob(id, job.versions[0].id, 'Davi', NOW);
  if (!aprov.ok) throw new Error(aprov.error);
  const agenda = await scheduleContentJob(id, '2027-01-10', '10:00', 'Davi', NOW);
  if (!agenda.ok) throw new Error(agenda.error);
  return id;
}

describe('pausar agendamento (EST-17)', () => {
  it('agendado -> pausado -> agendado, sem publicar', () => {
    expect(canTransitionJob('agendado', 'pausado')).toBe(true);
    expect(canTransitionJob('pausado', 'agendado')).toBe(true);
    expect(canTransitionJob('pausado', 'publicado')).toBe(false);
  });

  it('pausa a peça agendada, registra na auditoria e mantém o horário', async () => {
    const id = await tarefaAgendada();
    const r = await pauseContentJob(id, 'Davi', NOW);
    expect(r.ok).toBe(true);
    const { job } = (await findJob(id))!;
    expect(job.status).toBe('pausado');
    expect(job.scheduledAt).toBeDefined();
    expect(getState().audit.some((a) => a.text.includes('pausado') && a.text.includes('Nada foi publicado'))).toBe(true);
  });

  it('só pausa peça agendada', async () => {
    const id = await novaTarefa();
    const r = await pauseContentJob(id, 'Davi', NOW);
    expect(r.ok).toBe(false);
  });

  it('retoma com o mesmo horário, mas recusa retomar depois que o horário passou', async () => {
    const id = await tarefaAgendada();
    await pauseContentJob(id, 'Davi', NOW);
    const tarde = await resumeContentJob(id, 'Davi', DEPOIS);
    expect(tarde.ok).toBe(false);
    if (!tarde.ok) expect(tarde.error).toContain('já passou');
    const ok = await resumeContentJob(id, 'Davi', NOW);
    expect(ok.ok).toBe(true);
    expect((await findJob(id))!.job.status).toBe('agendado');
  });
});

describe('progresso e fila (EST-08)', () => {
  it('progresso por estado', () => {
    expect(progressoDaTarefa('na_fila')).toBe(0);
    expect(progressoDaTarefa('gerando')).toBe(50);
    expect(progressoDaTarefa('pronto_para_revisao')).toBe(100);
  });

  it('falha de geração vira status falhou com o motivo, e entra na fila', async () => {
    getState().products = getState().products.map((p) => (p.id === 'p-camisa-linho' ? { ...p, images: [] } : p));
    const r = await createContentJob({ productId: 'p-camisa-linho', channels: ['instagram'], format: 'video_vertical' }, 'Ana', NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.status).toBe('falhou');
    const { job } = (await findJob(r.jobId))!;
    expect(job.versions).toHaveLength(0);
    expect(job.failureReason).toContain('Sem foto');
    const fila = await filaDeProducao();
    expect(fila.find((q) => q.id === r.jobId)).toMatchObject({ statusLabel: 'Falhou', progresso: 50 });
    expect(fila[0].custo).toContain('não aplicável na prévia');
  });
});

describe('geração simulada (EST-04, EST-07, EST-35)', () => {
  it('marca a geração como simulada na linha da tarefa e na biblioteca', async () => {
    const id = await novaTarefa();
    const row = toJobRow((await findJob(id))!.job, 'Camisa de linho');
    expect(row.simulado).toBe(true);
    expect(GERACAO_SIMULADA).toBe(true);
    const rows = await libraryRows();
    expect(rows.every((r) => r.simulado)).toBe(true);
  });

  it('grava disponibilidade, link e fotos autorizadas da versão', async () => {
    const id = await novaTarefa();
    const v = (await findJob(id))!.job.versions[0];
    expect(v.link).toBe(`/produto/${slugDaCamisa()}`);
    expect(typeof v.disponibilidade).toBe('number');
    expect(v.fotosAutorizadas).toBe(0);
  });

  it('anúncio recebe título, descrição, chamada e página de destino sem oferta inventada', async () => {
    const id = await novaTarefa('anuncio');
    const v = (await findJob(id))!.job.versions[0];
    expect(v.titulo!.length).toBeLessThanOrEqual(30);
    expect(v.descricao!.length).toBeLessThanOrEqual(90);
    expect(v.chamada).toBe('Veja na loja');
    expect(v.paginaDestino).toBe(`/produto/${slugDaCamisa()}`);
    expect(`${v.titulo} ${v.descricao}`).not.toMatch(/desconto|oferta|promo|frete/i);
  });

  it('avisa sobre baixa resolução com o tamanho e como corrigir', () => {
    const warnings = mediaWarnings({
      images: [{ id: 'f1', kind: 'frente', alt: 'Frente', art: 'camisa', placeholder: false, width: 400, height: 600 }],
    });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('400×600');
    expect(warnings[0]).toContain(`${MIN_LADO_FOTO_PX} px`);
    expect(
      mediaWarnings({ images: [{ id: 'f2', kind: 'frente', alt: '', art: 'camisa', placeholder: false, width: 1200, height: 1600 }] }),
    ).toEqual([]);
  });
});

describe('origem da tarefa (EST-03)', () => {
  it('reconhece origens e recusa coleção enquanto não há modelo de coleção', async () => {
    expect(isOrigem('produto')).toBe(true);
    expect(isOrigem('colecao')).toBe(true);
    expect(isOrigem('outra')).toBe(false);
    const r = await createContentJob({ productId: 'p-camisa-linho', channels: ['instagram'], format: 'post', origem: 'colecao' }, 'Ana', NOW);
    expect(r.ok).toBe(false);
  });

  it('origem campanha usa o produto vinculado à campanha e recusa campanha sem produto', async () => {
    const semProduto = await createCampaign(
      { name: 'Campanha sem produto', channel: 'meta_ads', objective: 'Vendas gerais', audience: 'Recife', dailyBudgetCents: 5000 },
      'Ana',
      NOW,
    );
    expect(semProduto.ok).toBe(true);
    if (!semProduto.ok) return;
    const recusada = await createContentJob(
      { productId: '', channels: ['meta_ads'], format: 'anuncio', origem: 'campanha', campaignId: semProduto.campaignId },
      'Ana',
      NOW,
    );
    expect(recusada.ok).toBe(false);
    const comProduto = await createCampaign(
      { name: 'Linho para anúncio', channel: 'meta_ads', productId: 'p-camisa-linho', objective: 'Vendas de linho', audience: 'Recife', dailyBudgetCents: 5000 },
      'Ana',
      NOW,
    );
    if (!comProduto.ok) throw new Error(comProduto.error);
    const r = await createContentJob(
      { productId: '', channels: ['meta_ads'], format: 'anuncio', origem: 'campanha', campaignId: comProduto.campaignId },
      'Ana',
      NOW,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { job } = (await findJob(r.jobId))!;
    expect(job.productId).toBe('p-camisa-linho');
    expect(job.origem).toBe('campanha');
    expect(job.campaignId).toBe(comProduto.campaignId);
  });
});

describe('aprovação e versão aprovada (EST-12)', () => {
  it('grava a versão aprovada e a biblioteca a marca', async () => {
    const id = await novaTarefa();
    const { job } = (await findJob(id))!;
    const r = await approveContentJob(id, job.versions[0].id, 'Davi', NOW);
    expect(r.ok).toBe(true);
    expect((await findJob(id))!.job.approvedVersionId).toBe(job.versions[0].id);
    const rows = await libraryRows();
    expect(rows.find((x) => x.versionId === job.versions[0].id)?.aprovada).toBe(true);
    expect(toJobRow((await findJob(id))!.job, 'Camisa').approvedVersionNumber).toBe(1);
  });
});

describe('editor de versões (EST-13, EST-14)', () => {
  const base = {
    channels: ['instagram'],
    format: 'post',
    legenda: 'Camisa de linho em marfim, nova legenda',
    texto: '',
    capa: '',
    duracao: '',
    cenas: '',
  };

  it('valida formato, legenda e duração de vídeo', () => {
    expect(validarEdicaoVersao({ legenda: 'oi', texto: '', capa: '', duracaoSeg: null, ordemCenas: [], formato: 'post' })?.field).toBe('legenda');
    expect(validarEdicaoVersao({ legenda: 'Legenda ok', texto: '', capa: '', duracaoSeg: null, ordemCenas: ['a'], formato: 'video_vertical' })?.field).toBe('duracao');
    expect(validarEdicaoVersao({ legenda: 'Legenda ok', texto: '', capa: '', duracaoSeg: 10, ordemCenas: [], formato: 'video_vertical' })?.field).toBe('cenas');
    expect(validarEdicaoVersao({ legenda: 'Legenda ok', texto: '', capa: '', duracaoSeg: 5, ordemCenas: [], formato: 'post' })?.field).toBe('duracao');
    expect(validarEdicaoVersao({ legenda: 'Legenda ok', texto: '', capa: '', duracaoSeg: 15, ordemCenas: ['abertura', 'look'], formato: 'video_vertical' })).toBeNull();
  });

  it('cria nova versão e preserva a anterior', async () => {
    const id = await novaTarefa();
    const original = (await findJob(id))!.job.versions[0];
    const r = await editContentVersion(id, base, 'Ana', NOW);
    expect(r.ok).toBe(true);
    const { job } = (await findJob(id))!;
    expect(job.versions).toHaveLength(2);
    expect(job.versions[0].caption).toBe(original.caption);
    expect(job.versions[1].caption).toBe(base.legenda);
    expect(job.versions[1].origemVersaoId).toBe(original.id);
    expect(job.versions[1].editadaPor).toBe('Ana');
  });

  it('grava duração e cenas de vídeo, na ordem informada', async () => {
    const id = await novaTarefa();
    const r = await editContentVersion(id, { ...base, format: 'video_vertical', duracao: '12', cenas: 'abertura\n\nlook; bolsa' }, 'Ana', NOW);
    expect(r.ok).toBe(true);
    const v = (await findJob(id))!.job.versions.at(-1)!;
    expect(v.duracaoSeg).toBe(12);
    expect(v.ordemCenas).toEqual(['abertura', 'look', 'bolsa']);
    expect(parseCenas('a;b\n c ')).toEqual(['a', 'b', 'c']);
  });

  it('não edita peça aprovada nem recusa canal vazio', async () => {
    const id = await novaTarefa();
    const semCanal = await editContentVersion(id, { ...base, channels: [] }, 'Ana', NOW);
    expect(semCanal.ok).toBe(false);
    const { job } = (await findJob(id))!;
    await approveContentJob(id, job.versions[0].id, 'Davi', NOW);
    const r = await editContentVersion(id, base, 'Ana', NOW);
    expect(r.ok).toBe(false);
    expect(canEditVersion('aprovado').ok).toBe(false);
    expect(canEditVersion('pronto_para_revisao').ok).toBe(true);
  });
});

describe('preparação de campanha (EST-21)', () => {
  const base = { name: 'Linho pesquisa', channel: 'google_ads', objective: 'Vendas de linho', audience: 'Recife', dailyBudgetCents: 5000 };

  it('aceita página de destino https ou caminho interno e recusa o resto', () => {
    expect(isPaginaDestinoValida('https://abossastore.com.br/produto/camisa-linho')).toBe(true);
    expect(isPaginaDestinoValida('/produto/camisa-linho')).toBe(true);
    expect(isPaginaDestinoValida('http://exemplo.com')).toBe(false);
    expect(isPaginaDestinoValida('//exemplo.com')).toBe(false);
    expect(isPaginaDestinoValida('javascript:alert(1)')).toBe(false);
    expect(isPaginaDestinoValida('')).toBe(false);
  });

  it('valida a página de destino e o tamanho dos textos ao criar', async () => {
    const ruim = await createCampaign({ ...base, paginaDestino: 'javascript:alert(1)' }, 'Ana', NOW);
    expect(ruim).toMatchObject({ ok: false, field: 'paginaDestino' });
    const longo = await createCampaign({ ...base, textos: 'x'.repeat(501) }, 'Ana', NOW);
    expect(longo).toMatchObject({ ok: false, field: 'textos' });
    const ok = await createCampaign(
      { ...base, criativos: 'Foto frontal da camisa', textos: 'Linho para o dia a dia', paginaDestino: '/produto/camisa-linho' },
      'Ana',
      NOW,
    );
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      const c = getState().campaigns.find((x) => x.id === ok.campaignId)!;
      expect(c.criativos).toBe('Foto frontal da camisa');
      expect(c.paginaDestino).toBe('/produto/camisa-linho');
      expect(c.dailyBudgetCents).toBe(5000);
      expect(c.status).toBe('rascunho');
    }
  });
});
