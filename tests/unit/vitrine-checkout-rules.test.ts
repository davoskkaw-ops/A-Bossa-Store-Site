import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isValidPhone,
  normalizeAddressInput,
  sanitizeLines,
  validateCadastro,
  validateDados,
  validateEndereco,
  validateLogin,
  validateNomeCompleto,
} from '@/components/store/checkout-rules';
import { safeNext } from '@/lib/auth/safe-next';
import { getState, resetState } from '@/lib/data/store';
import type { EmailVerificationRecord } from '@/lib/data/types';
import {
  CODIGO_MAX_TENTATIVAS,
  CODIGO_VALIDADE_MS,
  REENVIO_INTERVALO_MS,
  calcularExpiracao,
  codigoTemFormato,
  conferirCodigo,
  encerrarCodigosAtivos,
  gerarCodigo,
  normalizarCodigo,
  segundosParaReenvio,
} from '@/lib/domain/verificacao-email';
import {
  cancelarCodigoCadastro,
  emitirCodigoCadastro,
  reenviarCodigoCadastro,
  validarCodigoCadastro,
} from '@/lib/services/verificacao-email';

describe('vitrine: telefone', () => {
  it('aceita telefone com DDD em formato livre', () => {
    expect(isValidPhone('(81) 91234-5678')).toBe(true);
    expect(isValidPhone('8133334444')).toBe(true);
  });

  it('recusa telefone curto, com dígitos repetidos ou sem DDD', () => {
    expect(isValidPhone('123')).toBe(false);
    expect(isValidPhone('11111111111')).toBe(false);
    expect(isValidPhone('9999999999')).toBe(false);
  });
});

describe('vitrine: nome completo', () => {
  it('exige o nome', () => {
    expect(validateNomeCompleto('   ')).toContain('obrigatório');
  });

  it('exige nome e sobrenome', () => {
    expect(validateNomeCompleto('Maria')).toBe('Informe nome e sobrenome.');
  });

  it('aceita nome e sobrenome', () => {
    expect(validateNomeCompleto('Maria Silva')).toBeUndefined();
  });

  it('limita o nome a 120 caracteres', () => {
    expect(validateNomeCompleto('A'.repeat(121))).toContain('máximo');
  });
});

describe('vitrine: dados do comprador', () => {
  it('aponta o campo do nome e o do telefone separadamente', () => {
    const erros = validateDados({ name: 'Maria', phone: '123' });
    expect(erros.name).toBe('Informe nome e sobrenome.');
    expect(erros.phone).toBeDefined();
  });

  it('não gera erro quando os dados estão corretos', () => {
    expect(validateDados({ name: 'Maria Silva', phone: '(81) 91234-5678' })).toEqual({});
  });
});

describe('vitrine: endereço', () => {
  it('normaliza CEP, espaços e UF; complemento vazio vira undefined', () => {
    const n = normalizeAddressInput({
      cep: '50.000-000',
      street: '  Rua A ',
      number: ' 10 ',
      complement: '   ',
      district: 'Boa Vista',
      city: 'Recife',
      uf: 'pe',
    });
    expect(n).toEqual({
      cep: '50000000',
      street: 'Rua A',
      number: '10',
      complement: undefined,
      district: 'Boa Vista',
      city: 'Recife',
      uf: 'PE',
    });
  });

  it('endereço completo não gera erro', () => {
    const n = normalizeAddressInput({
      cep: '50000-000',
      street: 'Rua A',
      number: '10',
      district: 'Boa Vista',
      city: 'Recife',
      uf: 'PE',
    });
    expect(validateEndereco(n)).toEqual({});
  });

  it('recusa CEP curto e UF fora da lista', () => {
    const erros = validateEndereco({
      cep: '123',
      street: 'Rua A',
      number: '10',
      district: 'Boa Vista',
      city: 'Recife',
      uf: 'XX',
    });
    expect(erros.cep).toBeDefined();
    expect(erros.uf).toBeDefined();
  });

  it('limita o complemento a 60 caracteres', () => {
    const erros = validateEndereco({
      cep: '50000000',
      street: 'Rua A',
      number: '10',
      complement: 'x'.repeat(61),
      district: 'Boa Vista',
      city: 'Recife',
      uf: 'PE',
    });
    expect(erros.complement).toBeDefined();
  });
});

