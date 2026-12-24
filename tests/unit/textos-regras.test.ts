import { describe, expect, it } from 'vitest';
import type { LinksDaLoja } from '@/lib/data/types';
import { AVISOS_PADRAO, LINKS_PADRAO, POLITICAS_PADRAO, PERGUNTAS_PADRAO } from '@/lib/domain/textos-padrao';
import { destinoDoCanal, lerAvisos, lerLinks, lerPoliticas, perguntasDaAjuda, respostaDePagamento, type LinksInput } from '@/lib/domain/textos';

const entrada = (p: Partial<LinksInput> = {}): LinksInput => ({ ...LINKS_PADRAO, conferidaPara: null, ...p });
const quem = { por: 'Gestão', em: '2026-12-24T12:00:00.000Z' };
const ler = (p: Partial<LinksInput>, anteriores: LinksDaLoja[] = []) => lerLinks(entrada(p), quem, anteriores);
const valor = (p: Partial<LinksInput>, anteriores: LinksDaLoja[] = []) => {
  const r = ler(p, anteriores);
  if ('erros' in r) throw new Error(JSON.stringify(r.erros));
  return r.valor;
};
const erros = (p: Partial<LinksInput>) => {
  const r = ler(p);
  return 'erros' in r ? Object.keys(r.erros) : [];
};

describe('T2: endereços dos canais', () => {
  it('Instagram só aceita o perfil em instagram.com, com ou sem www', () => {
    for (const v of ['https://instagram.com/bossa.store', 'https://www.instagram.com/bossa.store/', ' https://www.instagram.com/bossa.store ']) {
      expect(valor({ instagram: v }).instagram).toBe('https://www.instagram.com/bossa.store');
    }
    for (const v of ['http://instagram.com/bossa', 'https://instagram.com.golpe.com/bossa', 'https://golpe.com/bossa', 'javascript:alert(1)', 'https://www.instagram.com/', 'https://www.instagram.com/p/abc', '@bossa', 'https://www.instagram.com/bossa?x=1']) {
      expect(erros({ instagram: v }), v).toEqual(['instagram']);
    }
  });

  it('TikTok só aceita o perfil com arroba', () => {
    expect(valor({ tiktok: 'https://tiktok.com/@bossa.store' }).tiktok).toBe('https://www.tiktok.com/@bossa.store');
    for (const v of ['https://www.tiktok.com/bossa', 'https://vm.tiktok.com/@bossa', 'https://www.tiktok.com/@bossa/video/1']) expect(erros({ tiktok: v }), v).toEqual(['tiktok']);
  });

  it('WhatsApp guarda só os números com DDD e abre em wa.me', () => {
    for (const v of ['(81) 99999-8888', '81999998888', '+55 81 99999-8888', '5581999998888']) expect(valor({ whatsapp: v }).whatsapp).toBe('81999998888');
    expect(valor({ whatsapp: '(55) 3333-4444' }).whatsapp).toBe('5533334444');
    expect(valor({ whatsapp: '(55) 93333-4444' }).whatsapp).toBe('55933334444');
    for (const v of ['99999-8888', '+1 415 555 0100 22', 'https://wa.me/5581999998888', '01999998888', '11111111111']) expect(erros({ whatsapp: v }), v).toEqual(['whatsapp']);
    expect(destinoDoCanal(valor({ whatsapp: '81999998888' }), 'whatsapp')).toBe('https://wa.me/5581999998888');
  });

  it('e-mail é obrigatório e válido; canal vazio não tem destino', () => {
    expect(erros({ email: '' })).toEqual(['email']);
    expect(erros({ email: 'a@b' })).toEqual(['email']);
    expect(erros({ email: 'a@b.com?bcc=c@d.com' })).toEqual(['email']);
    expect(destinoDoCanal(valor({ email: 'Oi@Bossa.com' }), 'email')).toBe('mailto:oi@bossa.com');
    expect(destinoDoCanal(LINKS_PADRAO, 'instagram')).toBeNull();
  });
});

