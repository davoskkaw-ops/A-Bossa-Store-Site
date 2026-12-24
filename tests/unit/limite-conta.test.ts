// Limite por conta: a 5ª falha seguida em 15 minutos começa uma espera que cresce até 15 minutos, para a senha e para o
// código da segunda etapa, venha a tentativa de onde vier. Espera não é bloqueio, e a resposta não diz se a conta existe.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pedido = vi.hoisted(() => ({ ip: '', n: 0, cookies: new Map<string, string>() }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (pedido.cookies.has(n) ? { name: n, value: pedido.cookies.get(n) } : undefined),
    has: (n: string) => pedido.cookies.has(n),
    set: (n: string, v: string) => pedido.cookies.set(n, v),
    delete: (n: string | { name: string }) => pedido.cookies.delete(typeof n === 'string' ? n : n.name),
  }),
  // Cada tentativa vem de um endereço diferente, a não ser que o teste fixe um.
  headers: async () => new Headers({ 'cf-connecting-ip': pedido.ip || `198.51.${100 + (pedido.n >> 8)}.${pedido.n++ & 255}` }),
}));
vi.mock('next/navigation', () => ({
  redirect: (para: string) => {
    throw new Error(`REDIRECT ${para}`);
  },
  RedirectType: { replace: 'replace' },
}));

import { verificacaoAction } from '@/app/actions/acesso';
import { loginAction, recuperarAction, segundoPassoAction } from '@/app/actions/auth';
import { hashPassword } from '@/lib/auth/password';
import { getSessionUser, writeSessionCookie } from '@/lib/auth/session';
import { codigoTotp } from '@/lib/auth/totp';
import { getState, resetState } from '@/lib/data/store';
import type { Role, StoreState } from '@/lib/data/types';
import { contaLiberada, esperaDaConta, somarFalha, TETO_DE_CONTAS } from '@/lib/domain/limite-de-acesso';
import { alertasDeAcesso } from '@/lib/services/limite-de-acesso';

const T0 = new Date('2026-12-24T12:00:00.000Z');
const depois = (segundos: number) => new Date(T0.getTime() + segundos * 1000);
const SENHA = 'senha-interna-2026';
const HASH = hashPassword(SENHA);
const SEGREDO = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const ESPERA = /^Muitas tentativas seguidas\. Espere .+ para tentar de novo\.$/;
let s: StoreState;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
  resetState();
  s = getState();
  pedido.ip = '';
  pedido.n = 0;
  pedido.cookies.clear();
  return () => vi.useRealTimers();
});

const formulario = (campos: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
};
const entrar = (email: string, password: string) => loginAction({}, formulario({ email, password }));
const passar = (segundos: number) => vi.setSystemTime(Date.now() + segundos * 1000);
function criar(roles: Role[], comVerificacao = false) {
  s.users.push({
    id: 'u-rita', name: 'Rita Interna', email: 'rita@bossa.test', passwordHash: HASH, roles, favorites: [], addresses: [], createdAt: T0.toISOString(),
    ...(comVerificacao ? { twoFactor: { secret: SEGREDO, enabledAt: T0.toISOString(), lastStep: 0, recoveryHashes: [] } } : {}),
  });
}

