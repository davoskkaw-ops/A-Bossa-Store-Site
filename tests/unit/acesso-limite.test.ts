// Limite por endereço IP: 20 entradas malsucedidas em 15 minutos e 10 pedidos de código em 1 hora, com alerta à gestão.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pedido = vi.hoisted(() => ({ ip: '203.0.113.7' }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined, has: () => false, set: () => {}, delete: () => {} }),
  headers: async () => new Headers({ 'cf-connecting-ip': pedido.ip }),
}));
vi.mock('next/navigation', () => ({
  redirect: (para: string) => {
    throw new Error(`REDIRECT ${para}`);
  },
  RedirectType: { replace: 'replace' },
}));

import { cadastroAction, loginAction, recuperarAction } from '@/app/actions/auth';
import { enderecoIp } from '@/lib/auth/limite';
import { getState, resetState } from '@/lib/data/store';
import type { StoreState } from '@/lib/data/types';
import { alertasDeAcesso, registrarTentativa, recusaPorLimite } from '@/lib/services/limite-de-acesso';

const T0 = new Date('2026-12-24T12:00:00.000Z');
const depois = (segundos: number) => new Date(T0.getTime() + segundos * 1000);
let s: StoreState;

beforeEach(() => {
  resetState();
  s = getState();
  pedido.ip = '203.0.113.7';
});

describe('endereço de quem pede', () => {
  it('vem de cf-connecting-ip, depois do primeiro x-forwarded-for, depois do balde único', () => {
    expect(enderecoIp(new Headers({ 'cf-connecting-ip': '198.51.100.1', 'x-forwarded-for': '10.0.0.1' }))).toBe('198.51.100.1');
    expect(enderecoIp(new Headers({ 'x-forwarded-for': ' 198.51.100.2 , 10.0.0.1' }))).toBe('198.51.100.2');
    expect(enderecoIp(new Headers())).toBe('local');
  });
});

describe('contagem', () => {
  it('a 21ª tentativa é recusada, com a hora do Recife em que volta a valer', () => {
    for (let i = 0; i < 20; i++) {
      expect(recusaPorLimite(s, 'ip-1', 'entrada', depois(i))).toBeNull();
      registrarTentativa(s, 'ip-1', 'entrada', depois(i));
    }
    // A primeira tentativa (09:00:00 no Recife) sai da janela às 09:15:00: o minuto cheio seguinte é 09:16.
    expect(recusaPorLimite(s, 'ip-1', 'entrada', depois(20))).toEqual({
      error: 'Muitas tentativas de entrada. Você pode tentar de novo a partir das 09:16.',
      segundos: 881,
    });
    expect(recusaPorLimite(s, 'ip-2', 'entrada', depois(20))).toBeNull();
    expect(recusaPorLimite(s, 'ip-1', 'codigo', depois(20))).toBeNull();
    expect(recusaPorLimite(s, 'ip-1', 'entrada', depois(15 * 60 + 1))).toBeNull();
  });

  it('pedidos de código: dez por hora', () => {
    for (let i = 0; i < 10; i++) registrarTentativa(s, 'ip-1', 'codigo', T0);
    expect(recusaPorLimite(s, 'ip-1', 'codigo', depois(1))?.error).toBe('Muitos pedidos de código. Você pode pedir um novo código a partir das 10:01.');
    expect(recusaPorLimite(s, 'ip-1', 'codigo', depois(3601))).toBeNull();
  });

  it('guarda só endereço, tipo e horário, e apaga o que venceu', () => {
    registrarTentativa(s, 'ip-1', 'entrada', T0);
    registrarTentativa(s, 'ip-1', 'codigo', T0);
    registrarTentativa(s, 'ip-2', 'entrada', depois(16 * 60));
    expect(s.accessAttempts).toEqual([
      { ip: 'ip-1', kind: 'codigo', at: T0.toISOString() },
      { ip: 'ip-2', kind: 'entrada', at: depois(16 * 60).toISOString() },
    ]);
  });

  it('o bloqueio vira um alerta só, que a gestão vê por sete dias', () => {
    for (let i = 0; i < 25; i++) registrarTentativa(s, '203.0.113.9', 'entrada', depois(i));
    const alertas = alertasDeAcesso(s, depois(60));
    expect(alertas).toHaveLength(1);
    expect(alertas[0].text).toBe('Entrada bloqueada para o endereço 203.0.113.9: 20 tentativas sem sucesso em 15 minutos.');
    expect(alertasDeAcesso(s, depois(8 * 86_400))).toEqual([]);
  });
});

