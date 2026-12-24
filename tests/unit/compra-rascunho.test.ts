import { describe, expect, it } from 'vitest';
import { comCepDaSacola, ENDERECO_VAZIO, lerDadosDraft, type DadosDraft } from '@/components/store/checkout-draft';

const novo = { cep: '50030-230', street: 'Rua do Bom Jesus', number: '125', complement: 'Sala 3', district: 'Recife', city: 'Recife', uf: 'PE' };
const base: DadosDraft = { step: 3, name: 'Ana Souza', phone: '(81) 98888-7777', choice: 'novo', novo, saveNew: true, retirada: false, method: 'cartao', parcelas: 1 };
const ler = (d: object, dono = 'u1', enderecos: { id: string }[] = []) => lerDadosDraft(JSON.stringify({ ...d, dono: 'u1' }), dono, enderecos, false);

describe('rascunho do checkout', () => {
  it('devolve tudo o que foi preenchido, com a etapa', () => {
    expect(ler(base)).toEqual({ ...base, cupom: undefined });
  });

  it('ignora o rascunho de outra conta e conteúdo inválido', () => {
    expect(ler(base, 'u2')).toBeNull();
    expect(lerDadosDraft('{quebrado', 'u1', [], false)).toBeNull();
    expect(lerDadosDraft('null', 'u1', [], false)).toBeNull();
    expect(lerDadosDraft(null, 'u1', [], false)).toBeNull();
  });

  it('volta à primeira etapa que ainda tem algo a preencher', () => {
    expect(ler({ ...base, phone: '' })!.step).toBe(1);
    expect(ler({ ...base, novo: { ...novo, city: '' } })!.step).toBe(2);
    expect(ler({ ...base, choice: 'end-1' }, 'u1', [{ id: 'end-1' }])).toMatchObject({ step: 3, choice: 'end-1' });
    expect(ler({ ...base, choice: 'end-apagado', novo: ENDERECO_VAZIO })).toMatchObject({ step: 2, choice: 'novo' });
  });

  it('não repassa campos desconhecidos', () => {
    expect(ler({ ...base, cartao: '4111', novo: { ...novo, extra: 'x' } })).toEqual({ ...base, cupom: undefined });
  });

  it('CEP trocado na sacola vale mais que o endereço do rascunho', () => {
    expect(comCepDaSacola(base, '50030-230', [])).toBe(base);
    expect(comCepDaSacola(base, '', [])).toBe(base);
    expect(comCepDaSacola(base, '50050-000', [])).toMatchObject({ step: 2, choice: 'novo', novo: { ...ENDERECO_VAZIO, cep: '50050-000' } });
    expect(comCepDaSacola(base, '50050-000', [{ id: 'casa', cep: '50050000' }])).toMatchObject({ step: 3, choice: 'casa' });
  });
});
