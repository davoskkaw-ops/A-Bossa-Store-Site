import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getState, resetState, contasDemoHabilitadas } from '@/lib/data/store';
import { verifyPassword } from '@/lib/auth/password';

const SENHA_DEV = 'bossa-dev-2026';
const EMAIL_DEMO = 'cliente@demo.bossa.local';

describe('contas de demonstração', () => {
  const original = process.env.BOSSA_CONTAS_DEMO;

  beforeEach(() => {
    resetState();
  });

  afterEach(() => {
    if (original === undefined) delete process.env.BOSSA_CONTAS_DEMO;
    else process.env.BOSSA_CONTAS_DEMO = original;
    resetState();
  });

  it('ficam ligadas por padrão e desligam com BOSSA_CONTAS_DEMO=0 ou false', () => {
    expect(contasDemoHabilitadas({})).toBe(true);
    expect(contasDemoHabilitadas({ BOSSA_CONTAS_DEMO: '1' })).toBe(true);
    expect(contasDemoHabilitadas({ BOSSA_CONTAS_DEMO: '0' })).toBe(false);
    expect(contasDemoHabilitadas({ BOSSA_CONTAS_DEMO: 'false' })).toBe(false);
  });

  it('com o padrão, a conta de demonstração entra com a senha de desenvolvimento', () => {
    delete process.env.BOSSA_CONTAS_DEMO;
    const conta = getState().users.find((u) => u.email === EMAIL_DEMO);
    expect(conta).toBeDefined();
    expect(verifyPassword(SENHA_DEV, conta!.passwordHash)).toBe(true);
  });

  it('com BOSSA_CONTAS_DEMO=0, não existe conta demo nem usuário seed que aceite a senha de desenvolvimento', () => {
    process.env.BOSSA_CONTAS_DEMO = '0';
    const usuarios = getState().users;
    expect(usuarios.length).toBeGreaterThan(0);
    expect(usuarios.some((u) => u.email === EMAIL_DEMO)).toBe(false);
    expect(usuarios.some((u) => u.email.endsWith('@demo.bossa.local') && u.roles.includes('gestao'))).toBe(false);
    for (const u of usuarios) {
      expect(verifyPassword(SENHA_DEV, u.passwordHash)).toBe(false);
    }
  });
});
