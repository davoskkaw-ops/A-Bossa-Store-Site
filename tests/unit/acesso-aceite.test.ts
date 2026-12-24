// Teste de aceite do guia (p. 22), nas ações e nos arquivos, com as contas de demonstração: cliente não acessa painéis; quem edita conteúdo
// não vê endereços nem fotos de expedição; quem embala o pedido não altera orçamento.
// As páginas ficam em acesso-guardas.test.ts (cada uma tem a sua guarda).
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

import * as Acesso from '@/app/actions/acesso';
import * as Admin from '@/app/actions/admin';
import * as Estudio from '@/app/actions/estudio';
import { GET as fotoDeExpedicao } from '@/app/admin/expedicao/[id]/foto/[foto]/route';
import { GET as anexoDoCliente } from '@/app/api/anexos/[id]/route';
import { getSessionUser, writeSessionCookie } from '@/lib/auth/session';
import { getState, resetState } from '@/lib/data/store';
import type { Role } from '@/lib/data/types';

type Quem = Role | 'sem sessão';
const TODOS: Quem[] = ['cliente', 'expedicao', 'estudio', 'gestao', 'sem sessão'];
type Acao = (...args: unknown[]) => Promise<unknown>;

/** O que a expedição faz no painel. Toda ação fora desta lista é só da gestão: uma nova precisa entrar aqui de propósito. */
const DA_EXPEDICAO = [
  'iniciarSeparacaoAction', 'reabrirSeparacaoAction', 'marcarEnviadoAction', 'marcarDisponivelAction', 'marcarEntregueAction',
  'definirVolumesAction', 'salvarConferenciaAction', 'registrarFotoAction', 'salvarRastreioAction', 'liberarExpedicaoAction',
  'registrarConsultaAction', 'exigirProtecaoAction', 'dispensarProtecaoAction',
];
const { encerrarSessoesDaContaAction, redefinirVerificacaoAction } = Acesso;
const ACOES: [string, Acao, Quem[]][] = [
  ...Object.entries({ ...Admin, encerrarSessoesDaContaAction, redefinirVerificacaoAction }).map(
    ([nome, fn]): [string, Acao, Quem[]] => [nome, fn as Acao, DA_EXPEDICAO.includes(nome) ? ['gestao', 'expedicao'] : ['gestao']],
  ),
  ...Object.entries(Estudio).map(([nome, fn]): [string, Acao, Quem[]] => [`estúdio: ${nome}`, fn as Acao, ['estudio']]),
];

async function entrarComo(quem: Quem) {
  pedido.cookies.clear();
  if (quem !== 'sem sessão') await writeSessionCookie(`u-${quem}-demo`, [quem]);
}

beforeEach(() => {
  resetState();
  pedido.cookies.clear();
});

describe('ações: só quem tem a função, e a recusa não muda nada', () => {
  it('todas as ações foram encontradas', () => {
    expect(Object.keys(Admin)).toEqual(expect.arrayContaining(DA_EXPEDICAO));
    expect(ACOES.length).toBeGreaterThan(50);
  });

  it.each(ACOES)('%s', async (_nome, acao, permitidos) => {
    for (const quem of TODOS.filter((q) => !permitidos.includes(q))) {
      await entrarComo(quem);
      // A primeira leitura já põe em dia o que venceu; a comparação começa depois dela.
      await getSessionUser();
      const antes = JSON.stringify(getState());
      await expect(acao({}, new FormData()), quem).rejects.toThrow(/^REDIRECT /);
      expect(JSON.stringify(getState()), quem).toBe(antes);
    }
  });

  it('a expedição alcança as dela', async () => {
    await entrarComo('expedicao');
    expect(await Admin.iniciarSeparacaoAction('nao-existe')).toMatchObject({ ok: false });
  });
});

describe('arquivos privados', () => {
  const PNG = 'iVBORw0KGgo=';
  it('foto de expedição: gestão e expedição abrem; estúdio, cliente e quem não entrou, não', async () => {
    const o = getState().orders[0];
    o.packing.photos.push({ id: 'foto-1', kind: 'lacre', dataUrl: `data:image/png;base64,${PNG}`, at: o.createdAt } as never);
    const abrir = async () => (await fotoDeExpedicao(new Request('http://x'), { params: Promise.resolve({ id: o.id, foto: 'foto-1' }) })).status;
    const vistos: Record<string, number> = {};
    for (const quem of TODOS) {
      await entrarComo(quem);
      vistos[quem] = await abrir();
    }
    expect(vistos).toEqual({ gestao: 200, expedicao: 200, estudio: 404, cliente: 404, 'sem sessão': 404 });
  });

  it('anexo de uma cliente: só ela e a gestão', async () => {
    getState().customerFiles = [{ id: 'arq-1', userId: 'outra-cliente', name: 'defeito.png', type: 'image/png', base64: PNG } as never];
    const vistos: Record<string, number> = {};
    for (const quem of TODOS) {
      await entrarComo(quem);
      vistos[quem] = (await anexoDoCliente(new Request('http://x'), { params: Promise.resolve({ id: 'arq-1' }) })).status;
    }
    expect(vistos).toEqual({ gestao: 200, expedicao: 404, estudio: 404, cliente: 404, 'sem sessão': 404 });
  });
});
