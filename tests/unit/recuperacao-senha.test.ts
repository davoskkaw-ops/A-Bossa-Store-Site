import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { getState, resetState } from '@/lib/data/store';
import { CODIGO_MAX_TENTATIVAS, CODIGO_VALIDADE_MS, REENVIO_INTERVALO_MS } from '@/lib/domain/verificacao-email';
import {
  emitirCodigoRecuperacao,
  redefinirSenhaComCodigo,
  reenviarCodigoRecuperacao,
} from '@/lib/services/recuperacao-senha';
import { emitirCodigoCadastro, modeloEmailCodigo, validarCodigoCadastro } from '@/lib/services/verificacao-email';

const EMITIDO = '2026-03-10T12:00:00.000Z';
const mais = (ms: number) => new Date(Date.parse(EMITIDO) + ms);
const env = (e: Record<string, string>) => e as NodeJS.ProcessEnv;
const DEV = env({ NODE_ENV: 'test' });
const PRODUCAO = env({ NODE_ENV: 'production' });
const EMAIL = 'rita.recupera@exemplo.com';
const SENHA_ANTIGA = 'senhaAntiga1';
const SENHA_NOVA = 'senhaNova22';
const errado = (codigo: string) => (codigo === '000000' ? '111111' : '000000');

function contaDaRita() {
  const user = getState().users.find((u) => u.email === EMAIL);
  if (!user) throw new Error('conta de teste ausente');
  return user;
}

async function emitir(email = EMAIL) {
  const e = await emitirCodigoRecuperacao(email, DEV);
  if (!e.ok) throw new Error(e.error);
  return { verificacaoId: e.verificacaoId, codigo: e.codigoSimulado };
}

beforeEach(() => {
  resetState();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(mais(0));
  const s = getState();
  s.users.push({
    id: 'u-rita',
    name: 'Rita Teste',
    email: EMAIL,
    passwordHash: hashPassword(SENHA_ANTIGA),
    roles: ['cliente'],
    favorites: [],
    addresses: [],
    createdAt: EMITIDO,
  });
  s.sessions = [
    ...(s.sessions ?? []),
    { id: 'sess-rita-1', userId: 'u-rita', createdAt: EMITIDO },
    { id: 'sess-outra', userId: 'u-outra-pessoa', createdAt: EMITIDO },
  ];
});

afterEach(() => {
  vi.useRealTimers();
});

