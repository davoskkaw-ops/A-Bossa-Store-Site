import { describe, expect, it } from 'vitest';
import { filterCatalog, normalizeText } from '@/lib/domain/catalog';
import { SEED_PRODUCTS } from '@/lib/data/seed';
import { classifyIntent, nextExpression, replyFor, BENTO_EXPRESSIONS } from '@/lib/domain/bento';
import { canPublish, canRegenerate, authorizeBudget, canActivateCampaign, canRequestCampaignApproval } from '@/lib/domain/content';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { createSessionToken, readSessionToken, resolveAuthSecret } from '@/lib/auth/session-token';

const SECRET = 'x'.repeat(40);

describe('catálogo', () => {
  it('unissex aparece em Feminino e Masculino sem duplicar produto', () => {
    const fem = filterCatalog(SEED_PRODUCTS, { department: 'feminino' });
    const mas = filterCatalog(SEED_PRODUCTS, { department: 'masculino' });
    expect(fem.some((p) => p.id === 'p-camisa-linho')).toBe(true);
    expect(mas.some((p) => p.id === 'p-camisa-linho')).toBe(true);
    expect(filterCatalog(SEED_PRODUCTS, {}).filter((p) => p.id === 'p-camisa-linho')).toHaveLength(1);
  });
  it('Complementos reúne relógios, perfumes e acessórios, sem roupa', () => {
    const comp = filterCatalog(SEED_PRODUCTS, { department: 'complementos' });
    expect(comp.every((p) => p.department === 'complementos')).toBe(true);
    expect(comp.some((p) => p.category === 'perfume')).toBe(true);
  });
  it('busca ignora acentos e maiúsculas', () => {
    expect(normalizeText('Relógio')).toBe('relogio');
    const found = filterCatalog(SEED_PRODUCTS, { query: 'RELOGIO' });
    expect(found.length).toBeGreaterThan(0);
  });
  it('filtra por faixa de preço e estoque', () => {
    const list = filterCatalog(SEED_PRODUCTS, { minCents: 20000, maxCents: 30000, inStockOnly: true });
    expect(list.every((p) => p.priceCents >= 20000 && p.priceCents <= 30000)).toBe(true);
  });
});

describe('Bento', () => {
  it('tem exatamente as cinco expressões do guia', () => {
    expect(BENTO_EXPRESSIONS).toEqual(['neutro', 'feliz', 'triste', 'irritado', 'entusiasmado']);
  });
  it('irritado nunca é resultado de evento comum', () => {
    const events = [{ type: 'item_added' }, { type: 'error' }, { type: 'tapped' }, { type: 'idle_return' }] as const;
    for (const e of events) expect(nextExpression('neutro', e)).not.toBe('irritado');
  });
  it('recusa pedido de senha, código ou cartão', () => {
    expect(classifyIntent('me manda a senha da minha conta')).toBe('dados_pessoais');
    expect(replyFor('qual o código do cartão', { isLoggedIn: true }).text).toContain('nunca peço senha');
  });
  it('não mostra pedido sem login', () => {
    const r = replyFor('onde está meu pedido?', { isLoggedIn: false });
    expect(r.actions[0].href).toBe('/entrar');
  });
});

describe('estúdio e campanhas', () => {
  it('refazer vale para peça gerada, rejeitada ou com falha, sem limite de vezes', () => {
    for (const status of ['pronto_para_revisao', 'rejeitado', 'falhou'] as const) expect(canRegenerate({ status }).ok).toBe(true);
    for (const status of ['aprovado', 'agendado', 'publicado'] as const) expect(canRegenerate({ status }).ok).toBe(false);
  });
  it('publicação fica bloqueada sem chave ligada e canal conectado', () => {
    const job = { status: 'agendado' as const, channels: ['instagram' as const] };
    expect(canPublish(job, { publishEnabled: false, connected: true }).ok).toBe(false);
    expect(canPublish(job, { publishEnabled: true, connected: false }).ok).toBe(false);
    expect(canPublish(job, { publishEnabled: true, connected: true }).ok).toBe(true);
  });
  it('verba precisa de autorização com valor igual ao pedido', () => {
    const c = { status: 'aguardando_aprovacao' as const, dailyBudgetCents: 5000, startAt: '2027-01-10', endAt: '2027-01-31' };
    expect(authorizeBudget(c, { by: '', dailyBudgetCents: 5000, limitCents: 6000 }).ok).toBe(false);
    expect(authorizeBudget(c, { by: 'Davi', dailyBudgetCents: 6000, limitCents: 6000 }).ok).toBe(false);
    expect(authorizeBudget(c, { by: 'Davi', dailyBudgetCents: 5000, limitCents: 6000 }).ok).toBe(true);
  });
  it('campanha não ativa sem integração ligada, mesmo aprovada', () => {
    const c = {
      status: 'aprovada' as const,
      dailyBudgetCents: 5000,
      startAt: '2027-01-10',
      endAt: '2027-01-31',
      budgetAuthorization: { by: 'Davi', dailyBudgetCents: 5000, limitCents: 6000, totalCents: 132000, at: 'x' },
    };
    expect(canActivateCampaign(c, { adsEnabled: false, connected: false }).ok).toBe(false);
    expect(canActivateCampaign(c, { adsEnabled: true, connected: true }).ok).toBe(true);
  });
  it('pedir aprovação exige orçamento diário', () => {
    expect(canRequestCampaignApproval({ status: 'rascunho', dailyBudgetCents: 0 }).ok).toBe(false);
  });
});

describe('autenticação', () => {
  it('guarda senha com hash e confere', () => {
    const h = hashPassword('bossa2026x');
    expect(h.startsWith('scrypt$')).toBe(true);
    expect(h.includes('bossa2026x')).toBe(false);
    expect(verifyPassword('bossa2026x', h)).toBe(true);
    expect(verifyPassword('errada1234', h)).toBe(false);
  });
  it('token assinado aceita o original e recusa alteração ou expiração', () => {
    const now = 1_800_000_000;
    const token = createSessionToken({ uid: 'u1', roles: ['gestao'], sid: 'sess-1' }, SECRET, now);
    expect(readSessionToken(token, SECRET, now)?.uid).toBe('u1');
    expect(readSessionToken(token, 'outro-segredo-'.padEnd(40, 'x'), now)).toBeNull();
    const [body, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ uid: 'u1', roles: ['gestao', 'cliente'], sid: 'sess-1', exp: now + 10 })).toString('base64url');
    expect(readSessionToken(`${forged}.${sig}`, SECRET, now)).toBeNull();
    expect(body).toBeTruthy();
    expect(readSessionToken(token, SECRET, now + 60 * 60 * 24 * 30)).toBeNull();
  });
  it('produção sem AUTH_SECRET falha de forma explícita', () => {
    expect(() => resolveAuthSecret({ NODE_ENV: 'production' } as NodeJS.ProcessEnv)).toThrow();
    expect(resolveAuthSecret({ NODE_ENV: 'test' } as NodeJS.ProcessEnv).length).toBeGreaterThanOrEqual(32);
  });
});
