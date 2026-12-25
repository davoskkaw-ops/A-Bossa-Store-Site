import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Publicação recusada por outra pessoa ter mudado a loja antes: depois de "Recarregar a página", quem vai publicar por
// cima precisa ver a mudança da outra pessoa ANTES de alcançar o botão (conferência da terceira rodada, item H5).
const ler = (caminho: string) => readFileSync(join(process.cwd(), caminho), 'utf8');

describe('recarregar depois da recusa', () => {
  const outraVersao = ler('components/admin/OutraVersao.tsx');

  it('a página recarregada não volta à rolagem antiga: abre no aviso, que recebe o foco', () => {
    const botao = outraVersao.slice(outraVersao.indexOf('export function RecarregarPagina'));
    expect(botao).toContain("window.history.scrollRestoration = 'manual'");
    expect(botao).toContain('window.sessionStorage.setItem(RECARREGOU');
    expect(botao.indexOf('window.scrollTo(0, 0)')).toBeLessThan(botao.indexOf('window.location.reload()'));
    const aviso = outraVersao.slice(outraVersao.indexOf('export function OutraVersao('), outraVersao.indexOf('export function OutraVersaoAoPublicar'));
    expect(aviso).toContain('scrollIntoView');
    expect(aviso).toContain('focus({ preventScroll: true })');
    expect(aviso).toContain('tabIndex={-1}');
    // A marca vale por pouco tempo e é apagada ao ser lida: não puxa a rolagem em outra visita.
    expect(aviso).toContain('window.sessionStorage.removeItem(RECARREGOU)');
    expect(aviso).toContain('VALIDADE_MS');
  });

  it.each([
    ['components/admin/HeroEditor.tsx', 'recusa && temRascunho', 'Publicar abertura'],
    ['components/admin/LookEditor.tsx', 'recusa && look.temRascunho', 'Publicar look'],
  ])('%s repete o aviso junto do botão Publicar', (arquivo, condicao, botao) => {
    const fonte = ler(arquivo);
    const aviso = fonte.indexOf(`{${condicao} ? <OutraVersaoAoPublicar`);
    expect(aviso).toBeGreaterThan(-1);
    // O aviso vem logo antes do botão, no mesmo bloco de ações.
    const distancia = fonte.indexOf(botao, aviso) - aviso;
    expect(distancia).toBeGreaterThan(0);
    expect(distancia).toBeLessThan(700);
  });

  it('a página do look entrega ao editor quem mudou o look antes', () => {
    expect(ler('app/admin/vitrine/looks/[id]/page.tsx')).toContain('recusa={v.recusa}');
  });
});
