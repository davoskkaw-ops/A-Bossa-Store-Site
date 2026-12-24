import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveAuthSecret } from '@/lib/auth/session-token';
import { getState, resetState } from '@/lib/data/store';
import {
  CODIGO_MAX_TENTATIVAS,
  JANELA_TENTATIVAS_MS,
  REENVIO_INTERVALO_MS,
  encerrarCodigosAtivos,
  removerSenha,
  tentativasRecentes,
} from '@/lib/domain/verificacao-email';
import { mostraCodigoSimulado } from '@/lib/integrations/email-preview';
import type { EmailVerificationRecord } from '@/lib/data/types';
import {
  camposVisiveisDaEmissao,
  cancelarCodigoCadastro,
  emitirCodigoCadastro,
  reenviarCodigoCadastro,
  validarCodigoCadastro,
} from '@/lib/services/verificacao-email';

const EMITIDO = '2026-03-10T12:00:00.000Z';
const mais = (ms: number) => new Date(Date.parse(EMITIDO) + ms);
const env = (e: Record<string, string>) => e as NodeJS.ProcessEnv;
const DEV = env({ NODE_ENV: 'test' });
const PREVIA = env({ NODE_ENV: 'production', BOSSA_PREVIEW: '1' });
const PREVIA_COM_CODIGO = env({ NODE_ENV: 'production', BOSSA_PREVIEW: '1', BOSSA_PREVIEW_MOSTRAR_CODIGO: '1' });
const dados = { name: 'Maria Silva', email: 'maria.seguranca@exemplo.com', passwordHash: 'scrypt$sal$hash' };
const errado = (codigo: string) => (codigo === '000000' ? '111111' : '000000');

/** Emite um código e devolve o id e o código simulado (o serviço sempre tem o código; o navegador não recebe sempre). */
async function emitir(ambiente: NodeJS.ProcessEnv = DEV) {
  const e = await emitirCodigoCadastro(dados, ambiente);
  if (!e.ok) throw new Error(e.error);
  return { verificacaoId: e.verificacaoId, codigo: e.codigoSimulado };
}

function registroDo(id: string): EmailVerificationRecord | undefined {
  return getState().emailVerifications?.find((r) => r.id === id);
}

beforeEach(() => {
  resetState();
});