describe('contagem', () => {
  const falhar = (lista: ReturnType<typeof somarFalha>['lista'], quando: Date, conta = 'a') => somarFalha(lista, conta, 'senha', quando);

  it('da 5ª falha em diante a espera cresce: 30 s, 1, 2, 4, 8 e 15 minutos, que é o teto', () => {
    let lista: ReturnType<typeof somarFalha>['lista'] = [];
    let agora = 0;
    const esperas: number[] = [];
    const patamares: boolean[] = [];
    for (let i = 1; i <= 12; i++) {
      const r = falhar(lista, depois(agora));
      lista = r.lista;
      patamares.push(r.novoPatamar);
      const espera = esperaDaConta(lista, 'a', 'senha', depois(agora));
      esperas.push(espera);
      if (espera > 0) {
        expect(esperaDaConta(lista, 'a', 'senha', depois(agora + espera - 1))).toBe(1);
        expect(esperaDaConta(lista, 'a', 'senha', depois(agora + espera))).toBe(0);
      }
      agora += espera + 1;
    }
    expect(esperas).toEqual([0, 0, 0, 0, 30, 60, 120, 240, 480, 900, 900, 900]);
    expect(patamares).toEqual([false, false, false, false, true, true, true, true, true, true, false, false]);
  });

  it('cinco falhas espalhadas em mais de 15 minutos não começam a espera', () => {
    let lista: ReturnType<typeof somarFalha>['lista'] = [];
    for (const minuto of [0, 4, 8, 12, 16, 20]) lista = falhar(lista, depois(minuto * 60)).lista;
    expect(esperaDaConta(lista, 'a', 'senha', depois(20 * 60))).toBe(0);
  });

  it('15 minutos quieta depois da espera, a conta volta ao começo', () => {
    let lista: ReturnType<typeof somarFalha>['lista'] = [];
    for (let i = 0; i < 5; i++) lista = falhar(lista, T0).lista;
    const cedo = falhar(lista, depois(30 + 14 * 60)).lista;
    expect(esperaDaConta(cedo, 'a', 'senha', depois(30 + 14 * 60))).toBe(60);
    const tarde = falhar(lista, depois(30 + 15 * 60 + 1)).lista;
    expect(esperaDaConta(tarde, 'a', 'senha', depois(30 + 15 * 60 + 1))).toBe(0);
  });

  it('conta e tipo não se misturam, e o acerto zera só o seu', () => {
    let lista: ReturnType<typeof somarFalha>['lista'] = [];
    for (let i = 0; i < 5; i++) lista = falhar(lista, T0).lista;
    for (let i = 0; i < 5; i++) lista = somarFalha(lista, 'a', 'codigo', T0).lista;
    expect(esperaDaConta(lista, 'b', 'senha', T0)).toBe(0);
    lista = contaLiberada(lista, 'a', 'senha');
    expect(esperaDaConta(lista, 'a', 'senha', T0)).toBe(0);
    expect(esperaDaConta(lista, 'a', 'codigo', T0)).toBe(30);
  });

  it('a lista tem validade e teto; no teto, sai quem tem menos falhas, nunca a conta em espera', () => {
    let lista: ReturnType<typeof somarFalha>['lista'] = [];
    for (let i = 0; i < 5; i++) lista = falhar(lista, T0, 'alvo').lista;
    for (let i = 0; i < TETO_DE_CONTAS + 50; i++) lista = falhar(lista, T0, `inventada-${i}`).lista;
    expect(lista).toHaveLength(TETO_DE_CONTAS);
    expect(esperaDaConta(lista, 'alvo', 'senha', T0)).toBe(30);
    expect(falhar(lista, depois(31 * 60), 'nova').lista).toHaveLength(1);
  });
});

