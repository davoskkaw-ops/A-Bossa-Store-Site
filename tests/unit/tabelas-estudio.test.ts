import { describe, expect, it } from 'vitest';
import type { CampaignRow } from '@/lib/services/campaigns';
import type { JobRow, LibraryRow } from '@/lib/services/content';
import { filtrarAgenda, filtrarAprovacoes, filtrarBiblioteca, filtrarCampanhas, listaDeOrigem } from '@/lib/services/listas-do-estudio';

const peca = (n: number, extra: Partial<JobRow> = {}) =>
  ({ id: `j${n}`, productName: n % 2 ? 'Camisa Alba' : 'Vestido Duna', status: 'pronto_para_revisao', channels: ['instagram'], format: 'post', ...extra }) as JobRow;
const versao = (n: number, extra: Partial<LibraryRow> = {}) =>
  ({ versionId: `v${n}`, productName: 'Camisa Alba', channels: ['instagram'], jobStatus: 'pronto_para_revisao', aprovada: false, createdAt: '2026-05-10T15:00:00.000Z', ...extra }) as LibraryRow;
const campanha = (n: number, extra: Partial<CampaignRow> = {}) => ({ id: `c${n}`, name: `Campanha ${n}`, productName: null, channel: 'meta_ads', status: 'rascunho', ...extra }) as CampaignRow;

describe('listas do estúdio', () => {
  it('aprovações: só o que espera decisão, dez por página, com peça, situação, canal e formato', () => {
    const jobs = [...Array.from({ length: 12 }, (_, i) => peca(i + 1)), peca(20, { status: 'falhou', format: 'anuncio', channels: ['google_ads', 'meta_ads'] }), peca(21, { status: 'aprovado' })];
    const todas = filtrarAprovacoes(jobs, {});
    expect([todas.deTotal, todas.itens.length, todas.paginas]).toEqual([13, 10, 2]);
    expect(filtrarAprovacoes(jobs, { pagina: 2 }).itens).toHaveLength(3);
    expect(filtrarAprovacoes(jobs, { situacao: 'falhou' }).itens.map((j) => j.id)).toEqual(['j20']);
    expect(filtrarAprovacoes(jobs, { canal: 'meta_ads' }).total).toBe(1);
    expect(filtrarAprovacoes(jobs, { formato: 'anuncio' }).total).toBe(1);
    expect(filtrarAprovacoes(jobs, { q: 'camisa' }).total).toBe(6);
  });

  it('biblioteca: a situação é a do selo da versão, e o período segue o dia do Recife', () => {
    const agora = new Date('2026-05-10T18:00:00.000Z');
    const linhas = [versao(1, { aprovada: true, jobStatus: 'agendado' }), versao(2, { jobStatus: 'agendado' }), versao(3, { createdAt: '2026-05-10T02:00:00.000Z' })];
    expect(filtrarBiblioteca(linhas, { situacao: 'versao_aprovada', agora }).itens.map((r) => r.versionId)).toEqual(['v1']);
    expect(filtrarBiblioteca(linhas, { situacao: 'agendado', agora }).itens.map((r) => r.versionId)).toEqual(['v2']);
    expect(filtrarBiblioteca(linhas, { dias: 1, agora }).total).toBe(2);
    expect(filtrarBiblioteca(Array.from({ length: 13 }, (_, i) => versao(i)), { agora }).itens).toHaveLength(12);
  });

  it('campanhas: nome ou peça, canal e situação', () => {
    const linhas = [campanha(1), campanha(2, { productName: 'Vestido Duna', channel: 'google_ads', status: 'aguardando_aprovacao' }), ...Array.from({ length: 10 }, (_, i) => campanha(i + 3))];
    expect(filtrarCampanhas(linhas, { q: 'duna' }).itens.map((c) => c.id)).toEqual(['c2']);
    expect(filtrarCampanhas(linhas, { canal: 'google_ads' }).total).toBe(1);
    expect(filtrarCampanhas(linhas, { situacao: 'aguardando_aprovacao' }).total).toBe(1);
    expect(filtrarCampanhas(linhas, {}).itens).toHaveLength(10);
  });

  it('calendário: o mesmo filtro vale para as três listas, cada uma com a sua página', () => {
    const jobs = [
      peca(1, { status: 'agendado', scheduledAt: '2026-06-02T12:00:00.000Z' }),
      peca(2, { status: 'agendado', scheduledAt: '2026-06-01T12:00:00.000Z' }),
      peca(3, { status: 'pausado', scheduledAt: '2026-06-01T12:00:00.000Z' }),
      ...Array.from({ length: 11 }, (_, i) => peca(i + 10, { status: 'aprovado' })),
    ];
    const agenda = filtrarAgenda(jobs, { pagina: { aprovadas: 2 } });
    expect(agenda.agendadas.itens.map((j) => j.id)).toEqual(['j2', 'j1']);
    expect(agenda.pausadas.total).toBe(1);
    expect([agenda.aprovadas.total, agenda.aprovadas.pagina, agenda.aprovadas.itens.length]).toEqual([11, 2, 1]);
    const camisas = filtrarAgenda(jobs, { q: 'camisa', pagina: {} });
    expect([camisas.agendadas.total, camisas.agendadas.deTotal, camisas.pausadas.total, camisas.aprovadas.total]).toEqual([1, 2, 1, 5]);
  });

  it('a ficha volta para a lista de onde foi aberta, e só para uma lista do estúdio', () => {
    expect(listaDeOrigem('biblioteca', 'canal=tiktok&pagina=2', 'aprovacoes')).toEqual({ nome: 'Biblioteca', href: '/estudio/biblioteca?canal=tiktok&pagina=2' });
    expect(listaDeOrigem(undefined, undefined, 'campanhas')).toEqual({ nome: 'Campanhas', href: '/estudio/campanhas' });
    expect(listaDeOrigem('//fora.com', 'https://fora.com', 'aprovacoes')).toEqual({ nome: 'Aprovações', href: '/estudio/aprovacoes' });
    expect(listaDeOrigem('constructor', '', 'aprovacoes').nome).toBe('Aprovações');
  });
});
