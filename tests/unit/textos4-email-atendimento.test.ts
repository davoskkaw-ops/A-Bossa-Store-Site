// O e-mail de atendimento publicado vale em toda tela: ninguém lê o endereço fixo da marca.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LINKS } from '@/lib/services/textos';

const arquivos = (pasta: string): string[] =>
  readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n);
    return statSync(c).isDirectory() ? arquivos(c) : /\.tsx?$/.test(n) ? [c] : [];
  });

describe('TX3: e-mail de atendimento', () => {
  it('nenhuma tela nem e-mail usa o endereço fixo: só o texto padrão, que vale até a primeira publicação', () => {
    const usos = ['app', 'components', 'lib'].flatMap(arquivos).filter((a) => /supportEmail|atendimento@/.test(readFileSync(a, 'utf8')));
    expect(usos.map((a) => a.replaceAll('\\', '/')).sort()).toEqual(['lib/config/brand.ts', 'lib/domain/textos-padrao.ts']);
    expect(LINKS.padrao.email).toMatch(/@/);
  });
});