describe('vitrine: cadastro e entrada', () => {
  it('aceita cadastro com nome, e-mail e senha dentro da política', () => {
    expect(validateCadastro({ name: 'Maria Silva', email: 'maria@exemplo.com', password: 'senha1234' })).toEqual({});
  });

  it('exige letras e números na senha', () => {
    const erros = validateCadastro({ name: 'Maria Silva', email: 'maria@exemplo.com', password: 'abcdefgh' });
    expect(erros.password).toBe('Use letras e números na senha.');
  });

  it('recusa e-mail inválido no cadastro', () => {
    const erros = validateCadastro({ name: 'Maria Silva', email: 'maria@', password: 'senha1234' });
    expect(erros.email).toBeDefined();
  });

  it('login exige e-mail válido e senha preenchida', () => {
    const erros = validateLogin({ email: 'maria@exemplo.com', password: '' });
    expect(erros.email).toBeUndefined();
    expect(erros.password).toBe('Informe sua senha.');
  });
});

describe('vitrine: linhas da sacola vindas do navegador', () => {
  it('aceita linhas válidas e descarta campos extras', () => {
    const linhas = sanitizeLines([{ productId: 'p1', variantId: 'v1', qty: 1, preco: 1 }]);
    expect(linhas).toEqual([{ productId: 'p1', variantId: 'v1', qty: 1 }]);
  });

  it('recusa lista vazia, lista grande demais ou valor que não é lista', () => {
    expect(sanitizeLines([])).toBeNull();
    expect(sanitizeLines(Array.from({ length: 51 }, () => ({ productId: 'p', variantId: 'v', qty: 1 })))).toBeNull();
    expect(sanitizeLines('p1')).toBeNull();
  });

  it('recusa quantidade fora de 1 a 10 ou não inteira', () => {
    expect(sanitizeLines([{ productId: 'p', variantId: 'v', qty: 0 }])).toBeNull();
    expect(sanitizeLines([{ productId: 'p', variantId: 'v', qty: 11 }])).toBeNull();
    expect(sanitizeLines([{ productId: 'p', variantId: 'v', qty: 1.5 }])).toBeNull();
  });

  it('recusa identificador com mais de 60 caracteres', () => {
    expect(sanitizeLines([{ productId: 'p'.repeat(61), variantId: 'v', qty: 1 }])).toBeNull();
  });
});

// CAD-19: código de verificação do cadastro. Regras puras e fluxo de cadastro, verificação e retorno.
const EMITIDO = '2026-03-10T12:00:00.000Z';
const mais = (ms: number) => new Date(Date.parse(EMITIDO) + ms).toISOString();
const hashFalso = (codigo: string) => `h:${codigo}`;
const confereFalso = (codigo: string, codeHash: string) => codeHash === hashFalso(codigo);

function registroCom(codigo: string, emitidoEm: string, id = 'v1'): EmailVerificationRecord {
  return {
    id,
    email: 'maria@exemplo.com',
    name: 'Maria Silva',
    passwordHash: 'scrypt$sal$hash',
    codeHash: hashFalso(codigo),
    createdAt: emitidoEm,
    expiresAt: calcularExpiracao(emitidoEm),
    attempts: 0,
  };
}

