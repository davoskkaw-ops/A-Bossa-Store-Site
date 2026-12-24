// Código do aplicativo autenticador (RFC 6238) e códigos de recuperação.
import { describe, expect, it } from 'vitest';
import { codigoTotp, conferirTotp, deBase32, enderecoOtpauth, gerarSegredo, paraBase32, passoTotp } from '@/lib/auth/totp';
import { conferirCodigoRecuperacao, gerarCodigosRecuperacao, normalizarCodigoRecuperacao } from '@/lib/auth/codigos-recuperacao';

/** Segredo do apêndice B do RFC 6238 para SHA-1. */
const SEGREDO = paraBase32(Buffer.from('12345678901234567890'));

describe('TOTP', () => {
  // O RFC traz códigos de oito dígitos; os de seis são os seis últimos.
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('vetor do RFC 6238 em %i s', (segundos, codigo) => {
    expect(codigoTotp(SEGREDO, segundos * 1000)).toBe(codigo);
  });

  it('segue os vetores de Base32 do RFC 4648 (sem preenchimento) e volta ao original', () => {
    for (const [texto, base32] of [['f', 'MY'], ['fo', 'MZXQ'], ['foo', 'MZXW6'], ['foob', 'MZXW6YQ'], ['fooba', 'MZXW6YTB'], ['foobar', 'MZXW6YTBOI']]) {
      expect(paraBase32(Buffer.from(texto))).toBe(base32);
      expect(deBase32(base32).toString()).toBe(texto);
    }
  });

  it('gera segredos de 20 bytes, diferentes a cada vez', () => {
    const a = gerarSegredo();
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(deBase32(a)).toHaveLength(20);
    expect(gerarSegredo()).not.toBe(a);
  });

  it('aceita o passo atual, o anterior e o seguinte, e recusa os demais', () => {
    const agora = 1_800_000_000_000;
    const passo = passoTotp(agora);
    for (const d of [-1, 0, 1]) {
      expect(conferirTotp(SEGREDO, codigoTotp(SEGREDO, agora + d * 30_000), agora)).toEqual({ ok: true, passo: passo + d });
    }
    for (const d of [-2, 2]) {
      expect(conferirTotp(SEGREDO, codigoTotp(SEGREDO, agora + d * 30_000), agora)).toEqual({ ok: false, repetido: false });
    }
  });

  it('um código já aceito não vale de novo, nem um anterior a ele', () => {
    const agora = 1_800_000_000_000;
    const passo = passoTotp(agora);
    expect(conferirTotp(SEGREDO, codigoTotp(SEGREDO, agora), agora, passo)).toEqual({ ok: false, repetido: true });
    expect(conferirTotp(SEGREDO, codigoTotp(SEGREDO, agora - 30_000), agora, passo)).toEqual({ ok: false, repetido: true });
    expect(conferirTotp(SEGREDO, codigoTotp(SEGREDO, agora + 30_000), agora, passo)).toEqual({ ok: true, passo: passo + 1 });
  });

  it('recusa o que não tem seis dígitos', () => {
    for (const ruim of ['', '12345', '1234567', 'abcdef', '12 456']) {
      expect(conferirTotp(SEGREDO, ruim, 59_000)).toEqual({ ok: false, repetido: false });
    }
  });

  it('monta o endereço lido pelo aplicativo', () => {
    expect(enderecoOtpauth('gestao+loja@bossa.test', 'ABC234')).toBe('otpauth://totp/Bossa:gestao%2Bloja%40bossa.test?secret=ABC234&issuer=Bossa');
  });
});

describe('códigos de recuperação', () => {
  const { codigos, hashes } = gerarCodigosRecuperacao();

  it('são dez, diferentes, e só o hash com sal próprio é guardado', () => {
    expect(new Set(codigos).size).toBe(10);
    expect(new Set(hashes).size).toBe(10);
    expect(codigos.every((c) => /^[A-Z2-7]{5}-[A-Z2-7]{5}$/.test(c))).toBe(true);
    expect(hashes.every((h) => h.startsWith('scrypt$'))).toBe(true);
    expect(codigos.some((c) => hashes.join().includes(normalizarCodigoRecuperacao(c)))).toBe(false);
  });

  it('acha o código digitado em minúsculas, com espaço ou sem hífen', () => {
    expect(conferirCodigoRecuperacao(` ${codigos[3].toLowerCase().replace('-', ' ')} `, hashes)).toBe(3);
    expect(conferirCodigoRecuperacao(codigos[9].replace('-', ''), hashes)).toBe(9);
  });

  it('recusa código desconhecido, vazio ou incompleto', () => {
    for (const ruim of ['AAAAA-AAAAA', '', codigos[0].slice(0, 5)]) expect(conferirCodigoRecuperacao(ruim, hashes)).toBe(-1);
  });
});