describe('cadastro: limite de tentativas por e-mail (A1)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(mais(0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('cinco erros e depois pedido de novo código recusado, também após o intervalo de 60 s', async () => {
    const e = await emitir();
    for (let i = 0; i < CODIGO_MAX_TENTATIVAS; i++) {
      await validarCodigoCadastro(e.verificacaoId, errado(e.codigo), DEV);
    }
    vi.setSystemTime(mais(REENVIO_INTERVALO_MS));
    const recusa = {
      ok: false,
      error: 'Muitas tentativas para este e-mail. Você pode pedir um novo código a partir das 10:01.',
      reenvioEmSegundos: 3541,
    };
    expect(await reenviarCodigoCadastro(e.verificacaoId, DEV)).toEqual(recusa);
    expect(await emitirCodigoCadastro(dados, DEV)).toEqual(recusa);
  });

  it('a quinta recusa já diz a hora do próximo código, e nela o reenvio sai e o código novo vale', async () => {
    const e = await emitir();
    let ultima = await validarCodigoCadastro(e.verificacaoId, errado(e.codigo), DEV);
    expect(ultima).not.toHaveProperty('reenvioEmSegundos');
    for (let i = 1; i < CODIGO_MAX_TENTATIVAS; i++) ultima = await validarCodigoCadastro(e.verificacaoId, errado(e.codigo), DEV);
    expect(ultima).toMatchObject({
      ok: false,
      error: 'Muitas tentativas com este código. Você pode pedir um novo código a partir das 10:01.',
      reenvioEmSegundos: 3601,
    });
    // Um segundo antes ainda é cedo; na contagem informada, o pedido é aceito.
    vi.setSystemTime(mais(3600 * 1000));
    expect((await reenviarCodigoCadastro(e.verificacaoId, DEV)).ok).toBe(false);
    vi.setSystemTime(mais(3601 * 1000));
    const novo = await reenviarCodigoCadastro(e.verificacaoId, DEV);
    expect(novo.ok).toBe(true);
    if (!novo.ok) return;
    expect((await validarCodigoCadastro(novo.verificacaoId, novo.codigoSimulado, DEV)).ok).toBe(true);
  });

  it('com erros em dois códigos, a espera acaba quando o mais antigo sai da conta', async () => {
    const primeiro = await emitir();
    for (let i = 0; i < 3; i++) await validarCodigoCadastro(primeiro.verificacaoId, errado(primeiro.codigo), DEV);
    vi.setSystemTime(mais(5 * REENVIO_INTERVALO_MS));
    const segundo = await reenviarCodigoCadastro(primeiro.verificacaoId, DEV);
    if (!segundo.ok) throw new Error(segundo.error);
    await validarCodigoCadastro(segundo.verificacaoId, errado(segundo.codigoSimulado), DEV);
    // O segundo código ainda vale, mas outro só sai mais tarde: a resposta diz as duas coisas.
    expect(await validarCodigoCadastro(segundo.verificacaoId, errado(segundo.codigoSimulado), DEV)).toMatchObject({
      error: 'Código incorreto. Restam 3 tentativas. Você pode pedir um novo código a partir das 10:01.',
      reenvioEmSegundos: 55 * 60 + 1,
    });
    vi.setSystemTime(mais(3601 * 1000));
    expect((await reenviarCodigoCadastro(segundo.verificacaoId, DEV)).ok).toBe(true);
  });

  it('erros de códigos diferentes na mesma hora somam; abaixo de cinco o reenvio ainda sai', async () => {
    const primeiro = await emitir();
    for (let i = 0; i < 3; i++) await validarCodigoCadastro(primeiro.verificacaoId, errado(primeiro.codigo), DEV);

    vi.setSystemTime(mais(REENVIO_INTERVALO_MS));
    const segundo = await reenviarCodigoCadastro(primeiro.verificacaoId, DEV);
    expect(segundo.ok).toBe(true);
    if (!segundo.ok || !segundo.codigoSimulado) return;
    for (let i = 0; i < 2; i++) await validarCodigoCadastro(segundo.verificacaoId, errado(segundo.codigoSimulado), DEV);

    vi.setSystemTime(mais(2 * REENVIO_INTERVALO_MS));
    expect(await reenviarCodigoCadastro(segundo.verificacaoId, DEV)).toMatchObject({
      ok: false,
      error: expect.stringContaining('Muitas tentativas para este e-mail'),
    });
  });

  it('passada a janela de uma hora, os erros antigos deixam de contar', async () => {
    const e = await emitir();
    for (let i = 0; i < CODIGO_MAX_TENTATIVAS; i++) {
      await validarCodigoCadastro(e.verificacaoId, errado(e.codigo), DEV);
    }
    vi.setSystemTime(mais(JANELA_TENTATIVAS_MS + 1000));
    expect(await emitirCodigoCadastro(dados, DEV)).toMatchObject({ ok: true });
  });

  it('a soma só considera o próprio e-mail e os códigos dentro da janela', () => {
    const agora = mais(0).toISOString();
    const antes = mais(-JANELA_TENTATIVAS_MS - 1000).toISOString();
    const base = { name: 'x', passwordHash: 'h', codeHash: 'c', expiresAt: agora, attempts: 0 };
    const registros: EmailVerificationRecord[] = [
      { ...base, id: 'a', email: dados.email, createdAt: agora, attempts: 2 },
      { ...base, id: 'b', email: dados.email, createdAt: antes, attempts: 4 },
      { ...base, id: 'c', email: 'outra@exemplo.com', createdAt: agora, attempts: 3 },
    ];
    expect(tentativasRecentes(registros, dados.email, agora)).toBe(2);
  });
});

