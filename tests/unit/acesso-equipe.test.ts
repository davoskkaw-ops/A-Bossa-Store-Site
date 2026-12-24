// Equipe e acesso: a gestão vê as contas internas, encerra sessões e redefine a verificação de outra pessoa.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pedido = vi.hoisted(() => ({ cookies: new Map<string, string>() }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (pedido.cookies.has(n) ? { name: n, value: pedido.cookies.get(n) } : undefined),
    set: (n: string, v: string) => pedido.cookies.set(n, v),
    delete: (n: string) => pedido.cookies.delete(n),
  }),
  headers: async () => new Headers(),
}));
vi.mock('next/navigation', () => ({
  redirect: (para: string) => {
    throw new Error(`REDIRECT ${para}`);
  },
}));

import { encerrarSessoesDaContaAction, redefinirVerificacaoAction } from '@/app/actions/acesso';
import { getSessionUser, writeSessionCookie } from '@/lib/auth/session';
import { codigoTotp } from '@/lib/auth/totp';
import { getState, resetState } from '@/lib/data/store';
import type { Role, StoreState } from '@/lib/data/types';
import { abrirSegundoPasso, abrirVerificacao, confirmarAplicativo, encerrarSessoesDaConta, equipe, redefinirVerificacao } from '@/lib/services/acesso';
import { alertasDeAcesso } from '@/lib/services/limite-de-acesso';

const T0 = new Date('2026-12-24T12:00:00.000Z');
const depois = (segundos: number) => new Date(T0.getTime() + segundos * 1000);
const GESTOR = { id: 'u-gestao-demo', name: 'Ana Gestora' };
let s: StoreState;

beforeEach(() => {
  resetState();
  pedido.cookies.clear();
  s = getState();
  s.sessions = [];
  s.users.push({ id: 'u-rita', name: 'Rita Interna', email: 'rita@bossa.test', passwordHash: 'x', roles: ['estudio'], favorites: [], addresses: [], createdAt: T0.toISOString() });
});
const abrir = (id: string, userId: string, em: Date) => s.sessions.push({ id, userId, createdAt: em.toISOString() });
function ligar(em: Date) {
  const segredo = abrirVerificacao(s, 'u-rita', 'r1', em)!.cadastro!.segredo;
  expect(confirmarAplicativo(s, 'u-rita', 'r1', codigoTotp(segredo, em.getTime()), em).ok).toBe(true);
}

describe('lista da equipe', () => {
  it('só contas internas, sem segredo, com sessões que ainda valem e o último acesso', () => {
    abrir('r0', 'u-rita', depois(-9 * 3600));
    abrir('r1', 'u-rita', depois(-60));
    abrir('r2', 'u-rita', depois(-30));
    s.sessions[2].revokedAt = T0.toISOString();
    ligar(T0);
    abrir('r3', 'u-rita', depois(-20));
    const lista = equipe(s, T0);
    expect(lista.some((c) => c.papeis.length === 0 || c.id === 'u-cliente-demo')).toBe(false);
    // A de nove horas venceu, a encerrada não conta.
    expect(lista.find((c) => c.id === 'u-rita')).toEqual({
      id: 'u-rita', nome: 'Rita Interna', email: 'rita@bossa.test', papeis: ['estudio'], ativa: true, verificacao: true,
      soSenha: false, sessoesAbertas: 2, ultimoAcesso: depois(-20).toISOString(),
    });
    expect(lista.find((c) => c.id === 'u-expedicao-demo')).toMatchObject({ verificacao: false, sessoesAbertas: 0, ultimoAcesso: undefined });
    expect(JSON.stringify(lista)).not.toMatch(/secret|passwordHash|recovery/);
  });
});