describe('nas telas', () => {
  const entrar = (email: string, senha: string) => {
    const fd = new FormData();
    fd.set('email', email);
    fd.set('password', senha);
    return loginAction({}, fd);
  };

  it('senha errada e e-mail desconhecido somam; na 21ª nem a senha certa entra; outro endereço entra', { timeout: 20_000 }, async () => {
    for (let i = 0; i < 20; i++) {
      // Quatro na mesma conta: a quinta já faria a conta esperar (limite-conta.test.ts), e aqui o assunto é o endereço.
      expect((await entrar(i < 4 ? 'cliente@demo.bossa.local' : `x${i}@bossa.test`, 'errada')).error).toBe('E-mail ou senha incorretos.');
    }
    expect((await entrar('cliente@demo.bossa.local', 'bossa-dev-2026')).error).toMatch(/^Muitas tentativas de entrada\. Você pode tentar de novo a partir das \d{2}:\d{2}\.$/);
    pedido.ip = '203.0.113.8';
    await expect(entrar('cliente@demo.bossa.local', 'bossa-dev-2026')).rejects.toThrow('REDIRECT /conta');
    expect(JSON.stringify(s.accessAttempts)).not.toContain('errada');
  });

  it('entrada certa não conta', { timeout: 20_000 }, async () => {
    for (let i = 0; i < 22; i++) await expect(entrar('cliente@demo.bossa.local', 'bossa-dev-2026')).rejects.toThrow('REDIRECT');
    expect(s.accessAttempts ?? []).toEqual([]);
  });

  it('cadastro e recuperação somam os pedidos de código do mesmo endereço', { timeout: 20_000 }, async () => {
    const cadastro = (email: string) => {
      const fd = new FormData();
      for (const [k, v] of Object.entries({ name: 'Rita Souza', email, password: 'senha1234' })) fd.set(k, v);
      return cadastroAction({}, fd);
    };
    const recuperar = (email: string) => {
      const fd = new FormData();
      fd.set('email', email);
      return recuperarAction({}, fd);
    };
    for (let i = 0; i < 5; i++) expect((await cadastro(`c${i}@bossa.test`)).etapa).toBe('verificar');
    for (let i = 0; i < 5; i++) expect((await recuperar(`r${i}@bossa.test`)).etapa).toBe('redefinir');
    // Quem insiste antes do intervalo de reenvio não gasta a conta do endereço; aqui ela já acabou.
    const recusado = await recuperar('outro@bossa.test');
    expect(recusado).toMatchObject({ etapa: 'pedir', error: expect.stringMatching(/^Muitos pedidos de código\. .* a partir das \d{2}:\d{2}\.$/) });
    expect((await cadastro('mais@bossa.test')).error).toContain('Muitos pedidos de código');
    pedido.ip = '203.0.113.8';
    expect((await recuperar('outro@bossa.test')).etapa).toBe('redefinir');
  });

  it('a espera de reenvio do próprio e-mail não conta como pedido', async () => {
    const fd = new FormData();
    fd.set('email', 'rita@bossa.test');
    await recuperarAction({}, fd);
    for (let i = 0; i < 12; i++) expect((await recuperarAction({}, fd)).error).toContain('Aguarde');
    expect(s.accessAttempts).toHaveLength(1);
  });
});
