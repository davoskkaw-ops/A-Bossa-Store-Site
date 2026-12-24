import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import { historicoDe, ultimaReposicao } from '@/lib/services/admin-catalog';
import { AVISOS, descartar, formaRecusada, LINKS, operar, publicar, publicado, restaurar, salvar, situacaoDe } from '@/lib/services/textos';

const T0 = new Date('2026-12-24T12:00:00.000Z');
const depois = (min: number) => new Date(T0.getTime() + min * 60_000);
const ATOR = 'Gestão demonstração';
const texto = (confirmacao: string) => ({ ...AVISOS.padrao, confirmacao });

beforeEach(() => resetState());

describe('Textos da loja: rascunho, publicação e restauração', () => {
  it('sem nada publicado, vale o texto padrão', () => {
    expect(getState().textos).toBeUndefined();
    expect(publicado(getState(), AVISOS)).toEqual(AVISOS.padrao);
    expect(situacaoDe(getState(), AVISOS)).toMatchObject({ temRascunho: false, temVersao: false, historico: [] });
  });

  it('salvar guarda o rascunho e a loja não muda; publicar leva à loja e apaga o rascunho', () => {
    const s = getState();
    expect(salvar(s, AVISOS, texto('Anotado.'), ATOR, T0).ok).toBe(true);
    expect(publicado(s, AVISOS)).toEqual(AVISOS.padrao);
    expect(situacaoDe(s, AVISOS)).toMatchObject({ temRascunho: true, edicao: texto('Anotado.') });
    expect(publicar(s, AVISOS, texto('Anotado.'), ATOR, depois(1)).ok).toBe(true);
    expect(publicado(s, AVISOS).confirmacao).toBe('Anotado.');
    expect(situacaoDe(s, AVISOS)).toMatchObject({ temRascunho: false, temVersao: true });
  });

  it('publicar o que já está na loja não cria versão', () => {
    const s = getState();
    const antes = s.audit.length;
    expect(publicar(s, AVISOS, { ...AVISOS.padrao }, ATOR, T0)).toMatchObject({ ok: true, mensagem: expect.stringContaining('Nada mudou') });
    expect(s.audit).toHaveLength(antes);
    expect(situacaoDe(s, AVISOS).temVersao).toBe(false);
  });

  it('restaurar devolve à loja a versão anterior e descarta o rascunho pendente', () => {
    const s = getState();
    publicar(s, AVISOS, texto('Primeira.'), ATOR, T0);
    publicar(s, AVISOS, texto('Segunda.'), ATOR, depois(1));
    salvar(s, AVISOS, texto('Terceira.'), ATOR, depois(2));
    expect(restaurar(s, AVISOS, ATOR, depois(3)).ok).toBe(true);
    expect(publicado(s, AVISOS).confirmacao).toBe('Primeira.');
    expect(situacaoDe(s, AVISOS).temRascunho).toBe(false);
    expect(ultimaReposicao(s, AVISOS.prefixo)).toBe(depois(3).toISOString());
    expect(restaurar(s, AVISOS, ATOR, depois(4)).ok).toBe(true);
    expect(publicado(s, AVISOS).confirmacao).toBe('Segunda.');
  });

  it('descartar mantém a loja; sem rascunho ou sem versão, a recusa explica', () => {
    const s = getState();
    expect(descartar(s, AVISOS, ATOR, T0).ok).toBe(false);
    expect(restaurar(s, AVISOS, ATOR, T0).ok).toBe(false);
    salvar(s, AVISOS, texto('Rascunho.'), ATOR, T0);
    expect(descartar(s, AVISOS, ATOR, depois(1)).ok).toBe(true);
    expect(publicado(s, AVISOS)).toEqual(AVISOS.padrao);
    expect(situacaoDe(s, AVISOS).edicao).toEqual(AVISOS.padrao);
  });

  it('o histórico diz quem, quando e o que mudou, numa frase', () => {
    const s = getState();
    publicar(s, AVISOS, texto('Primeira.'), ATOR, T0);
    expect(historicoDe(s, AVISOS.prefixo)).toEqual([{ at: T0.toISOString(), actor: ATOR, text: 'publicado. Mudou: mensagem de confirmação.' }]);
  });
});

describe('Textos da loja: o que chega do painel', () => {
  const ALGUEM = 'Gestão demonstração';
  it('links com endereço de fora são recusados com o erro no campo, e nada muda', () => {
    const s = getState();
    const r = operar(s, 'links', 'publicar', { ...LINKS.padrao, instagram: 'https://golpe.com/bossa', conferidaPara: null }, ALGUEM, T0);
    expect(r).toMatchObject({ ok: false, erros: { instagram: expect.any(String) } });
    expect(s.textos).toBeUndefined();
  });

  it('a conferência guarda quem e quando, e continua a mesma ao publicar outro campo', () => {
    const s = getState();
    const lista = LINKS.padrao.meios;
    operar(s, 'links', 'publicar', { ...LINKS.padrao, conferidaPara: lista }, 'Primeira pessoa', T0);
    operar(s, 'links', 'publicar', { ...LINKS.padrao, email: 'oi@bossa.com', conferidaPara: lista }, 'Outra pessoa', depois(5));
    expect(publicado(s, LINKS).conferencia).toEqual({ por: 'Primeira pessoa', em: T0.toISOString() });
    operar(s, 'links', 'publicar', { ...LINKS.padrao, meios: ['pix'], conferidaPara: lista }, 'Outra pessoa', depois(6));
    expect(publicado(s, LINKS).conferencia).toBeUndefined();
  });

  it('grupo ou operação desconhecidos não gravam', () => {
    const s = getState();
    const antes = s.audit.length;
    for (const g of ['', 'settings', '__proto__', 'constructor', 'email:x']) expect(operar(s, g, 'publicar', {}, ALGUEM, T0).ok, g).toBe(false);
    expect(operar(s, 'avisos', 'apagar', {}, ALGUEM, T0).ok).toBe(false);
    expect(s.audit).toHaveLength(antes);
  });
});

describe('T3: formas de pagamento aceitas na compra', () => {
  const comMeios = (meios: string[]) => operar(getState(), 'links', 'publicar', { ...LINKS.padrao, meios, conferidaPara: null }, 'Gestão', T0);

  it('com a lista padrão, Pix e cartão passam', () => {
    expect(formaRecusada(getState(), 'pix')).toBeNull();
    expect(formaRecusada(getState(), 'cartao')).toBeNull();
  });

  it('sem nenhuma bandeira, o cartão é recusado; sem Pix, o Pix é recusado', () => {
    comMeios(['pix']);
    expect(formaRecusada(getState(), 'cartao')).toMatch(/cartão não está disponível/);
    expect(formaRecusada(getState(), 'pix')).toBeNull();
    comMeios(['elo']);
    expect(formaRecusada(getState(), 'pix')).toMatch(/Pix não está disponível/);
    expect(formaRecusada(getState(), 'cartao')).toBeNull();
  });

  it('rascunho não muda a compra', () => {
    operar(getState(), 'links', 'salvar', { ...LINKS.padrao, meios: ['pix'], conferidaPara: null }, 'Gestão', T0);
    expect(formaRecusada(getState(), 'cartao')).toBeNull();
  });
});
