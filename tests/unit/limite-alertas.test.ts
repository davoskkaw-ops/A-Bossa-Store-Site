// Alertas de acesso: a gestão marca como visto, o número conta só os não vistos, e só endereço em formato válido aparece.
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

import { marcarAlertasVistosAction, marcarAlertaVistoAction } from '@/app/actions/acesso';
import { enderecoIp } from '@/lib/auth/limite';
import { writeSessionCookie } from '@/lib/auth/session';
import { getState, resetState } from '@/lib/data/store';
import type { Role, StoreState } from '@/lib/data/types';
import { alertarAcesso, alertasDeAcesso, registrarTentativa } from '@/lib/services/limite-de-acesso';

const MINUTO = 60_000;
let s: StoreState;
const ha = (minutos: number) => new Date(Date.now() - minutos * MINUTO);
const naTela = () => alertasDeAcesso(s, new Date());

beforeEach(() => {
  resetState();
  s = getState();
  pedido.cookies.clear();
  for (let i = 12; i >= 1; i--) alertarAcesso(s, 'sistema', `Alerta ${i}`, ha(i));
});
const entrarComo = async (papel: Role) => {
  pedido.cookies.clear();
  await writeSessionCookie(`u-${papel}-demo`, [papel]);
};

describe('marcar como visto', () => {
  it('tira um da contagem, registra quem e quando, e não vira outro alerta', async () => {
    await entrarComo('gestao');
    const alvo = naTela()[3];
    expect(await marcarAlertaVistoAction(alvo.id!)).toEqual({ ok: true, mensagem: 'Alerta marcado como visto.' });
    expect(naTela()).toHaveLength(11);
    expect(naTela().some((a) => a.id === alvo.id)).toBe(false);
    expect(s.audit.find((a) => a.id === alvo.id)?.seen).toEqual({ at: expect.stringMatching(/^\d{4}-/), by: 'Gestão demonstração' });
    expect(s.audit.at(-1)).toMatchObject({ actor: 'Gestão demonstração', area: 'conta', text: 'Alerta de acesso marcado como visto: Alerta 4' });
  });

  it('o mesmo alerta duas vezes, ou um que não existe, é recusado sem mudar nada', async () => {
    await entrarComo('gestao');
    const alvo = naTela()[0];
    await marcarAlertaVistoAction(alvo.id!);
    const antes = JSON.stringify(s.audit);
    expect(await marcarAlertaVistoAction(alvo.id!)).toEqual({ ok: false, erro: 'Este alerta já foi marcado como visto por Gestão demonstração.' });
    expect(await marcarAlertaVistoAction('nao-existe')).toMatchObject({ ok: false });
    expect(await marcarAlertaVistoAction(undefined as never)).toMatchObject({ ok: false });
    expect(JSON.stringify(s.audit)).toBe(antes);
  });

  it('todos: só os que estavam na tela; o que chegou depois continua por ver', async () => {
    await entrarComo('gestao');
    const ate = naTela()[0].at;
    alertarAcesso(s, 'sistema', 'Chegou agora', new Date());
    expect(await marcarAlertasVistosAction(ate)).toEqual({ ok: true, mensagem: '12 alertas marcados como vistos.' });
    expect(naTela().map((a) => a.text)).toEqual(['Chegou agora']);
    expect(s.audit.at(-1)).toMatchObject({ actor: 'Gestão demonstração', area: 'conta', text: '12 alertas de acesso marcados como vistos.' });
    expect(await marcarAlertasVistosAction(ate)).toMatchObject({ ok: false });
    expect(await marcarAlertasVistosAction('lixo')).toMatchObject({ ok: false });
    expect(naTela()).toHaveLength(1);
  });

  it.each(['expedicao', 'estudio', 'cliente'] as Role[])('%s não marca', async (papel) => {
    await entrarComo(papel);
    const { id, at } = naTela()[0];
    await expect(marcarAlertaVistoAction(id!)).rejects.toThrow(/^REDIRECT /);
    await expect(marcarAlertasVistosAction(at)).rejects.toThrow(/^REDIRECT /);
    expect(naTela()).toHaveLength(12);
  });
});

describe('endereço de quem tentou', () => {
  const de = (h: Record<string, string>) => enderecoIp(new Headers(h));

  it('IPv4 e IPv6 passam; texto livre, não', () => {
    for (const bom of ['203.0.113.7', '2001:db8::1', '::ffff:203.0.113.7']) expect(de({ 'x-forwarded-for': bom })).toBe(bom);
    for (const ruim of ['ligue 81 99999-0000', '<img src=x>', '999.1.1.1', '1.2.3', 'fe80::1%fale-comigo', 'abc:def', ':', '1.2.3.4]#']) {
      expect(de({ 'x-forwarded-for': ruim }), ruim).toBe('local');
    }
    expect(de({ 'cf-connecting-ip': '198.51.100.1', 'x-forwarded-for': 'texto' })).toBe('198.51.100.1');
  });

  it('sem endereço válido, o alerta diz que ele não foi informado', () => {
    for (const ip of ['local', 'ligue 81 99999-0000']) {
      for (let i = 0; i < 20; i++) registrarTentativa(s, ip, 'entrada', new Date());
      expect(naTela()[0].text).toBe('Entrada bloqueada para endereço não informado: 20 tentativas sem sucesso em 15 minutos.');
    }
    for (let i = 0; i < 10; i++) registrarTentativa(s, '2001:db8::1', 'codigo', new Date());
    expect(naTela()[0].text).toBe('Pedidos de código bloqueados para o endereço 2001:db8::1: 10 pedidos em 1 hora.');
  });
});
