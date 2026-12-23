import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** SQL sem comentários de linha (--), para casar só com as sentenças. */
const lerSql = (caminho: string): string =>
  readFileSync(new URL(caminho, import.meta.url), 'utf8')
    .split('\n')
    .map((linha) => linha.replace(/--.*$/, ''))
    .join('\n');

const MIGRACAO_1 = lerSql('../../supabase/migrations/0001_init.sql');
const MIGRACAO_2 = lerSql('../../supabase/migrations/0002_conta_gestao.sql');

/** Colunas de public.produtos, lidas do create table da 0001 (restrições ficam de fora). */
function colunasDeProdutos(sql: string): string[] {
  const corpo = sql.match(/create table public\.produtos \(([\s\S]*?)\n\);/)?.[1] ?? '';
  return corpo
    .split('\n')
    .map((linha) => linha.trim())
    .filter((linha) => /^[a-z_]+\s/.test(linha) && !/^(primary|unique|check|constraint)\b/.test(linha))
    .map((linha) => linha.split(/\s+/)[0]);
}

/** Sentenças grant ou revoke, com espaços normalizados e na ordem do arquivo. */
function sentencas(sql: string, verbo: 'grant' | 'revoke'): string[] {
  return [...sql.matchAll(new RegExp(`\\b${verbo}\\b[^;]+;`, 'g'))].map((m) => m[0].replace(/\s+/g, ' '));
}

/** Grant de tabela inteira (sem lista de colunas) que alcança produtos: todas as tabelas ou a própria produtos. */
function alcancaProdutosComoTabela(sentenca: string): boolean {
  const m = sentenca.match(/^grant (.+?) on (.+?) to (.+);$/);
  if (!m) return false;
  const [, privilegios, alvo] = m;
  return !privilegios.includes('(') && /all tables|public\.produtos\b/.test(alvo);
}

describe('privilégios do Supabase: custo do produto fora do alcance público (22.19)', () => {
  const grants = sentencas(MIGRACAO_2, 'grant');

  it('produtos tem custo_centavos na 0001, que é o dado a proteger', () => {
    expect(colunasDeProdutos(MIGRACAO_1)).toContain('custo_centavos');
  });

  it('anônimo e autenticado recebem select só nas colunas públicas de produtos', () => {
    const concessao = grants.find((s) => /^grant select \(.*\) on public\.produtos to /.test(s)) ?? '';
    const colunas = (concessao.match(/\((.*)\)/)?.[1] ?? '').split(',').map((c) => c.trim());
    expect(colunas.sort()).toEqual(colunasDeProdutos(MIGRACAO_1).filter((c) => c !== 'custo_centavos').sort());
    expect(concessao).toMatch(/ to anon, authenticated;$/);
  });

  it('nenhum grant de tabela inteira alcança produtos para o anônimo', () => {
    const paraAnon = grants.filter((s) => alcancaProdutosComoTabela(s) && / to .*\banon\b/.test(s));
    expect(paraAnon).toEqual([]);
  });

  it('autenticado recebe grant de tabela inteira e perde o select de produtos depois dele', () => {
    const posGrant = MIGRACAO_2.search(/grant select, insert, update, delete on all tables in schema public to authenticated;/);
    const posRevoke = MIGRACAO_2.search(/revoke select on public\.produtos from authenticated;/);
    expect(posGrant).toBeGreaterThanOrEqual(0);
    expect(posRevoke).toBeGreaterThan(posGrant);
  });

  it('o revoke de coluna que não tinha efeito saiu da 0002', () => {
    expect(MIGRACAO_2).not.toMatch(/revoke select \(custo_centavos\)/);
  });

  it('anônimo mantém leitura de variantes, looks, marcadores e momentos publicados', () => {
    expect(grants).toContain('grant select on public.variantes, public.looks, public.look_marcadores, public.vitrine_momentos to anon;');
  });
});