describe('senha, na entrada', () => {
  it('trocando de endereço a cada vez, a 6ª tentativa espera e nem a senha certa é conferida', { timeout: 30_000 }, async () => {
    for (let i = 0; i < 5; i++) expect((await entrar('cliente@demo.bossa.local', `errada-${i}`)).error).toBe('E-mail ou senha incorretos.');
    expect((await entrar('cliente@demo.bossa.local', 'bossa-dev-2026')).error).toBe('Muitas tentativas seguidas. Espere 30 segundos para tentar de novo.');
    passar(29);
    expect((await entrar('CLIENTE@demo.bossa.local ', 'bossa-dev-2026')).error).toBe('Muitas tentativas seguidas. Espere 1 segundo para tentar de novo.');
    passar(1);
    await expect(entrar('cliente@demo.bossa.local', 'bossa-dev-2026')).rejects.toThrow('REDIRECT /conta');
    // O acerto zera: outras quatro falhas não esperam.
    for (let i = 0; i < 4; i++) await entrar('cliente@demo.bossa.local', 'errada');
    await expect(entrar('cliente@demo.bossa.local', 'bossa-dev-2026')).rejects.toThrow('REDIRECT /conta');
  });

  it('a recusa na espera não soma: insistir não aumenta o tempo', { timeout: 30_000 }, async () => {
    for (let i = 0; i < 5; i++) await entrar('cliente@demo.bossa.local', 'errada');
    for (let i = 0; i < 20; i++) expect((await entrar('cliente@demo.bossa.local', 'errada')).error).toMatch(ESPERA);
    passar(30);
    expect((await entrar('cliente@demo.bossa.local', 'errada')).error).toBe('E-mail ou senha incorretos.');
    expect((await entrar('cliente@demo.bossa.local', 'errada')).error).toBe('Muitas tentativas seguidas. Espere 1 minuto para tentar de novo.');
    passar(45);
    expect((await entrar('cliente@demo.bossa.local', 'errada')).error).toBe('Muitas tentativas seguidas. Espere 15 segundos para tentar de novo.');
  });

  it('conta que existe e e-mail sem conta respondem igual, passo a passo', { timeout: 30_000 }, async () => {
    const respostas = async (email: string) => {
      const vistas: (string | undefined)[] = [];
      for (let i = 0; i < 8; i++) {
        vistas.push((await entrar(email, 'errada')).error);
        if (i > 5) passar(60);
      }
      return vistas;
    };
    const comConta = await respostas('cliente@demo.bossa.local');
    vi.setSystemTime(T0);
    expect(await respostas('ninguem@bossa.test')).toEqual(comConta);
    expect(comConta[5]).toMatch(ESPERA);
  });

  it('o alerta vem na 5ª falha e a cada patamar, só para conta que existe, e nada guarda senha ou e-mail digitado', { timeout: 30_000 }, async () => {
    for (let i = 0; i < 7; i++) await entrar('cliente@demo.bossa.local', 'segredo-digitado');
    for (let i = 0; i < 7; i++) await entrar('alguem.de.fora@bossa.test', 'segredo-digitado');
    expect(alertasDeAcesso(s, new Date()).map((a) => a.text)).toEqual([
      'Cinco senhas erradas seguidas na conta de Cliente demonstração (cliente@demo.bossa.local). A próxima tentativa espera 30 segundos.',
    ]);
    passar(30);
    await entrar('cliente@demo.bossa.local', 'segredo-digitado');
    expect(alertasDeAcesso(s, new Date())[0].text).toBe(
      'Novas senhas erradas na conta de Cliente demonstração (cliente@demo.bossa.local). A próxima tentativa espera 1 minuto.',
    );
    expect(alertasDeAcesso(s, new Date())).toHaveLength(2);
    const guardado = JSON.stringify({ falhas: s.accountFailures, ips: s.accessAttempts, historico: s.audit });
    expect(guardado).not.toContain('segredo-digitado');
    expect(guardado).not.toContain('alguem.de.fora');
    expect(JSON.stringify(s.accountFailures)).not.toContain('cliente@');
  });

  it('esqueci a senha funciona durante a espera e acaba com ela', { timeout: 30_000 }, async () => {
    for (let i = 0; i < 5; i++) await entrar('cliente@demo.bossa.local', 'errada');
    const pedir = await recuperarAction({}, formulario({ email: 'cliente@demo.bossa.local' }));
    const { verificacaoId = '', codigoSimulado = '' } = pedir;
    await expect(
      recuperarAction(pedir, formulario({ acao: 'redefinir', verificacaoId, codigo: codigoSimulado, password: 'Senha-nova-2026' })),
    ).rejects.toThrow('REDIRECT /conta');
    await expect(entrar('cliente@demo.bossa.local', 'Senha-nova-2026')).rejects.toThrow('REDIRECT /conta');
  });
});

