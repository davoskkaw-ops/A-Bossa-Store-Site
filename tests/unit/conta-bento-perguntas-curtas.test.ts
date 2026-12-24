// Perguntas curtas ao Bento sobre o catálogo: peça que existe leva a ela; o que não existe é dito; nada é inventado.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bentoReply } from '@/app/actions/bento';
import { getState, resetState } from '@/lib/data/store';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth/session', () => ({ getSessionUser: async () => null }));

const perguntar = async (q: string) => {
  const r = await bentoReply(q);
  return { intent: r.intent, text: r.text.replace(/\u00a0/g, ' '), leva: r.actions.map((a) => a.href) };
};
const BLUSA = 'Blusa de seda, R$ 179,00: com estoque em Marfim (P e M).';
const NAO_HA = { intent: 'produto', text: 'Não encontrei essa peça na loja agora. Fale com a equipe para conferir.', leva: ['/ajuda#contato'] };

const publicar = (slug: string) => {
  const s = getState();
  s.products = s.products.map((p) => (p.slug === slug ? { ...p, status: 'publicado' } : p));
};

beforeEach(() => resetState());

describe('peça à venda', () => {
  it.each([
    ['Tem blusa?', BLUSA, ['/produto/blusa-de-seda']],
    ['blusa', BLUSA, ['/produto/blusa-de-seda']],
    ['Blusas', BLUSA, ['/produto/blusa-de-seda']],
    ['Oi, vocês têm blusa?', BLUSA, ['/produto/blusa-de-seda']],
    ['seda', BLUSA, ['/produto/blusa-de-seda']],
    ['polo', 'Polo de algodão, R$ 149,00: com estoque em Café (P, M, G e GG).', ['/produto/polo-de-algodao']],
    ['Tem polo?', 'Polo de algodão, R$ 149,00: com estoque em Café (P, M, G e GG).', ['/produto/polo-de-algodao']],
    ['tem camisa M?', 'Camisa de linho, R$ 189,00: com estoque em Marfim (M), Areia (M) e Café (M).', ['/produto/camisa-de-linho']],
    ['relógio', 'Relógio de aço, R$ 929,00: com estoque em Ouro.', ['/produto/relogio-aco']],
  ])('%s', async (pergunta, text, leva) => {
    expect(await perguntar(pergunta)).toEqual({ intent: 'produto', text, leva });
  });

  it('perfume leva aos dois perfumes', async () => {
    const r = await perguntar('perfume');
    expect(r.leva).toEqual(['/produto/perfume-cafe-amadeirado', '/produto/perfume-marfim-floral']);
    expect(r.text).toContain('R$ 459,00: com estoque');
  });
});

describe('peça com numeração', () => {
  beforeEach(() => publicar('cinto-de-couro'));

  it('publicada, passa a ser encontrada, com a numeração perguntada', async () => {
    expect(await perguntar('cinto')).toEqual({ intent: 'produto', text: 'Cinto de couro, R$ 129,00: com estoque em Café (90 e 100).', leva: ['/produto/cinto-de-couro'] });
    expect((await perguntar('Tem cinto 90?')).text).toBe('Cinto de couro, R$ 129,00: com estoque em Café (90).');
    expect((await perguntar('cinto 100 cm')).text).toBe('Cinto de couro, R$ 129,00: com estoque em Café (100).');
  });

  it('numeração que não existe é dita, com as que há', async () => {
    expect((await perguntar('Tem cinto 95?')).text).toBe('Cinto de couro, R$ 129,00: não há tamanho 95. Há em Café (90 e 100).');
  });

  it.each(['cinto até 150 reais', 'cinto por R$ 100', 'tem cinto por menos de R$ 150,00?'])('valor em dinheiro não vira tamanho: %s', async (pergunta) => {
    const r = await perguntar(pergunta);
    expect(r.leva).toEqual(['/produto/cinto-de-couro']);
    expect(r.text).not.toContain('não há tamanho');
  });
});

describe('o que a loja não tem', () => {
  it('tamanho que não existe na peça é dito, com os que há', async () => {
    expect((await perguntar('blusa GG')).text).toBe('Blusa de seda, R$ 179,00: não há tamanho GG. Há em Marfim (P e M).');
  });

  it.each(['cinto', 'Tem cinto 95?', 'tem jaqueta?', 'Tem sapato?', 'tênis 42', 'vocês têm saias?', 'brincos'])('%s: diz que não encontrou', async (pergunta) => {
    expect(await perguntar(pergunta)).toEqual(NAO_HA);
  });
});

describe('o que não é pergunta de peça continua como antes', () => {
  it.each([
    ['asdfgh', 'desconhecido'],
    ['Vocês servem café?', 'desconhecido'],
    ['Qual o endereço da Ana Lima?', 'desconhecido'],
    ['Vocês contratam?', 'desconhecido'],
    ['oi', 'saudacao'],
    ['Bom dia!', 'saudacao'],
    ['quero trocar a blusa', 'troca'],
    ['a blusa chega amanhã?', 'entrega'],
    ['o que combina com a blusa?', 'combinacao'],
    ['qual a senha da blusa', 'dados_pessoais'],
  ])('%s', async (pergunta, intent) => {
    expect((await perguntar(pergunta)).intent).toBe(intent);
  });
});
