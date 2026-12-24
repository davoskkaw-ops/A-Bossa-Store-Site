// Entrada em dois passos: bilhete assinado de curta duração, tentativas e uso único.
import { beforeEach, describe, expect, it } from 'vitest';
import { criarBilhete, lerBilhete } from '@/lib/auth/bilhete';
import { safeNext } from '@/lib/auth/safe-next';
import { createSessionToken, readSessionToken } from '@/lib/auth/session-token';
import { codigoTotp } from '@/lib/auth/totp';
import { hashPassword } from '@/lib/auth/password';
import { getState, resetState } from '@/lib/data/store';
import type { StoreState, UserAccount } from '@/lib/data/types';
import { openSession } from '@/lib/domain/sessions';
import { abrirSegundoPasso, abrirVerificacao, concluirSegundoPasso, confirmarAplicativo, segundoPassoAberto } from '@/lib/services/acesso';

const SEGREDO_APP = 'segredo-de-teste-com-mais-de-trinta-e-dois-caracteres';
const T0 = new Date('2026-12-24T12:00:00.000Z');
const depois = (segundos: number) => new Date(T0.getTime() + segundos * 1000);
const HASH = hashPassword('senha-interna-2026');

let s: StoreState;
let u: UserAccount;
let segredo: string;
let codigos: string[];

beforeEach(() => {
  resetState();
  s = getState();
  u = { id: 'u-rita', name: 'Rita Interna', email: 'rita@bossa.test', passwordHash: HASH, roles: ['gestao'], favorites: [], addresses: [], createdAt: T0.toISOString() };
  s.users.push(u);
  openSession(s.sessions, 'sess-1', u.id, T0.toISOString());
  segredo = abrirVerificacao(s, u.id, 'sess-1', T0)!.cadastro!.segredo;
  const r = confirmarAplicativo(s, u.id, 'sess-1', codigoTotp(segredo, T0.getTime()), T0);
  codigos = r.ok ? r.codigos : [];
});
const certo = (t: Date) => ({ codigo: codigoTotp(segredo, t.getTime()) });

describe('bilhete entre a senha e o código', () => {
  const agora = 1_800_000_000;
  it('vale cinco minutos e recusa alteração ou outro segredo', () => {
    const b = criarBilhete('ent-1', SEGREDO_APP, agora);
    expect(lerBilhete(b, SEGREDO_APP, agora + 299)).toBe('ent-1');
    expect(lerBilhete(b, SEGREDO_APP, agora + 301)).toBeNull();
    expect(lerBilhete(b, 'outro-segredo-'.padEnd(40, 'x'), agora)).toBeNull();
    expect(lerBilhete(`${b}x`, SEGREDO_APP, agora)).toBeNull();
    expect(lerBilhete('lixo', SEGREDO_APP, agora)).toBeNull();
  });

  it('não serve de sessão, e um token de sessão não serve de bilhete', () => {
    expect(readSessionToken(criarBilhete('ent-1', SEGREDO_APP, agora), SEGREDO_APP, agora)).toBeNull();
    const sessao = createSessionToken({ uid: 'u', roles: ['gestao'], sid: 'ent-1' }, SEGREDO_APP, agora);
    expect(lerBilhete(sessao, SEGREDO_APP, agora)).toBeNull();
  });
});