describe('CAD-19: regras do código de verificação', () => {
  it('código expirado falha na primeira tentativa, mesmo quando está certo', () => {
    const reg = registroCom('123456', EMITIDO);
    const r = conferirCodigo(reg, '123456', mais(CODIGO_VALIDADE_MS), confereFalso);
    expect(r).toMatchObject({ ok: false, motivo: 'expirado' });
  });

  it('a validade do código é de 10 minutos', () => {
    expect(CODIGO_VALIDADE_MS).toBe(10 * 60 * 1000);
    expect(calcularExpiracao(EMITIDO)).toBe(mais(10 * 60 * 1000));
  });

  it('o código novo valida uma única vez; depois da validação não vale mais', () => {
    const antigo = registroCom('111111', EMITIDO);
    const substituidos = encerrarCodigosAtivos([antigo], antigo.email, mais(REENVIO_INTERVALO_MS));
    const novo = registroCom('654321', mais(REENVIO_INTERVALO_MS), 'v2');
    expect(substituidos[0].usedAt).toBe(mais(REENVIO_INTERVALO_MS));

    const primeira = conferirCodigo(novo, '654321', mais(REENVIO_INTERVALO_MS + 1000), confereFalso);
    expect(primeira.ok).toBe(true);
    if (!primeira.ok) return;
    const segunda = conferirCodigo(primeira.registro, '654321', mais(REENVIO_INTERVALO_MS + 2000), confereFalso);
    expect(segunda).toMatchObject({ ok: false, motivo: 'usado' });
  });

  it('código anterior não vale depois do reenvio', () => {
    const antigo = registroCom('111111', EMITIDO);
    const [substituido] = encerrarCodigosAtivos([antigo], antigo.email, mais(1000));
    expect(conferirCodigo(substituido, '111111', mais(2000), confereFalso)).toMatchObject({ ok: false, motivo: 'usado' });
  });

  it('cada erro conta uma tentativa e a quinta esgota o código, mesmo com o código certo depois', () => {
    let reg: EmailVerificationRecord | undefined = registroCom('123456', EMITIDO);
    for (let i = 1; i < CODIGO_MAX_TENTATIVAS; i++) {
      const r = conferirCodigo(reg, '000000', mais(1000 * i), confereFalso);
      expect(r).toMatchObject({ ok: false, motivo: 'incorreto', tentativasRestantes: CODIGO_MAX_TENTATIVAS - i });
      reg = r.registro;
    }
    const ultima = conferirCodigo(reg, '000000', mais(10_000), confereFalso);
    expect(ultima).toMatchObject({ ok: false, motivo: 'esgotado' });
    expect(conferirCodigo(ultima.registro, '123456', mais(11_000), confereFalso)).toMatchObject({
      ok: false,
      motivo: 'esgotado',
    });
  });

  it('reenvio só é liberado depois de 60 segundos desde o último envio', () => {
    const registros = [registroCom('111111', EMITIDO)];
    expect(segundosParaReenvio(registros, 'maria@exemplo.com', mais(1000))).toBe(59);
    expect(segundosParaReenvio(registros, 'maria@exemplo.com', mais(59_000))).toBe(1);
    expect(segundosParaReenvio(registros, 'maria@exemplo.com', mais(60_000))).toBe(0);
    expect(segundosParaReenvio(registros, 'outra@exemplo.com', mais(1000))).toBe(0);
  });

  it('gera seis dígitos com zeros à esquerda a partir do gerador informado', () => {
    const chamadas: number[] = [];
    const codigo = gerarCodigo((max) => {
      chamadas.push(max);
      return 42;
    });
    expect(codigo).toBe('000042');
    expect(chamadas).toEqual([1_000_000]);
  });

  it('colar o código com espaços ou hífen é aceito depois de limpar', () => {
    expect(codigoTemFormato(normalizarCodigo(' 123 456 '))).toBe(true);
    expect(codigoTemFormato(normalizarCodigo('12-34 56'))).toBe(true);
    expect(codigoTemFormato(normalizarCodigo('12345'))).toBe(false);
  });
});

