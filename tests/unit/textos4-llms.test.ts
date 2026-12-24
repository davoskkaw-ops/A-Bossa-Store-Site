// /llms.txt: endereço público, sem aviso interno e com as políticas publicadas.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/llms.txt/route';
import { getState, resetState } from '@/lib/data/store';
import { operar, POLITICAS } from '@/lib/services/textos';

vi.mock('server-only', () => ({}));

const T0 = new Date('2026-12-24T12:00:00.000Z');
const llms = async () => (await GET()).text();

beforeEach(() => resetState());

describe('TX4: /llms.txt', () => {
  it('lista as políticas publicadas, com título e endereço, sem aviso interno', async () => {
    const politicas = Object.fromEntries(Object.entries(POLITICAS.padrao.politicas).map(([s, p]) => [s, { title: s === 'trocas' ? 'Trocas [novas]' : p.title, texto: p.paragraphs.join('\n') }]));
    expect(operar(getState(), 'politicas', 'publicar', { politicas, perguntas: POLITICAS.padrao.perguntas }, 'Gestão', T0).ok).toBe(true);
    const texto = await llms();
    expect(texto).toMatch(/^## Políticas$/m);
    expect(texto).toContain('- [Trocas \\[novas\\]](https://abossastore.com.br/politicas/trocas)');
    expect(texto.match(/\/politicas\//g)).toHaveLength(6);
    expect(texto).not.toMatch(/rascunho|revisão|a confirmar|em cadastro/i);
  });

  it('o rascunho da política não aparece, e sem peça publicada a seção de categorias some', async () => {
    const politicas = Object.fromEntries(Object.entries(POLITICAS.padrao.politicas).map(([s, p]) => [s, { title: `Novo ${s}`, texto: p.paragraphs.join('\n') }]));
    operar(getState(), 'politicas', 'salvar', { politicas, perguntas: POLITICAS.padrao.perguntas }, 'Gestão', T0);
    getState().products.forEach((p) => (p.status = 'rascunho'));
    const texto = await llms();
    expect(texto).not.toContain('Novo ');
    expect(texto).not.toMatch(/Categorias|Em cadastro/);
  });
});
