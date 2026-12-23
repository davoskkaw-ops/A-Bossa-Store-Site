import { describe, expect, it } from 'vitest';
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
