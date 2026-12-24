// Guardas das áreas internas com a sessão de verdade (cookie assinado + registro no servidor), não com papéis simulados:
// conta interna sem a verificação em duas etapas não alcança página nem ação, a não ser as contas de demonstração.
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pedido = vi.hoisted(() => ({ cookies: new Map<string, string>(), endereco: null as string | null }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (pedido.cookies.has(n) ? { name: n, value: pedido.cookies.get(n) } : undefined),
    has: (n: string) => pedido.cookies.has(n),
    set: (n: string, v: string) => pedido.cookies.set(n, v),
    delete: (n: string | { name: string }) => pedido.cookies.delete(typeof n === 'string' ? n : n.name),
  }),
  headers: async () => new Headers(pedido.endereco ? { 'x-bossa-endereco': pedido.endereco } : {}),
}));
vi.mock('next/navigation', () => ({
  redirect: (para: string) => {
    throw new Error(`REDIRECT ${para}`);
  },
  RedirectType: { push: 'push', replace: 'replace' },
}));

import { ajustarEstoqueAction } from '@/app/actions/admin';
import { criarConteudo } from '@/app/actions/estudio';
import { loginAction } from '@/app/actions/auth';
import { exigirGestao } from '@/components/admin/access';
import { hashPassword } from '@/lib/auth/password';
import { getSessionUser, requireRole, writeSessionCookie } from '@/lib/auth/session';
import { codigoTotp } from '@/lib/auth/totp';
import { getState, resetState } from '@/lib/data/store';
import type { Role } from '@/lib/data/types';
import { abrirVerificacao, confirmarAplicativo } from '@/lib/services/acesso';

const SENHA = 'senha-interna-2026';
const HASH = hashPassword(SENHA);
const criar = (roles: Role[], email = 'rita@bossa.test') =>
  getState().users.push({ id: 'u-rita', name: 'Rita Interna', email, passwordHash: HASH, roles, favorites: [], addresses: [], createdAt: new Date().toISOString() });
const entrar = (email: string, senha: string, next = '') => {
  const fd = new FormData();
  fd.set('email', email);
  fd.set('password', senha);
  if (next) fd.set('next', next);
  return loginAction({}, fd);
};
const ajuste = () => ajustarEstoqueAction({ productId: 'p-camisa-linho', sku: 'CAM-LIN-MAR-M', tipo: 'entrada', delta: 5, motivo: 'Teste' });
const estoque = () => getState().products.find((p) => p.id === 'p-camisa-linho')!.variants.find((v) => v.sku === 'CAM-LIN-MAR-M')!.stock;
/** Liga a verificação na sessão aberta e devolve o segredo. */
async function ligar(): Promise<string> {
  const u = (await getSessionUser())!;
  const agora = new Date();
  const segredo = abrirVerificacao(getState(), u.id, u.sessionId, agora)!.cadastro!.segredo;
  expect(confirmarAplicativo(getState(), u.id, u.sessionId, codigoTotp(segredo, agora.getTime()), agora).ok).toBe(true);
  return segredo;
}

const demo = process.env.BOSSA_CONTAS_DEMO;
beforeEach(() => {
  resetState();
  pedido.cookies.clear();
  pedido.endereco = null;
});
afterEach(() => {
  if (demo === undefined) delete process.env.BOSSA_CONTAS_DEMO;
  else process.env.BOSSA_CONTAS_DEMO = demo;
});

describe('conta interna sem a verificação ligada', () => {
  it('depois da senha vai para a tela de ligar, levando o endereço pedido', async () => {
    criar(['gestao']);
    await expect(entrar('rita@bossa.test', SENHA, '/admin/pedidos')).rejects.toThrow('REDIRECT /verificacao?next=%2Fadmin%2Fpedidos');
  });

  it.each([['gestao'], ['expedicao'], ['estudio']] as [Role][])('%s não alcança página nem ação interna', async (papel) => {
    criar([papel]);
    await writeSessionCookie('u-rita', [papel]);
    expect((await getSessionUser())?.roles).toEqual([]);
    pedido.endereco = '/admin/estoque?q=linho';
    await expect(requireRole([papel], '/admin')).rejects.toThrow('REDIRECT /verificacao?next=%2Fadmin%2Festoque%3Fq%3Dlinho');
    await expect(exigirGestao()).rejects.toThrow('REDIRECT /verificacao?next=');
    const antes = estoque();
    await expect(ajuste()).rejects.toThrow('REDIRECT /verificacao');
    expect(estoque()).toBe(antes);
    const trabalhos = getState().contentJobs.length;
    await expect(criarConteudo({}, new FormData())).rejects.toThrow('REDIRECT /verificacao');
    expect(getState().contentJobs).toHaveLength(trabalhos);
  });

  it('continua cliente da loja, se também for', async () => {
    criar(['cliente', 'gestao']);
    await writeSessionCookie('u-rita', ['cliente', 'gestao']);
    expect((await getSessionUser())?.roles).toEqual(['cliente']);
  });

  it('ligar a verificação libera a mesma sessão', async () => {
    criar(['gestao']);
    await writeSessionCookie('u-rita', ['gestao']);
    await ligar();
    expect((await exigirGestao()).name).toBe('Rita Interna');
    expect((await ajuste()).ok).toBe(true);
  });
});

