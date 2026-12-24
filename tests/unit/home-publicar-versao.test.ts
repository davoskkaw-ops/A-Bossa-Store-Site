// Duas telas da gestão abertas na mesma versão: a segunda publicação não apaga a primeira em silêncio.
import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { Look, StoreState } from '@/lib/data/types';
import {
  descartarRascunhoLook,
  descartarRascunhoVitrine,
  publicacaoRecusada,
  publicarLook,
  publicarVitrine,
  restaurarVersaoVitrine,
  salvarLook,
  salvarVitrine,
  tirarLookDaLoja,
  versaoDaAbertura,
  versaoGravadaDoLook,
  type LookInput,
  type MomentoInput,
} from '@/lib/services/admin-catalog';

const ANA = 'Ana';
const BIA = 'Bia';
const em = (minuto: number) => new Date(Date.UTC(2026, 11, 24, 19, minuto));
const estado = (): StoreState => structuredClone(createSeedState());

describe('abertura: publicar a partir de uma tela aberta antes de outra publicação', () => {
  /** A abertura como a tela a mostra, com o texto alternativo de um destaque trocado. */
  const tela = (state: StoreState, posicao: number, alt: string): MomentoInput[] =>
    (state.heroDraft ?? state.hero).map((h, i) => ({ id: h.id, productId: h.productId, ordem: i + 1, alt: i === posicao ? alt : h.alt }));

  it('recusa a segunda publicação, diz quem publicou e quando, e guarda o rascunho de quem tentou', () => {
    const state = estado();
    const vista = versaoDaAbertura(state);
    const daAna = tela(state, 0, 'Blazer da Ana');
    const daBia = tela(state, 3, 'Bolsa da Bia');
    expect(publicarVitrine(state, daAna, ANA, em(5), vista).ok).toBe(true);

    const r = publicarVitrine(state, daBia, BIA, em(9), vista);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erro).toContain('Ana publicou outra versão em 24/12/2026, 16:05');
    expect(r.erro).toContain('guardado como rascunho');
    expect(r.erros?.versao).toBeTruthy();
    expect(state.hero[0].alt).toBe('Blazer da Ana');
    expect(state.hero[3].alt).not.toBe('Bolsa da Bia');
    expect(state.heroDraft?.[3].alt).toBe('Bolsa da Bia');
    expect(publicacaoRecusada(state, 'Vitrine:')).toMatchObject({ actor: ANA, at: em(5).toISOString() });
  });

  it('depois de recarregar, publica', () => {
    const state = estado();
    const vista = versaoDaAbertura(state);
    publicarVitrine(state, tela(state, 0, 'Blazer da Ana'), ANA, em(5), vista);
    publicarVitrine(state, tela(estado(), 3, 'Bolsa da Bia'), BIA, em(9), vista);
    descartarRascunhoVitrine(state, BIA, em(10));
    expect(publicacaoRecusada(state, 'Vitrine:')).toBeNull();
    expect(publicarVitrine(state, tela(state, 3, 'Bolsa da Bia'), BIA, em(11), versaoDaAbertura(state)).ok).toBe(true);
    expect(state.hero.map((h) => h.alt)).toEqual(expect.arrayContaining(['Blazer da Ana', 'Bolsa da Bia']));
  });

  it('a mesma tela publica duas vezes seguidas com a versão que a primeira publicação devolveu', () => {
    const state = estado();
    const r = publicarVitrine(state, tela(state, 0, 'Primeiro'), ANA, em(1), versaoDaAbertura(state));
    expect(r).toMatchObject({ ok: true, id: versaoDaAbertura(state) });
    expect(publicarVitrine(state, tela(state, 0, 'Segundo'), ANA, em(1), r.ok ? r.id : '').ok).toBe(true);
  });

  it('não troca o rascunho que outra pessoa salvou depois: avisa que o preenchido continua na tela', () => {
    const state = estado();
    const vista = versaoDaAbertura(state);
    publicarVitrine(state, tela(state, 0, 'Blazer da Ana'), ANA, em(1), vista);
    salvarVitrine(state, tela(state, 1, 'Rascunho da Ana'), ANA, em(2));
    const r = publicarVitrine(state, tela(estado(), 3, 'Bolsa da Bia'), BIA, em(3), vista);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toContain('continua nesta tela');
    expect(state.heroDraft?.[1].alt).toBe('Rascunho da Ana');
  });

  it('salvar rascunho não conta como outra versão, e restaurar conta', () => {
    const state = estado();
    const vista = versaoDaAbertura(state);
    salvarVitrine(state, tela(state, 1, 'Rascunho'), ANA, em(1));
    expect(versaoDaAbertura(state)).toBe(vista);
    publicarVitrine(state, tela(state, 0, 'Blazer da Ana'), ANA, em(2), vista);
    const depois = versaoDaAbertura(state);
    restaurarVersaoVitrine(state, BIA, em(3));
    const r = publicarVitrine(state, tela(state, 2, 'Perfume'), ANA, em(4), depois);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toContain('Bia publicou outra versão');
  });

  it('pedido sem a versão da tela é recusado, e publicar o que já está na loja não é conflito', () => {
    const state = estado();
    expect(publicarVitrine(state, tela(state, 0, 'X'), ANA, em(1), '').ok).toBe(false);
    delete state.heroDraft;
    expect(publicarVitrine(state, tela(state, -1, ''), ANA, em(2), '')).toMatchObject({ ok: true, id: versaoDaAbertura(state) });
  });
});