describe('recuperação de senha por código', () => {
  it('código certo troca a senha uma única vez e encerra as sessões abertas da conta', async () => {
    const e = await emitir();
    const r = await redefinirSenhaComCodigo(e.verificacaoId, e.codigo, SENHA_NOVA, DEV);
    expect(r).toEqual({ ok: true, userId: 'u-rita', roles: ['cliente'] });
    expect(verifyPassword(SENHA_NOVA, contaDaRita().passwordHash)).toBe(true);
    expect(verifyPassword(SENHA_ANTIGA, contaDaRita().passwordHash)).toBe(false);
    const sessoes = getState().sessions ?? [];
    expect(sessoes.find((x) => x.id === 'sess-rita-1')?.revokedAt).toBeTruthy();
    expect(sessoes.find((x) => x.id === 'sess-outra')?.revokedAt).toBeUndefined();

    const deNovo = await redefinirSenhaComCodigo(e.verificacaoId, e.codigo, 'outraSenha33', DEV);
    expect(deNovo.ok).toBe(false);
    expect(verifyPassword(SENHA_NOVA, contaDaRita().passwordHash)).toBe(true);
  });

  it('o registro guarda só o hash do código, sem nome e sem senha', async () => {
    const e = await emitir();
    const registro = getState().emailVerifications?.find((x) => x.id === e.verificacaoId);
    expect(registro?.finalidade).toBe('recuperacao');
    expect(registro?.passwordHash).toBeUndefined();
    expect(registro?.codeHash).not.toContain(e.codigo);
    expect(JSON.stringify(registro)).not.toContain(e.codigo);
  });

  it('código errado não troca a senha; a quinta tentativa esgota o código, mesmo com o código certo depois', async () => {
    const e = await emitir();
    for (let i = 1; i < CODIGO_MAX_TENTATIVAS; i++) {
      const r = await redefinirSenhaComCodigo(e.verificacaoId, errado(e.codigo), SENHA_NOVA, DEV);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.tentativasRestantes).toBe(CODIGO_MAX_TENTATIVAS - i);
    }
    const quinta = await redefinirSenhaComCodigo(e.verificacaoId, errado(e.codigo), SENHA_NOVA, DEV);
    expect(quinta).toEqual({
      ok: false,
      error: 'Muitas tentativas com este código. Você pode pedir um novo código a partir das 10:01.',
      tentativasRestantes: undefined,
      reenvioEmSegundos: 3601,
    });
    const certo = await redefinirSenhaComCodigo(e.verificacaoId, e.codigo, SENHA_NOVA, DEV);
    expect(certo.ok).toBe(false);
    expect(verifyPassword(SENHA_ANTIGA, contaDaRita().passwordHash)).toBe(true);
    // Depois de cinco erros na última hora, o e-mail não recebe outro código, nem passado o intervalo de reenvio.
    vi.setSystemTime(mais(REENVIO_INTERVALO_MS));
    expect(await emitirCodigoRecuperacao(EMAIL, DEV)).toEqual({
      ok: false,
      error: 'Muitas tentativas para este e-mail. Você pode pedir um novo código a partir das 10:01.',
      reenvioEmSegundos: 3541,
    });
    // Na hora informada, o reenvio sai e o código novo troca a senha.
    vi.setSystemTime(mais(3601 * 1000));
    const novo = await reenviarCodigoRecuperacao(e.verificacaoId, DEV);
    expect(novo.ok).toBe(true);
    if (novo.ok) expect((await redefinirSenhaComCodigo(novo.verificacaoId, novo.codigoSimulado, SENHA_NOVA, DEV)).ok).toBe(true);
  });

  it('código expirado não troca a senha', async () => {
    const e = await emitir();
    vi.setSystemTime(mais(CODIGO_VALIDADE_MS));
    const r = await redefinirSenhaComCodigo(e.verificacaoId, e.codigo, SENHA_NOVA, DEV);
    expect(r).toEqual({ ok: false, error: 'Este código expirou. Peça um novo código.', tentativasRestantes: undefined });
    expect(verifyPassword(SENHA_ANTIGA, contaDaRita().passwordHash)).toBe(true);
  });

  it('reenvio só depois de 60 segundos; o código anterior deixa de valer', async () => {
    const primeiro = await emitir();
    const cedo = await reenviarCodigoRecuperacao(primeiro.verificacaoId, DEV);
    expect(cedo.ok).toBe(false);
    if (!cedo.ok) expect(cedo.reenvioEmSegundos).toBe(REENVIO_INTERVALO_MS / 1000);

    vi.setSystemTime(mais(REENVIO_INTERVALO_MS));
    const segundo = await reenviarCodigoRecuperacao(primeiro.verificacaoId, DEV);
    expect(segundo.ok).toBe(true);
    if (!segundo.ok) return;
    const comAntigo = await redefinirSenhaComCodigo(primeiro.verificacaoId, primeiro.codigo, SENHA_NOVA, DEV);
    expect(comAntigo.ok).toBe(false);
    expect(verifyPassword(SENHA_ANTIGA, contaDaRita().passwordHash)).toBe(true);
    const comNovo = await redefinirSenhaComCodigo(segundo.verificacaoId, segundo.codigoSimulado, SENHA_NOVA, DEV);
    expect(comNovo.ok).toBe(true);
  });

  it('e-mail sem conta recebe a mesma resposta no pedido, e o código dele não redefine nada', async () => {
    const comConta = await emitirCodigoRecuperacao(EMAIL, DEV);
    const semConta = await emitirCodigoRecuperacao('ninguem@exemplo.com', DEV);
    expect(comConta.ok).toBe(true);
    expect(semConta.ok).toBe(true);
    if (!comConta.ok || !semConta.ok) return;
    expect(Object.keys(semConta).sort()).toEqual(Object.keys(comConta).sort());
    expect(semConta.reenvioEmSegundos).toBe(comConta.reenvioEmSegundos);

    const antes = getState().users.length;
    const r = await redefinirSenhaComCodigo(semConta.verificacaoId, semConta.codigoSimulado, SENHA_NOVA, DEV);
    expect(r.ok).toBe(false);
    expect(getState().users.length).toBe(antes);
  });

  it('conta desativada não tem a senha trocada', async () => {
    contaDaRita().disabledAt = EMITIDO;
    const e = await emitir();
    const r = await redefinirSenhaComCodigo(e.verificacaoId, e.codigo, SENHA_NOVA, DEV);
    expect(r.ok).toBe(false);
    expect(verifyPassword(SENHA_ANTIGA, contaDaRita().passwordHash)).toBe(true);
  });

  it('um código não vale na outra finalidade: recuperação não cria conta e cadastro não troca senha', async () => {
    const rec = await emitir('nova.pessoa@exemplo.com');
    const criar = await validarCodigoCadastro(rec.verificacaoId, rec.codigo, DEV);
    expect(criar.ok).toBe(false);
    expect(getState().users.some((u) => u.email === 'nova.pessoa@exemplo.com')).toBe(false);

    const cad = await emitirCodigoCadastro({ name: 'Outra Pessoa', email: 'outra.pessoa@exemplo.com', passwordHash: 'scrypt$sal$hash' }, DEV);
    expect(cad.ok).toBe(true);
    if (!cad.ok) return;
    const trocar = await redefinirSenhaComCodigo(cad.verificacaoId, cad.codigoSimulado, SENHA_NOVA, DEV);
    expect(trocar).toEqual({ ok: false, error: 'Código inválido. Confira os números ou peça um novo código.', tentativasRestantes: undefined });
  });

  it('em produção sem prévia nada é emitido nem gravado', async () => {
    const antes = (getState().emailVerifications ?? []).length;
    const r = await emitirCodigoRecuperacao(EMAIL, PRODUCAO);
    expect(r.ok).toBe(false);
    expect((getState().emailVerifications ?? []).length).toBe(antes);
  });

  it('o e-mail da recuperação usa a mesma composição, com os textos da nova senha', () => {
    const cadastro = modeloEmailCodigo('482619');
    const recuperacao = modeloEmailCodigo('482619', 'recuperacao');
    expect(cadastro.assunto).toBe('Confirme seu e-mail');
    expect(recuperacao.assunto).toBe('Crie uma nova senha');
    expect(recuperacao.html).toContain('482 619');
    expect(recuperacao.html).toContain('Para criar uma nova senha na Bossa');
    expect(recuperacao.html).not.toContain('cadastro');
    expect(recuperacao.texto).toContain('Sua senha continua a mesma.');
    expect(recuperacao.html.length).toBeGreaterThan(cadastro.html.length - 200);
  });
});
