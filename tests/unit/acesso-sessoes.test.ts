// Sessões revogáveis de ponta a ponta: encerrar vale na requisição seguinte, em página e em ação; sair e trocar a senha revogam no servidor.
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
  RedirectType: { replace: 'replace' },
}));

import { ajustarEstoqueAction } from '@/app/actions/admin';
import { logoutAction, revokeAllSessionsAction, revokeSessionAction } from '@/app/actions/auth';
import { changePasswordAction } from '@/app/actions/conta';
import { exigirGestao } from '@/components/admin/access';
import { getSessionUser, writeSessionCookie } from '@/lib/auth/session';
import { getState, resetState } from '@/lib/data/store';
import { sessoesVigentes } from '@/lib/domain/sessions';
import { abrirSegundoPasso } from '@/lib/services/acesso';

const GESTAO = 'u-gestao-demo';
/** Entra como a gestão em outro navegador: devolve o cookie e deixa o pedido sem sessão. */
async function navegador(): Promise<string> {
  await writeSessionCookie(GESTAO, ['gestao']);
  const cookie = pedido.cookies.get('bossa_session')!;
  pedido.cookies.clear();
  return cookie;
}
const usar = (cookie: string) => pedido.cookies.set('bossa_session', cookie);
const ajuste = () => ajustarEstoqueAction({ productId: 'p-camisa-linho', sku: 'CAM-LIN-MAR-M', tipo: 'entrada', delta: 5, motivo: 'Teste' });
const estoque = () => getState().products.find((p) => p.id === 'p-camisa-linho')!.variants.find((v) => v.sku === 'CAM-LIN-MAR-M')!.stock;
/** O mesmo cookie, ainda no prazo, não abre página nem ação. */
async function caiu(cookie: string) {
  usar(cookie);
  const antes = estoque();
  expect(await getSessionUser()).toBeNull();
  await expect(exigirGestao()).rejects.toThrow('REDIRECT /entrar');
  await expect(ajuste()).rejects.toThrow('REDIRECT /entrar');
  expect(estoque()).toBe(antes);
}

let a: string;
let b: string;
beforeEach(async () => {
  resetState();
  pedido.cookies.clear();
  getState().sessions = [];
  a = await navegador();
  b = await navegador();
});

describe('encerrar vale na requisição seguinte', () => {
  it('uma sessão, de outro navegador', async () => {
    usar(b);
    expect((await ajuste()).ok).toBe(true);
    usar(a);
    const outra = getState().sessions[1].id;
    expect(await revokeSessionAction(outra)).toEqual({ ok: true });
    expect((await ajuste()).ok).toBe(true);
    await caiu(b);
  });

  it('todas de uma vez', async () => {
    usar(a);
    await expect(revokeAllSessionsAction()).rejects.toThrow('REDIRECT');
    await caiu(a);
    await caiu(b);
  });

  it('sair revoga no servidor, não só apaga o cookie', async () => {
    usar(a);
    await expect(logoutAction()).rejects.toThrow('REDIRECT');
    expect(pedido.cookies.has('bossa_session')).toBe(false);
    await caiu(a);
    usar(b);
    expect(await getSessionUser()).not.toBeNull();
  });
});

describe('trocar a senha', () => {
  const trocar = (atual: string) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ atual, nova: 'outra-senha-2026', confirma: 'outra-senha-2026' })) fd.set(k, v);
    return changePasswordAction({}, fd);
  };
  it('encerra as outras sessões e a entrada à espera do código, e mantém esta', async () => {
    abrirSegundoPasso(getState(), GESTAO, new Date());
    usar(a);
    expect(await trocar('bossa-dev-2026')).toEqual({ ok: true, message: 'Senha alterada. As outras sessões da conta foram encerradas.' });
    expect(await getSessionUser()).not.toBeNull();
    expect(getState().pendingEntries).toEqual([]);
    await caiu(b);
  });

  it('senha atual errada não encerra nada', async () => {
    usar(a);
    expect((await trocar('errada')).ok).toBe(false);
    usar(b);
    expect(await getSessionUser()).not.toBeNull();
  });
});

it('a lista deixa de fora a sessão que já venceu', () => {
  const agora = new Date('2026-12-24T12:00:00.000Z');
  const abrir = (id: string, horas: number) => ({ id, userId: 'u', createdAt: new Date(agora.getTime() - horas * 3_600_000).toISOString() });
  const sessoes = [abrir('nova', 1), abrir('velha', 9)];
  expect(sessoesVigentes(sessoes, { id: 'u', roles: ['gestao'] }, agora).map((x) => x.id)).toEqual(['nova']);
  expect(sessoesVigentes(sessoes, { id: 'u', roles: ['cliente'] }, agora)).toHaveLength(2);
});