describe('CAD-19: cadastro, verificação e retorno ao checkout', () => {
  const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
  const dados = { name: 'Maria Silva', email: 'maria.nova@exemplo.com', passwordHash: 'scrypt$sal$hash' };

  async function emitir() {
    const e = await emitirCodigoCadastro(dados, env);
    if (!e.ok) throw new Error(e.error);
    return e;
  }

  beforeEach(() => {
    resetState();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(EMITIDO));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('a conta não existe antes de o código ser validado', async () => {
    await emitir();
    expect(getState().users.some((u) => u.email === dados.email)).toBe(false);
  });

  it('código expirado falha na primeira vez; o código novo valida uma única vez', async () => {
    const primeiro = await emitir();
    vi.setSystemTime(new Date(Date.parse(EMITIDO) + CODIGO_VALIDADE_MS + 1000));

    const expirado = await validarCodigoCadastro(primeiro.verificacaoId, primeiro.codigoSimulado, env);
    expect(expirado).toMatchObject({ ok: false, error: expect.stringContaining('expirou') });

    const novo = await reenviarCodigoCadastro(primeiro.verificacaoId, env);
    expect(novo.ok).toBe(true);
    if (!novo.ok) return;
    expect(await validarCodigoCadastro(novo.verificacaoId, novo.codigoSimulado, env)).toMatchObject({ ok: true });
    expect(await validarCodigoCadastro(novo.verificacaoId, novo.codigoSimulado, env)).toMatchObject({ ok: false });
    expect(getState().users.filter((u) => u.email === dados.email)).toHaveLength(1);
  });

  it('reenvio só depois de 60 segundos; o código anterior deixa de valer', async () => {
    const primeiro = await emitir();
    expect(await reenviarCodigoCadastro(primeiro.verificacaoId, env)).toMatchObject({ ok: false, reenvioEmSegundos: 60 });

    vi.setSystemTime(new Date(Date.parse(EMITIDO) + 60_000));
    const depois = await reenviarCodigoCadastro(primeiro.verificacaoId, env);
    expect(depois.ok).toBe(true);
    if (!depois.ok) return;

    const antigo = await validarCodigoCadastro(primeiro.verificacaoId, primeiro.codigoSimulado, env);
    expect(antigo).toMatchObject({ ok: false, error: expect.stringContaining('substituído') });
    expect(await validarCodigoCadastro(depois.verificacaoId, depois.codigoSimulado, env)).toMatchObject({ ok: true });
  });

  it('código errado mostra as tentativas restantes', async () => {
    const e = await emitir();
    const errado = e.codigoSimulado === '000000' ? '111111' : '000000';
    expect(await validarCodigoCadastro(e.verificacaoId, errado, env)).toMatchObject({
      ok: false,
      tentativasRestantes: CODIGO_MAX_TENTATIVAS - 1,
      error: expect.stringContaining('Restam 4 tentativas'),
    });
  });

  it('correção de e-mail invalida o código atual', async () => {
    const e = await emitir();
    await cancelarCodigoCadastro(e.verificacaoId);
    expect(await validarCodigoCadastro(e.verificacaoId, e.codigoSimulado, env)).toMatchObject({ ok: false });
    expect(getState().users.some((u) => u.email === dados.email)).toBe(false);
  });

  it('sem provedor em produção, o envio é recusado antes de qualquer escrita', async () => {
    const r = await emitirCodigoCadastro(dados, { NODE_ENV: 'production' } as NodeJS.ProcessEnv);
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('ainda não está disponível') });
    expect(r).not.toHaveProperty('codigoSimulado');
    expect(getState().emailVerifications ?? []).toHaveLength(0);
  });

  it('com BOSSA_PREVIEW=1 e sem provedor, o envio é simulado; com provedor configurado, é recusado', async () => {
    const previa = await emitirCodigoCadastro(dados, { NODE_ENV: 'production', BOSSA_PREVIEW: '1' } as NodeJS.ProcessEnv);
    expect(previa).toMatchObject({ ok: true });
    const comProvedor = await emitirCodigoCadastro(
      { ...dados, email: 'outra@exemplo.com' },
      { NODE_ENV: 'development', EMAIL_PROVIDER_API_KEY: 'chave' } as NodeJS.ProcessEnv,
    );
    expect(comProvedor).toMatchObject({ ok: false });
  });

  it('retorno ao checkout: caminho interno é mantido e caminho externo vira /conta', () => {
    expect(safeNext('/checkout')).toBe('/checkout');
    expect(safeNext('https://fora.example/checkout')).toBe('/conta');
  });

  it('contas de demonstração continuam na prévia', () => {
    expect(getState().users.some((u) => u.email === 'cliente@demo.bossa.local')).toBe(true);
  });
});