describe('segredo de sessão em produção (A2)', () => {
  const publico = resolveAuthSecret(env({ NODE_ENV: 'test' }));
  const forte = 'x'.repeat(32);

  it('produção com AUTH_SECRET curto lança erro, mesmo com BOSSA_PREVIEW=1', () => {
    expect(() => resolveAuthSecret(env({ NODE_ENV: 'production', AUTH_SECRET: 'curto', BOSSA_PREVIEW: '1' }))).toThrow(
      /32 caracteres/,
    );
  });

  it('produção sem AUTH_SECRET, com BOSSA_PREVIEW=1 exato, aceita o segredo público da prévia', () => {
    expect(resolveAuthSecret(env({ NODE_ENV: 'production', BOSSA_PREVIEW: '1' }))).toBe(publico);
  });

  it('produção sem AUTH_SECRET e sem BOSSA_PREVIEW=1 exato lança erro', () => {
    expect(() => resolveAuthSecret(env({ NODE_ENV: 'production' }))).toThrow(/32 caracteres/);
    expect(() => resolveAuthSecret(env({ NODE_ENV: 'production', BOSSA_PREVIEW: 'true' }))).toThrow(/32 caracteres/);
  });

  it('fora de produção, AUTH_SECRET curto ou ausente usa o segredo público', () => {
    expect(resolveAuthSecret(env({ NODE_ENV: 'development', AUTH_SECRET: 'curto' }))).toBe(publico);
    expect(resolveAuthSecret(env({ NODE_ENV: 'development' }))).toBe(publico);
  });

  it('produção com AUTH_SECRET de 32 caracteres ou mais usa o segredo informado', () => {
    expect(resolveAuthSecret(env({ NODE_ENV: 'production', AUTH_SECRET: forte }))).toBe(forte);
  });
});

describe('código simulado não vai ao navegador em produção (A3)', () => {
  it('em produção sem BOSSA_PREVIEW_MOSTRAR_CODIGO=1, a resposta ao navegador não traz o código', async () => {
    const r = await emitirCodigoCadastro(dados, PREVIA);
    if (!r.ok) throw new Error(r.error);
    const visivel = camposVisiveisDaEmissao(r, PREVIA);
    expect(visivel).not.toHaveProperty('codigoSimulado');
    expect(JSON.stringify(visivel)).not.toMatch(/\d{6}/);
  });

  it('com BOSSA_PREVIEW_MOSTRAR_CODIGO diferente de 1, o código continua oculto', async () => {
    const ambiente = env({ NODE_ENV: 'production', BOSSA_PREVIEW: '1', BOSSA_PREVIEW_MOSTRAR_CODIGO: 'true' });
    const r = await emitirCodigoCadastro(dados, ambiente);
    if (!r.ok) throw new Error(r.error);
    expect(camposVisiveisDaEmissao(r, ambiente)).not.toHaveProperty('codigoSimulado');
  });

  it('com BOSSA_PREVIEW_MOSTRAR_CODIGO=1 exato, o código volta à resposta e confere', async () => {
    const r = await emitirCodigoCadastro(dados, PREVIA_COM_CODIGO);
    if (!r.ok) throw new Error(r.error);
    expect(camposVisiveisDaEmissao(r, PREVIA_COM_CODIGO)).toEqual({ codigoSimulado: r.codigoSimulado });
    expect(r.codigoSimulado).toMatch(/^\d{6}$/);
    expect(await validarCodigoCadastro(r.verificacaoId, r.codigoSimulado, PREVIA_COM_CODIGO)).toMatchObject({ ok: true });
  });

  it('sem exibição, a validação no servidor continua rejeitando código errado', async () => {
    const r = await emitirCodigoCadastro(dados, PREVIA);
    if (!r.ok) throw new Error(r.error);
    expect(await validarCodigoCadastro(r.verificacaoId, errado(r.codigoSimulado), PREVIA)).toMatchObject({
      ok: false,
      tentativasRestantes: CODIGO_MAX_TENTATIVAS - 1,
    });
  });

  it('fora de produção o código continua visível na resposta', async () => {
    const r = await emitirCodigoCadastro(dados, DEV);
    if (!r.ok) throw new Error(r.error);
    expect(camposVisiveisDaEmissao(r, DEV)).toEqual({ codigoSimulado: r.codigoSimulado });
    expect(r.codigoSimulado).toMatch(/^\d{6}$/);
  });

  it('mostraCodigoSimulado: só fora de produção ou com a variável exata', () => {
    expect(mostraCodigoSimulado(env({ NODE_ENV: 'development' }))).toBe(true);
    expect(mostraCodigoSimulado(env({ NODE_ENV: 'production', BOSSA_PREVIEW: '1' }))).toBe(false);
    expect(mostraCodigoSimulado(env({ NODE_ENV: 'production', BOSSA_PREVIEW_MOSTRAR_CODIGO: '1' }))).toBe(true);
    expect(mostraCodigoSimulado(env({ NODE_ENV: 'production', BOSSA_PREVIEW_MOSTRAR_CODIGO: 'sim' }))).toBe(false);
  });
});

