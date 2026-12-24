import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import { isValidEmail } from '@/lib/domain/validation';
import { pedirAvisoReposicao } from '@/lib/services/reposicao';

const comTamanho = (n: number) => `${'a'.repeat(n - '@exemplo.com'.length)}@exemplo.com`;

describe('formato de e-mail, uma regra só para a loja', () => {
  it.each([
    'ana@exemplo.com',
    ' Ana@Exemplo.com.br ',
    'ana+bossa@exemplo.com.br',
    "ana.d'avila_1-2@loja.recife.exemplo.com.br",
    'ana@minha-loja.com',
    'a@b.co',
    'ana@123.com',
    'ana@ação.com.br',
    comTamanho(254),
  ])('aceita %s', (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each([
    '',
    'ana',
    '@exemplo.com',
    'ana@',
    'ana@exemplo',
    'ana@.com',
    'ana@exemplo..com',
    'ana@.exemplo.com',
    'ana@exemplo.com.',
    'ana@exemplo.c',
    'ana@exemplo.c1',
    'ana@-exemplo.com',
    'ana@exemplo-.com',
    'ana@exem_plo.com',
    'ana@@exemplo.com',
    'ana@exemplo@com.br',
    'ana silva@exemplo.com',
    'ana@exem plo.com',
    '<x>@"q.com',
    'ana@"q.com',
    '<ana>@exemplo.com',
    'ana@exemplo.com,outro@exemplo.com',
    'ana,lia@exemplo.com',
    comTamanho(255),
  ])('recusa %s', (email) => {
    expect(isValidEmail(email)).toBe(false);
  });

  it('endereço enorme e malformado é recusado sem demora', () => {
    const antes = performance.now();
    expect(isValidEmail(`a@${'a-'.repeat(200_000)}`)).toBe(false);
    expect(performance.now() - antes).toBeLessThan(200);
  });

  it('o aviso de reposição recusa os dois casos do conferente e não guarda nada', () => {
    const s = structuredClone(createSeedState());
    for (const email of ['ana@exemplo..com', '<x>@"q.com']) {
      expect(pedirAvisoReposicao(s, { productId: 'p-camisa-linho', sku: 'CAM-LIN-MAR-GG', email, autorizado: true }, new Date())).toEqual({
        ok: false,
        campo: 'email',
        erro: 'Informe um e-mail válido, como nome@exemplo.com.',
      });
    }
    expect(s.restockRequests ?? []).toHaveLength(0);
  });
});
