// Duas telas da gestão abertas no mesmo texto: a segunda não apaga em silêncio o que a primeira publicou ou salvou.
import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { ModeloDeEmail, StoreState } from '@/lib/data/types';
import { EMAILS_EDITAVEIS } from '@/lib/domain/textos-email';
import { AVISOS, grupoDoEmail, LINKS, operar, POLITICAS, publicado, situacaoDe, type GrupoDeTexto } from '@/lib/services/textos';

const ANA = 'Ana';
const BIA = 'Bia';
const em = (minuto: number) => new Date(Date.UTC(2026, 11, 24, 19, minuto));
const estado = (): StoreState => structuredClone(createSeedState());
const comLinks = (mudar: object) => ({ ...LINKS.padrao, conferidaPara: null, ...mudar });
const politicas = (titulo: string) => ({
  politicas: Object.fromEntries(Object.entries(POLITICAS.padrao.politicas).map(([s, p]) => [s, { title: s === 'trocas' ? titulo : p.title, texto: p.paragraphs.join('\n') }])),
  perguntas: POLITICAS.padrao.perguntas,
});
const avisos = (confirmacao: string) => ({ ...AVISOS.padrao, confirmacao });
const envio = (saudacao: string) => ({ ...EMAILS_EDITAVEIS.envio.padrao, saudacao });
const versao = <T,>(s: StoreState, g: GrupoDeTexto<T>) => situacaoDe(s, g).versao;

describe('publicar a partir de uma tela antiga', () => {
  it('a aba que só mudou o TikTok não religa o Pix que a outra tirou', () => {
    const s = estado();
    const aberta = versao(s, LINKS);
    expect(operar(s, 'links', 'publicar', comLinks({ meios: ['visa'] }), ANA, em(5), aberta).ok).toBe(true);

    const r = operar(s, 'links', 'publicar', comLinks({ tiktok: 'https://www.tiktok.com/@bossa' }), BIA, em(9), aberta);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erro).toContain('Ana publicou outra versão em 24/12/2026, 16:05');
    expect(r.erro).toContain('ficou guardado como rascunho');
    expect(r.erros).toMatchObject({ versao: expect.any(String), guardado: expect.any(String) });
    expect(publicado(s, LINKS).meios).toEqual(['visa']);
    expect(situacaoDe(s, LINKS)).toMatchObject({
      temRascunho: true,
      edicao: { tiktok: 'https://www.tiktok.com/@bossa' },
      recusa: { actor: ANA, at: em(5).toISOString(), muda: 'TikTok e meios de pagamento' },
    });
  });

  const grupos: [string, GrupoDeTexto<never>, unknown, unknown][] = [
    ['politicas', POLITICAS as unknown as GrupoDeTexto<never>, politicas('Trocas da Ana'), politicas('Trocas da Bia')],
    ['avisos', AVISOS as unknown as GrupoDeTexto<never>, avisos('Da Ana.'), avisos('Da Bia.')],
    ['email:envio', grupoDoEmail('envio') as unknown as GrupoDeTexto<never>, envio('Da Ana'), envio('Da Bia')],
  ];
  it.each(grupos)('%s: a segunda publicação é recusada, e a loja fica com a primeira', (chave, g, daAna, daBia) => {
    const s = estado();
    const aberta = versao(s, g);
    expect(operar(s, chave, 'publicar', daAna, ANA, em(5), aberta).ok).toBe(true);
    const naLoja = structuredClone(publicado(s, g));
    expect(operar(s, chave, 'publicar', daBia, BIA, em(9), aberta)).toMatchObject({ ok: false, erros: { versao: expect.any(String) } });
    expect(publicado(s, g)).toEqual(naLoja);
  });

  it('todo modelo de e-mail confere a versão', () => {
    for (const m of Object.keys(EMAILS_EDITAVEIS) as ModeloDeEmail[]) {
      const s = estado();
      const texto = { ...EMAILS_EDITAVEIS[m].padrao, saudacao: 'Outra saudação' };
      expect(operar(s, `email:${m}`, 'publicar', texto, BIA, em(1), '').ok, m).toBe(false);
      expect(operar(s, `email:${m}`, 'publicar', texto, BIA, em(3), versao(s, grupoDoEmail(m))).ok, m).toBe(true);
    }
  });

  it('a mesma tela continua recusada até recarregar; recarregada, publica', () => {
    const s = estado();
    const aberta = versao(s, AVISOS);
    operar(s, 'avisos', 'publicar', avisos('Da Ana.'), ANA, em(5), aberta);
    operar(s, 'avisos', 'publicar', avisos('Da Bia.'), BIA, em(9), aberta);
    expect(operar(s, 'avisos', 'publicar', avisos('Da Bia.'), BIA, em(10), aberta).ok).toBe(false);
    expect(operar(s, 'avisos', 'salvar', avisos('Da Bia.'), BIA, em(11), aberta)).toMatchObject({ ok: false, erro: expect.stringContaining('já está guardado') });
    expect(publicado(s, AVISOS).confirmacao).toBe('Da Ana.');
    expect(operar(s, 'avisos', 'publicar', avisos('Da Bia.'), BIA, em(12), versao(s, AVISOS)).ok).toBe(true);
    expect(publicado(s, AVISOS).confirmacao).toBe('Da Bia.');
    expect(situacaoDe(s, AVISOS).recusa).toBeNull();
  });

  it('tela antiga, que não manda a versão, conta como desatualizada', () => {
    const s = estado();
    expect(operar(s, 'avisos', 'publicar', avisos('Da Bia.'), BIA, em(9), '')).toMatchObject({ ok: false, erros: { versao: expect.any(String) } });
    expect(publicado(s, AVISOS)).toEqual(AVISOS.padrao);
  });

  it('o mesmo conteúdo que já está na loja não é recusado', () => {
    const s = estado();
    const aberta = versao(s, AVISOS);
    operar(s, 'avisos', 'publicar', avisos('Igual.'), ANA, em(5), aberta);
    expect(operar(s, 'avisos', 'publicar', avisos('Igual.'), BIA, em(9), aberta)).toMatchObject({ ok: true, mensagem: expect.stringContaining('Nada mudou') });
  });
});