describe('T3: meios de pagamento', () => {
  it('pelo menos um fica marcado, na ordem do rodapé e só os conhecidos', () => {
    expect(erros({ meios: [] })).toEqual(['meios']);
    expect(erros({ meios: ['boleto'] })).toEqual(['meios']);
    expect(valor({ meios: ['pix', 'visa', 'visa'] }).meios).toEqual(['visa', 'pix']);
  });

  it('a conferência vale para a lista exata; mudar a lista desfaz', () => {
    const conferida = valor({ meios: ['visa', 'pix'], conferidaPara: ['visa', 'pix'] });
    expect(conferida.conferencia).toEqual(quem);
    expect(valor({ meios: ['visa'], conferidaPara: ['visa', 'pix'] }, [conferida]).conferencia).toBeUndefined();
    const antiga = { ...conferida, conferencia: { por: 'Outra pessoa', em: '2026-12-01T10:00:00.000Z' } };
    expect(valor({ meios: ['visa', 'pix'], conferidaPara: ['visa', 'pix'] }, [antiga]).conferencia).toEqual(antiga.conferencia);
  });

  it('a resposta da Ajuda sai da lista', () => {
    const fim = ' As opções disponíveis aparecem na etapa de pagamento, antes de confirmar o pedido.';
    expect(respostaDePagamento(LINKS_PADRAO.meios, 1)).toBe(`Você pode pagar com Pix ou cartão de crédito.${fim}`);
    expect(respostaDePagamento(['pix'], 6)).toBe(`Você pode pagar com Pix.${fim}`);
    expect(respostaDePagamento(['visa'], 1)).toBe(`Você pode pagar com cartão de crédito.${fim}`);
    expect(respostaDePagamento(['visa', 'pix'], 3)).toBe(`Você pode pagar com Pix ou cartão de crédito. No cartão, a compra pode ser dividida em até 3 vezes.${fim}`);
  });
});

describe('T4: políticas e perguntas', () => {
  const base = () => ({
    politicas: Object.fromEntries(Object.entries(POLITICAS_PADRAO).map(([k, p]) => [k, { title: p.title, texto: p.paragraphs.join('\n\n') }])),
    perguntas: PERGUNTAS_PADRAO.map((p) => ({ ...p })),
  });
  const lidos = (muda: (b: ReturnType<typeof base>) => void) => {
    const b = base();
    muda(b);
    return lerPoliticas(b);
  };
  const erro = (muda: (b: ReturnType<typeof base>) => void) => {
    const r = lidos(muda);
    return 'erros' in r ? r.erros : {};
  };

  it('o padrão passa e volta igual', () => {
    expect(lerPoliticas(base())).toEqual({ valor: { politicas: POLITICAS_PADRAO, perguntas: PERGUNTAS_PADRAO } });
  });

  it('título e ao menos um parágrafo são obrigatórios; marcação é recusada; há limites', () => {
    expect(erro((b) => (b.politicas.trocas.title = ' '))).toHaveProperty('trocas-titulo');
    expect(erro((b) => (b.politicas.trocas.texto = ' \n '))).toHaveProperty('trocas-texto');
    expect(erro((b) => (b.politicas.trocas.texto = 'Leia <b>isto</b>'))['trocas-texto']).toMatch(/texto simples/);
    expect(erro((b) => (b.politicas.trocas.title = '<script>'))).toHaveProperty('trocas-titulo');
    expect(erro((b) => (b.politicas.trocas.texto = 'a'.repeat(1501)))['trocas-texto']).toMatch(/1\.500/);
  });

  it('pergunta entra, sai e muda de ordem, menos a de pagamento, que não sai nem guarda resposta', () => {
    const r = lidos((b) => {
      b.perguntas = [b.perguntas[1], { id: 'nova', question: 'Vocês embrulham?', answer: 'Sim.' }, b.perguntas[0]];
      b.perguntas[0].answer = 'Aceitamos boleto.';
    });
    if ('erros' in r) throw new Error('recusado');
    expect(r.valor.perguntas.map((p) => [p.id, p.answer])).toEqual([['pagamento', ''], ['nova', 'Sim.'], ['conta', PERGUNTAS_PADRAO[0].answer]]);
    expect(erro((b) => (b.perguntas = b.perguntas.filter((p) => p.id !== 'pagamento')))).toHaveProperty('perguntas');
    expect(erro((b) => (b.perguntas[0].answer = ''))).toHaveProperty('pergunta-conta-resposta');
    expect(erro((b) => (b.perguntas[0].question = ''))).toHaveProperty('pergunta-conta-pergunta');
    expect(erro((b) => b.perguntas.push({ ...b.perguntas[0] }))).toHaveProperty('perguntas');
  });

  it('entrada fora do formato é recusada sem quebrar', () => {
    for (const x of [null, undefined, 1, {}, { politicas: null, perguntas: 'x' }]) expect(lerPoliticas(x)).toHaveProperty('erros');
  });

  it('a Ajuda recebe a resposta de pagamento montada', () => {
    const p = perguntasDaAjuda(PERGUNTAS_PADRAO, ['pix'], 1);
    expect(p.find((x) => x.id === 'pagamento')?.answer).toMatch(/^Você pode pagar com Pix\./);
    expect(p).toHaveLength(5);
  });
});

describe('T6: textos do aviso de reposição', () => {
  it('os dois são obrigatórios, sem marcação', () => {
    expect(lerAvisos(AVISOS_PADRAO)).toEqual({ valor: AVISOS_PADRAO });
    expect(lerAvisos({ autorizacao: '', confirmacao: '<i>' })).toEqual({ erros: { autorizacao: expect.any(String), confirmacao: expect.any(String) } });
  });
});