describe('segundo passo', () => {
  it('código certo devolve a conta uma única vez, sem abrir sessão antes disso', () => {
    const antes = s.sessions.length;
    const id = abrirSegundoPasso(s, u.id, depois(60));
    expect(s.sessions).toHaveLength(antes);
    expect(concluirSegundoPasso(s, id, certo(depois(60)), depois(60))).toMatchObject({ ok: true, user: { id: u.id } });
    expect(concluirSegundoPasso(s, id, certo(depois(120)), depois(120))).toMatchObject({ ok: false, encerrada: 'tempo' });
  });

  it('o mesmo código não abre outra entrada', () => {
    const t = depois(60);
    concluirSegundoPasso(s, abrirSegundoPasso(s, u.id, t), certo(t), t);
    expect(concluirSegundoPasso(s, abrirSegundoPasso(s, u.id, t), certo(t), t)).toMatchObject({ ok: false, error: expect.stringContaining('já foi usado') });
  });

  it('código de recuperação entra uma vez e fica registrado sem o código', () => {
    const t = depois(60);
    expect(concluirSegundoPasso(s, abrirSegundoPasso(s, u.id, t), { recuperacao: codigos[0] }, t).ok).toBe(true);
    expect(s.audit.at(-1)?.text).toBe('Entrada com um código de recuperação. Restam 9.');
    expect(concluirSegundoPasso(s, abrirSegundoPasso(s, u.id, t), { recuperacao: codigos[0] }, t).ok).toBe(false);
  });

  it('cinco códigos errados encerram a tentativa, mesmo com o código certo depois', () => {
    const id = abrirSegundoPasso(s, u.id, depois(60));
    for (let i = 1; i <= 4; i++) {
      const r = concluirSegundoPasso(s, id, { codigo: '000000' }, depois(60));
      expect(r).toMatchObject({ ok: false, error: expect.stringContaining(i === 4 ? 'Resta 1 tentativa.' : `Restam ${5 - i} tentativas.`) });
    }
    expect(concluirSegundoPasso(s, id, { codigo: '000000' }, depois(60))).toMatchObject({ ok: false, encerrada: 'tentativas' });
    expect(concluirSegundoPasso(s, id, certo(depois(60)), depois(60)).ok).toBe(false);
  });

  it('campo vazio ou incompleto não gasta tentativa', () => {
    const id = abrirSegundoPasso(s, u.id, depois(60));
    for (let i = 0; i < 6; i++) concluirSegundoPasso(s, id, { codigo: '12' }, depois(60));
    expect(concluirSegundoPasso(s, id, certo(depois(60)), depois(60)).ok).toBe(true);
  });

  it('vence em cinco minutos e não vale para conta desativada', () => {
    const id = abrirSegundoPasso(s, u.id, T0);
    expect(segundoPassoAberto(s, id, depois(299))).toBe(true);
    expect(concluirSegundoPasso(s, id, certo(depois(301)), depois(301))).toMatchObject({ ok: false, encerrada: 'tempo' });
    const outro = abrirSegundoPasso(s, u.id, depois(301));
    u.disabledAt = depois(302).toISOString();
    expect(concluirSegundoPasso(s, outro, certo(depois(330)), depois(330)).ok).toBe(false);
  });
});

describe('endereço de volta', () => {
  it('fica dentro da loja, inclusive com caracteres que o navegador ignora', () => {
    expect(safeNext('/admin/pedidos?pagamento=pendente')).toBe('/admin/pedidos?pagamento=pendente');
    for (const fora of ['//evil.com', '/\\evil.com', '/\t/evil.com', '/\n/evil.com', 'https://evil.com', '']) expect(safeNext(fora)).toBe('/conta');
  });

  it('recusa o caminho que o navegador resolve para outro site', () => {
    // "/..//fora" e "/./\\fora" passam pelo começo com uma barra só e viram "//fora" depois de resolvidos.
    for (const fora of ['/..//evil.com', '/.//evil.com', '/./\\evil.com', '/a/..//evil.com', '/a/../\\evil.com', '/\r/evil.com']) expect(safeNext(fora)).toBe('/conta');
  });

  it('devolve o caminho já resolvido, com busca e âncora', () => {
    expect(safeNext('/conta/../admin/pedidos?x=1#topo')).toBe('/admin/pedidos?x=1#topo');
    expect(safeNext('/busca?q=camisa azul')).toBe('/busca?q=camisa%20azul');
    expect(safeNext('/produto/%2F/evil.com')).toBe('/produto/%2F/evil.com');
  });
});