describe('código da segunda etapa', () => {
  const certo = () => codigoTotp(SEGREDO, Date.now());
  const digitar = (campos: Record<string, string>) => segundoPassoAction({}, formulario(campos));

  it('soma entre entradas diferentes: refazer a senha não abre mais cinco tentativas', { timeout: 30_000 }, async () => {
    criar(['gestao'], true);
    for (let i = 0; i < 5; i++) {
      await expect(entrar('rita@bossa.test', SENHA)).rejects.toThrow('REDIRECT /entrar/verificacao');
      expect((await digitar({ codigo: '000000' })).error).toBe('Código incorreto. Restam 4 tentativas.');
    }
    await expect(entrar('rita@bossa.test', SENHA)).rejects.toThrow('REDIRECT /entrar/verificacao');
    expect((await digitar({ codigo: certo() })).error).toBe('Muitas tentativas seguidas. Espere 30 segundos para tentar de novo.');
    expect((await digitar({ recuperacao: 'ABCDE-FGH23' })).error).toMatch(ESPERA);
    expect(await getSessionUser()).toBeNull();
    passar(30);
    await expect(digitar({ codigo: certo() })).rejects.toThrow('REDIRECT');
    expect(await getSessionUser()).not.toBeNull();
    expect(s.accountFailures).toEqual([]);
    expect(alertasDeAcesso(s, new Date()).map((a) => a.text)).toEqual([
      'Cinco códigos errados seguidos na conta de Rita Interna (rita@bossa.test). A próxima tentativa espera 30 segundos.',
    ]);
  });

  it('cinco erros na mesma entrada encerram a entrada e geram um alerta só', { timeout: 30_000 }, async () => {
    criar(['gestao'], true);
    await expect(entrar('rita@bossa.test', SENHA)).rejects.toThrow('REDIRECT /entrar/verificacao');
    for (let i = 0; i < 4; i++) await digitar({ codigo: '000000' });
    await expect(digitar({ codigo: '000000' })).rejects.toThrow('aviso=tentativas');
    expect(alertasDeAcesso(s, new Date())).toHaveLength(1);
  });

  it('senhas erradas de fora não travam o código de quem sabe a senha', { timeout: 30_000 }, async () => {
    criar(['gestao'], true);
    await expect(entrar('rita@bossa.test', SENHA)).rejects.toThrow('REDIRECT /entrar/verificacao');
    for (let i = 0; i < 6; i++) await entrar('rita@bossa.test', 'errada');
    await expect(digitar({ codigo: certo() })).rejects.toThrow('REDIRECT');
  });

  it('entrada vencida diz que o tempo acabou, mesmo com a conta em espera', { timeout: 30_000 }, async () => {
    criar(['gestao'], true);
    await expect(entrar('rita@bossa.test', SENHA)).rejects.toThrow('REDIRECT /entrar/verificacao');
    for (const minutos of [0, 0, 0, 0]) {
      passar(minutos);
      await digitar({ codigo: '000000' });
    }
    passar(5 * 60 + 1);
    await expect(digitar({ codigo: certo() })).rejects.toThrow('aviso=tempo');
  });
});

describe('tela de verificação, com a sessão já aberta', () => {
  it('senha e código errados ali somam na conta', { timeout: 30_000 }, async () => {
    criar(['gestao'], true);
    await writeSessionCookie('u-rita', ['gestao'], true);
    const trocar = (password: string, codigo: string) => verificacaoAction({}, formulario({ acao: 'trocar', password, codigo }));
    for (let i = 0; i < 5; i++) expect(await trocar('errada', '000000')).toEqual({ error: 'Senha incorreta.', campo: 'senha' });
    expect((await trocar(SENHA, codigoTotp(SEGREDO, Date.now()))).error).toMatch(ESPERA);
    expect((await entrar('rita@bossa.test', SENHA)).error).toMatch(ESPERA);
    passar(30);
    for (let i = 0; i < 5; i++) expect(await trocar(SENHA, '000000')).toMatchObject({ campo: 'codigo', error: 'Código incorreto.' });
    expect((await trocar(SENHA, codigoTotp(SEGREDO, Date.now()))).error).toMatch(ESPERA);
    passar(30);
    expect(await trocar(SENHA, codigoTotp(SEGREDO, Date.now()))).toEqual({});
    expect(s.accountFailures).toEqual([]);
  });
});