describe('encerrar sessões', () => {
  it('derruba todas, também a entrada à espera do código, e avisa a gestão', () => {
    abrir('r1', 'u-rita', depois(-60));
    abrir('r2', 'u-rita', depois(-30));
    abrir('outra', 'u-cliente-demo', depois(-30));
    abrirSegundoPasso(s, 'u-rita', T0);
    expect(encerrarSessoesDaConta(s, GESTOR, 'u-rita', T0)).toEqual({ ok: true, mensagem: '2 sessões de Rita Interna encerradas.' });
    expect(s.sessions.map((x) => !!x.revokedAt)).toEqual([true, true, false]);
    expect(s.pendingEntries).toEqual([]);
    expect(alertasDeAcesso(s, T0)[0]).toMatchObject({ actor: 'Ana Gestora', area: 'acesso', text: 'Sessões de Rita Interna (rita@bossa.test) encerradas pela gestão.' });
  });

  it('recusa conta de cliente, conta inexistente e conta sem sessão aberta, sem registrar nada', () => {
    abrir('c1', 'u-cliente-demo', depois(-30));
    const antes = s.audit.length;
    for (const id of ['u-cliente-demo', 'nao-existe', 'u-rita']) expect(encerrarSessoesDaConta(s, GESTOR, id, T0).ok).toBe(false);
    expect(s.sessions[0].revokedAt).toBeUndefined();
    expect(s.audit).toHaveLength(antes);
  });
});

describe('redefinir a verificação', () => {
  it('apaga segredo e códigos, encerra as sessões e obriga novo cadastro', () => {
    abrir('r1', 'u-rita', depois(-60));
    ligar(T0);
    const r = redefinirVerificacao(s, GESTOR, 'u-rita', T0);
    expect(r).toEqual({ ok: true, mensagem: 'Verificação de Rita Interna redefinida. Na próxima entrada, a pessoa cadastra o aplicativo de novo.' });
    expect(s.users.find((u) => u.id === 'u-rita')!.twoFactor).toBeUndefined();
    expect(s.sessions.every((x) => x.revokedAt)).toBe(true);
    expect(alertasDeAcesso(s, T0)[0].text).toBe('Verificação em duas etapas de Rita Interna (rita@bossa.test) redefinida pela gestão.');
  });

  it('não vale para a própria conta nem para quem não tem a verificação ligada', () => {
    abrir('r1', 'u-rita', depois(-60));
    expect(redefinirVerificacao(s, GESTOR, 'u-rita', T0).ok).toBe(false);
    ligar(T0);
    expect(redefinirVerificacao(s, { id: 'u-rita', name: 'Rita Interna' }, 'u-rita', T0)).toMatchObject({ ok: false, erro: expect.stringContaining('Trocar o aplicativo') });
    expect(s.users.find((u) => u.id === 'u-rita')!.twoFactor).toBeDefined();
  });
});

describe('ações no servidor', () => {
  const como = (id: string, roles: Role[]) => writeSessionCookie(id, roles);
  it('só a gestão alcança; a conta alvo cai na requisição seguinte', async () => {
    for (const [id, roles] of [['u-cliente-demo', ['cliente']], ['u-expedicao-demo', ['expedicao']], ['u-estudio-demo', ['estudio']]] as [string, Role[]][]) {
      await como(id, roles);
      await expect(encerrarSessoesDaContaAction('u-gestao-demo')).rejects.toThrow('REDIRECT');
      await expect(redefinirVerificacaoAction('u-gestao-demo')).rejects.toThrow('REDIRECT');
    }
    pedido.cookies.clear();
    await expect(encerrarSessoesDaContaAction('u-estudio-demo')).rejects.toThrow('REDIRECT /entrar');
    await como('u-estudio-demo', ['estudio']);
    const alvo = new Map(pedido.cookies);
    expect(await getSessionUser()).not.toBeNull();
    await como('u-gestao-demo', ['gestao']);
    expect((await encerrarSessoesDaContaAction('u-estudio-demo')).ok).toBe(true);
    expect(await getSessionUser()).not.toBeNull();
    pedido.cookies.clear();
    alvo.forEach((v, k) => pedido.cookies.set(k, v));
    expect(await getSessionUser()).toBeNull();
  });
});