describe('conta interna com a verificação ligada', () => {
  it('a senha certa não abre sessão: leva ao segundo passo', async () => {
    criar(['gestao']);
    await writeSessionCookie('u-rita', ['gestao']);
    await ligar();
    pedido.cookies.clear();
    const antes = getState().sessions.length;
    await expect(entrar('rita@bossa.test', SENHA, '/admin/pedidos')).rejects.toThrow('REDIRECT /entrar/verificacao?next=%2Fadmin%2Fpedidos');
    expect(getState().sessions).toHaveLength(antes);
    expect(await getSessionUser()).toBeNull();
  });

  it('sessão que não passou pelo código é recusada e manda entrar de novo', async () => {
    criar(['gestao']);
    await writeSessionCookie('u-rita', ['gestao']);
    await ligar();
    await writeSessionCookie('u-rita', ['gestao']);
    await expect(exigirGestao()).rejects.toThrow('REDIRECT /entrar?next=');
    await expect(ajuste()).rejects.toThrow('REDIRECT /entrar?next=');
  });

  it('se a verificação for apagada, a sessão antes verificada deixa de valer nas áreas internas', async () => {
    criar(['gestao']);
    await writeSessionCookie('u-rita', ['gestao']);
    await ligar();
    delete getState().users.find((u) => u.id === 'u-rita')!.twoFactor;
    await expect(ajuste()).rejects.toThrow('REDIRECT /verificacao');
  });
});

describe('contas de demonstração', () => {
  it('entram só com a senha, sem obrigação', async () => {
    await expect(entrar('gestao@demo.bossa.local', 'bossa-dev-2026', '/admin')).rejects.toThrow('REDIRECT /admin');
    expect((await exigirGestao()).email).toBe('gestao@demo.bossa.local');
    expect((await ajuste()).ok).toBe(true);
  });

  it('a exceção não vale para outra conta com o mesmo domínio', async () => {
    criar(['gestao'], 'rita@demo.bossa.local');
    await writeSessionCookie('u-rita', ['gestao']);
    await expect(exigirGestao()).rejects.toThrow('REDIRECT /verificacao');
  });

  it('a exceção acaba quando as contas de demonstração estão desligadas', async () => {
    await writeSessionCookie('u-gestao-demo', ['gestao']);
    expect((await getSessionUser())?.roles).toEqual(['gestao']);
    process.env.BOSSA_CONTAS_DEMO = '0';
    await expect(exigirGestao()).rejects.toThrow('REDIRECT /verificacao');
  });

  it('com a verificação ligada por vontade própria, também passam pelo segundo passo', async () => {
    await writeSessionCookie('u-gestao-demo', ['gestao']);
    await ligar();
    await expect(entrar('gestao@demo.bossa.local', 'bossa-dev-2026', '/admin')).rejects.toThrow('REDIRECT /entrar/verificacao');
  });
});

describe('cliente', () => {
  it('entra como sempre e não vê nada da verificação', async () => {
    await expect(entrar('cliente@demo.bossa.local', 'bossa-dev-2026', '/conta/pedidos')).rejects.toThrow('REDIRECT /conta/pedidos');
    await expect(requireRole(['gestao'], '/admin')).rejects.toThrow('REDIRECT /');
    await expect(exigirGestao()).rejects.toThrow('REDIRECT /admin/pedidos');
  });
});

describe('páginas do painel e do estúdio', () => {
  // A guarda do layout não basta: numa navegação interna o servidor monta só a página, sem passar pelo layout.
  const paginas = ['app/admin', 'app/(loja)/admin', 'app/estudio'].flatMap((raiz) =>
    (readdirSync(raiz, { recursive: true }) as string[]).filter((f) => /(^|\/)page\.tsx$/.test(f)).map((f) => `${raiz}/${f}`),
  );

  it('foram encontradas', () => expect(paginas.length).toBeGreaterThan(15));

  it.each(paginas)('%s confere o acesso por conta própria', (arquivo) => {
    expect(readFileSync(arquivo, 'utf8')).toMatch(/await (exigirGestao|requireRole)\(/);
  });
});