describe('look: publicar a partir de uma tela aberta antes de outra publicação', () => {
  const doLook = (state: StoreState): Look => state.looks.find((l) => l.id === 'look-linho')!;
  const tela = (look: Look, mudanca: Partial<LookInput> = {}): LookInput => ({
    id: look.id,
    title: look.title,
    alt: look.alt,
    hotspots: structuredClone(look.hotspots),
    versaoMovelConferida: true,
    versaoVista: versaoGravadaDoLook(look),
    ...mudanca,
  });

  it('recusa a segunda publicação e guarda o rascunho; a primeira continua na loja', () => {
    const state = estado();
    const aberta = structuredClone(doLook(state));
    const movido = aberta.hotspots.map((h) => (h.n === 2 ? { ...h, x: 0.35 } : h));
    expect(publicarLook(state, tela(aberta, { hotspots: movido }), ANA, em(5)).ok).toBe(true);
    const r = publicarLook(state, tela(aberta, { title: 'Título da Bia' }), BIA, em(9));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toContain('Ana publicou outra versão em 24/12/2026, 16:05');
    const look = doLook(state);
    expect(look.hotspots.find((h) => h.n === 2)?.x).toBe(0.35);
    expect(look.title).toBe(aberta.title);
    expect(look.draft?.title).toBe('Título da Bia');
    expect(publicacaoRecusada(state, 'Look look-linho:')).toMatchObject({ actor: ANA });

    descartarRascunhoLook(state, 'look-linho', BIA, em(10));
    expect(publicarLook(state, tela(doLook(state), { title: 'Título da Bia' }), BIA, em(11)).ok).toBe(true);
    expect(doLook(state)).toMatchObject({ title: 'Título da Bia' });
    expect(doLook(state).hotspots.find((h) => h.n === 2)?.x).toBe(0.35);
  });

  it('uma publicação em outro look não interfere', () => {
    const state = estado();
    const aberta = structuredClone(doLook(state));
    const outro = state.looks.find((l) => l.id !== 'look-linho' && l.published)!;
    publicarLook(state, tela(outro, { title: 'Outro título' }), ANA, em(1));
    expect(publicarLook(state, tela(aberta, { title: 'Novo' }), BIA, em(2)).ok).toBe(true);
  });

  it('look fora da loja: quem salvou na própria tela publica em seguida; a tela antiga é recusada', () => {
    const state = estado();
    tirarLookDaLoja(state, 'look-linho', ANA, em(1));
    const aberta = structuredClone(doLook(state));
    const salvo = salvarLook(state, tela(aberta, { title: 'Salvo pela Ana' }), ANA, em(2));
    expect(salvo).toMatchObject({ ok: true, id: versaoGravadaDoLook(doLook(state)) });
    const r = publicarLook(state, tela(aberta, { alt: 'Texto da Bia' }), BIA, em(3));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toContain('Ana salvou outra versão');
    expect(publicarLook(state, tela(aberta, { title: 'Salvo pela Ana', versaoVista: salvo.ok ? salvo.id : '' }), ANA, em(4)).ok).toBe(true);
  });

  it('tirar da loja um look com rascunho devolve a versão que passou a valer', () => {
    const state = estado();
    const aberta = structuredClone(doLook(state));
    salvarLook(state, tela(aberta, { title: 'Rascunho' }), ANA, em(1));
    expect(tirarLookDaLoja(state, 'look-linho', ANA, em(2))).toMatchObject({ ok: true, id: versaoGravadaDoLook(doLook(state)) });
    expect(publicarLook(state, tela(aberta, { title: 'Rascunho', versaoVista: versaoGravadaDoLook(doLook(state)) }), ANA, em(3)).ok).toBe(true);
  });
});