describe('senha fora do registro de verificação (A4)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(mais(0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ao validar, o registro deixa de guardar a senha e a conta recebe o hash', async () => {
    const e = await emitir();
    expect(await validarCodigoCadastro(e.verificacaoId, e.codigo, DEV)).toMatchObject({ ok: true });
    const registro = registroDo(e.verificacaoId);
    expect(registro?.usedAt).toBeDefined();
    expect(registro).not.toHaveProperty('passwordHash');
    expect(getState().users.find((u) => u.email === dados.email)?.passwordHash).toBe(dados.passwordHash);
  });

  it('ao corrigir o e-mail, o código cancelado perde a senha', async () => {
    const e = await emitir();
    await cancelarCodigoCadastro(e.verificacaoId);
    expect(registroDo(e.verificacaoId)).not.toHaveProperty('passwordHash');
  });

  it('ao reenviar, o código substituído perde a senha e o novo código a guarda', async () => {
    const primeiro = await emitir();
    vi.setSystemTime(mais(REENVIO_INTERVALO_MS));
    const novo = await reenviarCodigoCadastro(primeiro.verificacaoId, DEV);
    expect(novo.ok).toBe(true);
    if (!novo.ok) return;
    expect(registroDo(primeiro.verificacaoId)).not.toHaveProperty('passwordHash');
    expect(registroDo(novo.verificacaoId)?.passwordHash).toBe(dados.passwordHash);
  });

  it('removerSenha devolve cópia sem a senha e não altera o registro original', () => {
    const original: EmailVerificationRecord = {
      id: 'v1',
      email: dados.email,
      name: dados.name,
      passwordHash: dados.passwordHash,
      codeHash: 'c',
      createdAt: EMITIDO,
      expiresAt: EMITIDO,
      attempts: 0,
    };
    const copia = removerSenha(original);
    expect(copia).not.toHaveProperty('passwordHash');
    expect(original.passwordHash).toBe(dados.passwordHash);
  });

  it('encerrarCodigosAtivos tira a senha só dos códigos que ele encerra', () => {
    const base = { name: 'x', passwordHash: 'h', codeHash: 'c', createdAt: EMITIDO, expiresAt: EMITIDO, attempts: 0 };
    const registros: EmailVerificationRecord[] = [
      { ...base, id: 'ativo', email: dados.email },
      { ...base, id: 'usado', email: dados.email, usedAt: EMITIDO, passwordHash: undefined },
      { ...base, id: 'outro', email: 'outra@exemplo.com' },
    ];
    const r = encerrarCodigosAtivos(registros, dados.email, EMITIDO);
    expect(r.find((x) => x.id === 'ativo')).toMatchObject({ usedAt: EMITIDO });
    expect(r.find((x) => x.id === 'ativo')).not.toHaveProperty('passwordHash');
    expect(r.find((x) => x.id === 'outro')?.passwordHash).toBe('h');
  });
});

describe('envio real não ligado nesta versão (A5)', () => {
  it('produção com EMAIL_PROVIDER_API_KEY preenchida diz que o envio real não está ligado', async () => {
    const r = await emitirCodigoCadastro(
      dados,
      env({ NODE_ENV: 'production', BOSSA_PREVIEW: '1', EMAIL_PROVIDER_API_KEY: 'chave' }),
    );
    expect(r).toMatchObject({
      ok: false,
      error: expect.stringContaining('O envio real não está ligado nesta versão.'),
    });
    expect(getState().emailVerifications ?? []).toHaveLength(0);
  });

  it('produção sem provedor e sem prévia diz o mesmo, e a conta não é criada', async () => {
    const r = await emitirCodigoCadastro(dados, env({ NODE_ENV: 'production' }));
    expect(r).toMatchObject({
      ok: false,
      error: expect.stringContaining('O envio real não está ligado nesta versão.'),
    });
    expect(getState().users.some((u) => u.email === dados.email)).toBe(false);
  });

  it('fora de produção, a chave preenchida recusa sem a frase de produção', async () => {
    const r = await emitirCodigoCadastro(dados, env({ NODE_ENV: 'development', EMAIL_PROVIDER_API_KEY: 'chave' }));
    expect(r).toMatchObject({ ok: false });
    if (r.ok) return;
    expect(r.error).not.toContain('não está ligado nesta versão');
    expect(r.error).toContain('ainda não está disponível');
  });
});
