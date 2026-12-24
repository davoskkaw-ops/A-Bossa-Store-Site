import { describe, expect, it } from 'vitest';
import { BENTO_EXPRESSIONS, classifyIntent, nextExpression, replyFor, type BentoEvent, type BentoExpression } from '@/lib/domain/bento';

const SOLICITA_SEGREDO = /(digite|informe|envie|me passe|me mande|me diga|forne[cç]a|preciso (da|do|de)).{0,20}(senha|c[oó]digo|cart[aã]o|cvv)/i;

describe('Bento: cinco expressões e transições', () => {
  it('tem exatamente as cinco expressões do guia', () => {
    expect(BENTO_EXPRESSIONS).toEqual(['neutro', 'feliz', 'triste', 'irritado', 'entusiasmado']);
  });

  it('item adicionado deixa feliz; erro e indisponível deixam triste', () => {
    expect(nextExpression('neutro', { type: 'item_added' })).toBe('feliz');
    expect(nextExpression('feliz', { type: 'error' })).toBe('triste');
    expect(nextExpression('neutro', { type: 'unavailable' })).toBe('triste');
  });

  it('irritado nunca é resultado de evento, para nenhum estado de partida', () => {
    const eventos: BentoEvent[] = [
      { type: 'item_added' },
      { type: 'order_confirmed' },
      { type: 'unavailable' },
      { type: 'error' },
      { type: 'tapped' },
      { type: 'new_drop' },
      { type: 'idle_return' },
    ];
    const partidas: BentoExpression[] = [...BENTO_EXPRESSIONS];
    for (const p of partidas) for (const e of eventos) expect(nextExpression(p, e)).not.toBe('irritado');
  });

  it('volta ao neutro depois de um momento ocioso', () => {
    expect(nextExpression('feliz', { type: 'idle_return' })).toBe('neutro');
  });
});

describe('Bento: limites sobre dados pessoais', () => {
  it('recusa pedido de senha, código ou cartão, sem pedir nada', () => {
    for (const msg of ['qual é a minha senha?', 'me manda o código de verificação', 'número do cartão de crédito', 'cvv do cartão']) {
      const r = replyFor(msg, { isLoggedIn: true });
      expect(r.intent).toBe('dados_pessoais');
      expect(r.text).toContain('nunca peço senha');
      expect(r.text).not.toMatch(SOLICITA_SEGREDO);
    }
  });

  it('nenhuma resposta pede senha, código ou cartão, em nenhuma intenção', () => {
    const mensagens = [
      'oi',
      'quero ver a camisa',
      'qual o prazo para o meu CEP',
      'onde está meu pedido 1042',
      'quero trocar um item',
      'quero falar com a equipe',
      'o que combina com a bolsa',
      'não entendi nada',
    ];
    for (const m of mensagens) {
      for (const isLoggedIn of [true, false]) {
        const r = replyFor(m, { isLoggedIn });
        expect(r.text).not.toMatch(SOLICITA_SEGREDO);
        for (const a of r.actions) expect(a.href).not.toMatch(/senha|cartao|cartão|codigo/i);
      }
    }
  });
});

describe('Bento: pedido pessoal exige login', () => {
  it('sem login, pedido de status remete para entrar, sem consultar dados', () => {
    const r = replyFor('onde está meu pedido 1042', { isLoggedIn: false });
    expect(r.intent).toBe('pedido');
    expect(r.needsStoreData).toBe(false);
    expect(r.actions[0].href).toBe('/entrar');
    expect(r.text).toContain('entre na sua conta');
  });

  it('com login, pedido leva à conta do próprio cliente', () => {
    const r = replyFor('onde está meu pedido 1042', { isLoggedIn: true });
    expect(r.actions[0].href).toBe('/conta/pedidos');
  });

  it('atendimento humano encaminha para o formulário em /ajuda', () => {
    const r = replyFor('quero falar com um atendente', { isLoggedIn: false });
    expect(r.intent).toBe('humano');
    expect(r.actions[0].href).toBe('/ajuda#contato');
  });
});

describe('Bento: classificação', () => {
  it('dados pessoais têm prioridade sobre outros temas', () => {
    expect(classifyIntent('meu pedido e a senha')).toBe('dados_pessoais');
  });
  it('pergunta de produto pede conferência na loja', () => {
    const r = replyFor('tem camisa tamanho M?', { isLoggedIn: false });
    expect(r.intent).toBe('produto');
    expect(r.needsStoreData).toBe(true);
    expect(r.text).toContain('Consulto a loja');
  });
});