describe('rascunho de outra pessoa', () => {
  it('salvar por cima do rascunho de outra pessoa é recusado, e o dela fica', () => {
    const s = estado();
    const aberta = versao(s, AVISOS);
    expect(operar(s, 'avisos', 'salvar', avisos('Da Ana.'), ANA, em(5), aberta).ok).toBe(true);
    const r = operar(s, 'avisos', 'salvar', avisos('Da Bia.'), BIA, em(9), aberta);
    expect(r).toMatchObject({ ok: false, erro: expect.stringContaining('Ana salvou outro rascunho em 24/12/2026, 16:05') });
    expect(!r.ok && r.erro).toContain('continua nesta tela');
    expect(!r.ok && r.erros?.guardado).toBeFalsy();
    expect(situacaoDe(s, AVISOS).edicao.confirmacao).toBe('Da Ana.');
  });

  it('publicar com o rascunho de outra pessoa pendente é recusado sem trocar o rascunho', () => {
    const s = estado();
    const aberta = versao(s, AVISOS);
    operar(s, 'avisos', 'salvar', avisos('Da Ana.'), ANA, em(5), aberta);
    expect(operar(s, 'avisos', 'publicar', avisos('Da Bia.'), BIA, em(9), aberta).ok).toBe(false);
    expect(publicado(s, AVISOS)).toEqual(AVISOS.padrao);
    expect(situacaoDe(s, AVISOS)).toMatchObject({ temRascunho: true, edicao: { confirmacao: 'Da Ana.' }, recusa: null });
  });

  it('salvar depois de outra publicação é recusado', () => {
    const s = estado();
    const aberta = versao(s, AVISOS);
    operar(s, 'avisos', 'publicar', avisos('Da Ana.'), ANA, em(5), aberta);
    expect(operar(s, 'avisos', 'salvar', avisos('Da Bia.'), BIA, em(9), aberta).ok).toBe(false);
    expect(situacaoDe(s, AVISOS).temRascunho).toBe(false);
  });

  it('restaurar e descartar também conferem a versão que a tela mostrava', () => {
    const s = estado();
    operar(s, 'avisos', 'publicar', avisos('Primeira.'), ANA, em(1), versao(s, AVISOS));
    const aberta = versao(s, AVISOS);
    operar(s, 'avisos', 'salvar', avisos('Da Ana.'), ANA, em(2), aberta);
    expect(operar(s, 'avisos', 'restaurar', undefined, BIA, em(3), aberta)).toMatchObject({ ok: false, erro: expect.stringContaining('não foi restaurada') });
    expect(operar(s, 'avisos', 'descartar', undefined, BIA, em(3), aberta)).toMatchObject({ ok: false, erro: expect.stringContaining('não foi descartado') });
    expect(situacaoDe(s, AVISOS)).toMatchObject({ temRascunho: true, edicao: { confirmacao: 'Da Ana.' } });
    expect(operar(s, 'avisos', 'restaurar', undefined, BIA, em(4), versao(s, AVISOS)).ok).toBe(true);
    expect(publicado(s, AVISOS)).toEqual(AVISOS.padrao);
  });

  it('quem age recebe a marca nova e segue trabalhando na mesma tela', () => {
    const s = estado();
    const salvo = operar(s, 'avisos', 'salvar', avisos('Um.'), BIA, em(1), versao(s, AVISOS));
    const pub = operar(s, 'avisos', 'publicar', avisos('Dois.'), BIA, em(2), salvo.ok ? salvo.id : 'x');
    expect(pub.ok).toBe(true);
    expect(pub.ok && pub.id).toBe(versao(s, AVISOS));
  });
});
