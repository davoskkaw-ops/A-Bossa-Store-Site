import { describe, expect, it } from 'vitest';
import { formatBRL, parseBRLToCents, percentOf } from '@/lib/domain/money';
import { isValidCep, isValidCpf, isValidEmail, checkPasswordPolicy } from '@/lib/domain/validation';

describe('dinheiro', () => {
  it('formata centavos em reais no padrão brasileiro', () => {
    expect(formatBRL(18900)).toContain('189,00');
    expect(formatBRL(45000)).toContain('450,00');
  });
  it('converte texto em centavos sem perder precisão', () => {
    expect(parseBRLToCents('189,00')).toBe(18900);
    expect(parseBRLToCents('1.890,50')).toBe(189050);
    expect(parseBRLToCents('R$ 12')).toBe(1200);
    expect(parseBRLToCents('abc')).toBeNull();
    expect(parseBRLToCents('')).toBeNull();
  });
  it('arredonda percentuais para baixo', () => {
    expect(percentOf(18900, 5)).toBe(945);
    expect(percentOf(999, 10)).toBe(99);
  });
});

describe('validação', () => {
  it('valida CPF pelos dígitos verificadores', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('52998224725')).toBe(true);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('529.982.247-26')).toBe(false);
  });
  it('valida CEP e e-mail', () => {
    expect(isValidCep('50050-000')).toBe(true);
    expect(isValidCep('5005')).toBe(false);
    expect(isValidEmail(' Ana@Exemplo.com.br ')).toBe(true);
    expect(isValidEmail('ana@exemplo')).toBe(false);
  });
  it('exige senha com letra e número', () => {
    expect(checkPasswordPolicy('abc').ok).toBe(false);
    expect(checkPasswordPolicy('abcdefgh').ok).toBe(false);
    expect(checkPasswordPolicy('abcdefg1').ok).toBe(true);
  });
});
