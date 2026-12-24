// Verificação em duas etapas das contas internas: ligar, trocar de aparelho, códigos de recuperação e desligar.
import { beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '@/lib/auth/password';
import { codigoTotp } from '@/lib/auth/totp';
import { getState, resetState } from '@/lib/data/store';
import type { Role, StoreState, UserAccount } from '@/lib/data/types';
import { isSessionActive, openSession } from '@/lib/domain/sessions';
import {
  abrirVerificacao,
  autorizarTroca,
  cancelarTroca,
  confirmarAplicativo,
  desligarVerificacao,
  gerarNovosCodigos,
} from '@/lib/services/acesso';

const T0 = new Date('2026-12-24T12:00:00.000Z');
const depois = (segundos: number) => new Date(T0.getTime() + segundos * 1000);
const SENHA = 'senha-interna-2026';
const HASH = hashPassword(SENHA);

let s: StoreState;
function conta(id: string, roles: Role[]): UserAccount {
  const u: UserAccount = { id, name: 'Rita Interna', email: `${id}@bossa.test`, passwordHash: HASH, roles, favorites: [], addresses: [], createdAt: T0.toISOString() };
  s.users.push(u);
  openSession(s.sessions, `sess-${id}`, id, T0.toISOString());
  return u;
}
const abrir = (id: string, agora = T0) => abrirVerificacao(s, id, `sess-${id}`, agora);
function ligar(id: string, agora = T0): { segredo: string; codigos: string[] } {
  const tela = abrir(id, agora);
  if (!tela?.cadastro) throw new Error('sem cadastro aberto');
  const r = confirmarAplicativo(s, id, `sess-${id}`, codigoTotp(tela.cadastro.segredo, agora.getTime()), agora);
  if (!r.ok) throw new Error(r.error);
  return { segredo: tela.cadastro.segredo, codigos: r.codigos };
}

beforeEach(() => {
  resetState();
  s = getState();
});

describe('ligar a verificação', () => {
  it('cliente não tem essa tela', () => {
    conta('u-cli', ['cliente']);
    expect(abrir('u-cli')).toBeNull();
  });

  it('mostra a mesma chave ao recarregar e outra em outra sessão', () => {
    const u = conta('u-ges', ['gestao']);
    openSession(s.sessions, 'sess-outra', u.id, T0.toISOString());
    const chave = abrir('u-ges')?.cadastro?.segredo;
    expect(abrir('u-ges', depois(60))?.cadastro?.segredo).toBe(chave);
    expect(abrirVerificacao(s, u.id, 'sess-outra', T0)?.cadastro?.segredo).not.toBe(chave);
  });

  it('só liga com o código certo, guarda hashes e não guarda os códigos', () => {
    const u = conta('u-ges', ['gestao']);
    abrir('u-ges');
    expect(confirmarAplicativo(s, u.id, 'sess-u-ges', '000000', T0)).toMatchObject({ ok: false, tentativaErrada: true });
    expect(u.twoFactor).toBeUndefined();
    const { codigos } = ligar('u-ges');
    expect(codigos).toHaveLength(10);
    expect(u.twoFactor?.recoveryHashes).toHaveLength(10);
    expect(JSON.stringify(s)).not.toContain(codigos[0]);
    expect(s.sessions.find((x) => x.id === 'sess-u-ges')).toMatchObject({ verifiedAt: T0.toISOString() });
    expect(s.sessions.find((x) => x.id === 'sess-u-ges')?.twoFactorSetup).toBeUndefined();
  });

  it('encerra as outras sessões da conta e registra sem segredo nem código', () => {
    const u = conta('u-ges', ['gestao']);
    openSession(s.sessions, 'sess-outra', u.id, T0.toISOString());
    const { segredo, codigos } = ligar('u-ges');
    expect(isSessionActive(s.sessions, 'sess-outra', u.id)).toBe(false);
    expect(isSessionActive(s.sessions, 'sess-u-ges', u.id)).toBe(true);
    const registro = s.audit.at(-1)!;
    expect(registro).toMatchObject({ actor: 'Rita Interna', area: 'conta', at: T0.toISOString() });
    expect(registro.text).toContain('Verificação em duas etapas ligada');
    for (const secreto of [segredo, ...codigos]) expect(JSON.stringify(s.audit)).not.toContain(secreto);
  });

  it('a chave aberta há mais de 30 minutos não vale, e a tela dá outra', () => {
    const u = conta('u-ges', ['gestao']);
    const chave = abrir('u-ges')!.cadastro!.segredo;
    const tarde = depois(31 * 60);
    expect(confirmarAplicativo(s, u.id, 'sess-u-ges', codigoTotp(chave, tarde.getTime()), tarde).ok).toBe(false);
    expect(abrir('u-ges', tarde)?.cadastro?.segredo).not.toBe(chave);
  });
});

describe('com a verificação ligada', () => {
  it('a tela informa desde quando e quantos códigos restam, sem chave', () => {
    conta('u-ges', ['gestao']);
    ligar('u-ges');
    expect(abrir('u-ges')).toMatchObject({ ligadaEm: T0.toISOString(), codigosRestantes: 10, cadastro: undefined });
  });

  it('trocar pede senha e código, e o aplicativo antigo vale até confirmar o novo', () => {
    const u = conta('u-ges', ['gestao']);
    const { segredo } = ligar('u-ges');
    const t = depois(60);
    const codigo = codigoTotp(segredo, t.getTime());
    expect(autorizarTroca(s, u.id, 'sess-u-ges', { senha: 'errada', codigo }, t)).toMatchObject({ ok: false, campo: 'senha' });
    expect(autorizarTroca(s, u.id, 'sess-u-ges', { senha: SENHA, codigo: '000000' }, t)).toMatchObject({ ok: false, campo: 'codigo' });
    expect(abrir('u-ges', t)?.cadastro).toBeUndefined();
    // A senha errada não gastou o código.
    expect(autorizarTroca(s, u.id, 'sess-u-ges', { senha: SENHA, codigo }, t).ok).toBe(true);
    const nova = abrir('u-ges', t)!.cadastro!.segredo;
    expect(nova).not.toBe(segredo);
    expect(u.twoFactor?.secret).toBe(segredo);
    expect(confirmarAplicativo(s, u.id, 'sess-u-ges', codigoTotp(nova, t.getTime()), t).ok).toBe(true);
    expect(u.twoFactor?.secret).toBe(nova);
    expect(s.audit.at(-1)?.text).toContain('Aplicativo autenticador trocado');
  });

  it('trocar aceita código de recuperação, que não vale duas vezes', () => {
    const u = conta('u-ges', ['gestao']);
    const { codigos } = ligar('u-ges');
    expect(autorizarTroca(s, u.id, 'sess-u-ges', { senha: SENHA, recuperacao: codigos[0] }, T0).ok).toBe(true);
    expect(u.twoFactor?.recoveryHashes).toHaveLength(9);
    expect(autorizarTroca(s, u.id, 'sess-u-ges', { senha: SENHA, recuperacao: codigos[0] }, T0).ok).toBe(false);
  });

  it('desistir da troca fecha a chave nova e mantém o aplicativo atual', () => {
    const u = conta('u-ges', ['gestao']);
    const { segredo, codigos } = ligar('u-ges');
    autorizarTroca(s, u.id, 'sess-u-ges', { senha: SENHA, recuperacao: codigos[0] }, T0);
    cancelarTroca(s, u.id, 'sess-u-ges');
    expect(abrir('u-ges')?.cadastro).toBeUndefined();
    expect(u.twoFactor?.secret).toBe(segredo);
  });

  it('gerar novos códigos exige o aplicativo e invalida os antigos', () => {
    const u = conta('u-ges', ['gestao']);
    const { segredo, codigos } = ligar('u-ges');
    expect(gerarNovosCodigos(s, u.id, 'sess-u-ges', '000000', depois(60)).ok).toBe(false);
    const r = gerarNovosCodigos(s, u.id, 'sess-u-ges', codigoTotp(segredo, depois(60).getTime()), depois(60));
    expect(r.ok && r.codigos).toHaveLength(10);
    expect(autorizarTroca(s, u.id, 'sess-u-ges', { senha: SENHA, recuperacao: codigos[1] }, depois(60)).ok).toBe(false);
  });

  it('conta interna comum não desliga; a de demonstração desliga com senha e código', () => {
    const u = conta('u-ges', ['gestao']);
    const { segredo } = ligar('u-ges');
    const t = depois(60);
    expect(desligarVerificacao(s, u.id, 'sess-u-ges', { senha: SENHA, codigo: codigoTotp(segredo, t.getTime()) }, t).ok).toBe(false);
    expect(u.twoFactor).toBeDefined();

    const demo = s.users.find((x) => x.email === 'gestao@demo.bossa.local')!;
    openSession(s.sessions, `sess-${demo.id}`, demo.id, T0.toISOString());
    const daDemo = ligar(demo.id);
    expect(abrir(demo.id, t)?.podeDesligar).toBe(true);
    expect(desligarVerificacao(s, demo.id, `sess-${demo.id}`, { senha: 'bossa-dev-2026', codigo: codigoTotp(daDemo.segredo, t.getTime()) }, t).ok).toBe(true);
    expect(demo.twoFactor).toBeUndefined();
  });

  it('sessão que não passou pela verificação não abre a tela nem muda nada', () => {
    const u = conta('u-ges', ['gestao']);
    const { segredo } = ligar('u-ges');
    openSession(s.sessions, 'sess-so-senha', u.id, T0.toISOString());
    const t = depois(60);
    expect(abrirVerificacao(s, u.id, 'sess-so-senha', t)).toBeNull();
    expect(gerarNovosCodigos(s, u.id, 'sess-so-senha', codigoTotp(segredo, t.getTime()), t).ok).toBe(false);
  });
});
