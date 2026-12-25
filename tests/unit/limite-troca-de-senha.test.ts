// Trocar a senha em /conta/dados: a senha atual errada conta no mesmo limite da entrada, com a mesma espera.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pedido = vi.hoisted(() => ({ n: 0, cookies: new Map<string, string>() }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (pedido.cookies.has(n) ? { name: n, value: pedido.cookies.get(n) } : undefined),
    has: (n: string) => pedido.cookies.has(n),
    set: (n: string, v: string) => pedido.cookies.set(n, v),
    delete: (n: string) => pedido.cookies.delete(n),
  }),
  headers: async () => new Headers({ 'cf-connecting-ip': `198.51.100.${pedido.n++ & 255}` }),
}));
vi.mock('next/navigation', () => ({
  redirect: (para: string) => {
    throw new Error(`REDIRECT ${para}`);
  },
  RedirectType: { replace: 'replace' },
}));

import { loginAction } from '@/app/actions/auth';
import { changePasswordAction } from '@/app/actions/conta';
import { verifyPassword } from '@/lib/auth/password';
import { writeSessionCookie } from '@/lib/auth/session';
import { getState, resetState } from '@/lib/data/store';
import type { StoreState } from '@/lib/data/types';
import { alertasDeAcesso } from '@/lib/services/limite-de-acesso';

const SENHA = 'bossa-dev-2026';
const NOVA = 'Senha-nova-2026';
const ESPERA = 'Muitas tentativas seguidas. Espere 30 segundos para tentar de novo.';
let s: StoreState;

const formulario = (campos: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
};
const trocar = (atual: string, nova = NOVA, confirma = nova) => changePasswordAction({}, formulario({ atual, nova, confirma }));
const entrar = (password: string) => loginAction({}, formulario({ email: 'cliente@demo.bossa.local', password }));
const senhaValida = (senha: string) => verifyPassword(senha, s.users.find((u) => u.id === 'u-cliente-demo')!.passwordHash);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T12:00:00.000Z') });
  resetState();
  s = getState();
  pedido.n = 0;
  pedido.cookies.clear();
  await writeSessionCookie('u-cliente-demo', ['cliente']);
  return () => vi.useRealTimers();
});

describe('senha atual errada', { timeout: 30_000 }, () => {
  it('a 6ª espera, nem a certa é conferida, e a entrada da mesma conta espera junto', async () => {
    for (let i = 0; i < 5; i++) expect(await trocar(`chute-${i}`)).toEqual({ ok: false, errors: { atual: 'Senha atual incorreta.' } });
    expect(await trocar(SENHA)).toEqual({ ok: false, errors: { atual: ESPERA } });
    expect(senhaValida(SENHA)).toBe(true);
    expect((await entrar(SENHA)).error).toBe(ESPERA);
    expect(s.accessAttempts).toHaveLength(5);
    expect(alertasDeAcesso(s, new Date()).map((a) => a.text)).toEqual([
      'Cinco senhas erradas seguidas na conta de Cliente demonstração (cliente@demo.bossa.local). A próxima tentativa espera 30 segundos.',
    ]);
    vi.setSystemTime(Date.now() + 30_000);
    expect((await trocar(SENHA)).ok).toBe(true);
    expect(senhaValida(NOVA)).toBe(true);
    expect(s.accountFailures).toEqual([]);
  });

  it('falhas da entrada e da troca somam na mesma conta', async () => {
    for (let i = 0; i < 3; i++) await entrar('errada');
    for (let i = 0; i < 2; i++) await trocar('errada');
    expect((await trocar(SENHA)).errors?.atual).toBe(ESPERA);
  });

  it('uma nova senha inválida não livra o chute da contagem', async () => {
    for (let i = 0; i < 5; i++) expect(await trocar('errada', 'curta')).toMatchObject({ errors: { atual: 'Senha atual incorreta.', nova: expect.any(String) } });
    expect((await trocar(SENHA, 'curta')).errors?.atual).toBe(ESPERA);
  });

  it('campo vazio e erro só na nova senha não contam', async () => {
    for (let i = 0; i < 6; i++) expect((await trocar('')).errors?.atual).toBe('Senha atual incorreta.');
    for (let i = 0; i < 6; i++) expect((await trocar(SENHA, NOVA, 'outra')).errors).toEqual({ confirma: 'A confirmação não é igual à nova senha.' });
    expect(s.accountFailures ?? []).toEqual([]);
    expect((await trocar(SENHA)).ok).toBe(true);
  });
});
