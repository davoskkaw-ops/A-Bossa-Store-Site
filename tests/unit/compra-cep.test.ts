import { describe, expect, it, vi } from 'vitest';
import { camposDoCep, mensagemDoCep } from '@/components/store/busca-cep';
import { validateEndereco } from '@/components/store/checkout-rules';
import { consultarCep, servicoDeCep } from '@/lib/integrations/cep';

vi.mock('@/app/actions/cep', () => ({ buscarEnderecoPorCepAction: vi.fn() }));

const env = (valor?: string) => ({ NODE_ENV: 'test', BOSSA_CEP_SERVICO: valor }) as unknown as NodeJS.ProcessEnv;
const responde = (corpo: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(corpo), { status })) as unknown as typeof fetch;
const RUA = { cep: '50030-230', logradouro: 'Rua X', bairro: 'Recife', localidade: 'Recife', uf: 'PE' };

describe('consulta de CEP', () => {
  it('ViaCEP é o padrão; valor desconhecido desliga', () => {
    expect(servicoDeCep(env())).toBe('viacep');
    expect(servicoDeCep(env('teste'))).toBe('teste');
    expect(servicoDeCep(env('outro'))).toBe('desligado');
  });

  it('resposta válida vira endereço, e a consulta leva só o CEP', async () => {
    const f = responde(RUA);
    expect(await consultarCep('50030-230', env(), f)).toEqual({ status: 'ok', endereco: { street: 'Rua X', district: 'Recife', city: 'Recife', uf: 'PE' } });
    const [url, init] = vi.mocked(f).mock.calls[0];
    expect(url).toBe('https://viacep.com.br/ws/50030230/json/');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('CEP inexistente e serviço fora do ar são casos diferentes', async () => {
    expect(await consultarCep('50030230', env(), responde({ erro: true }))).toEqual({ status: 'nao_encontrado' });
    expect(await consultarCep('50030230', env(), responde({ erro: 'true' }))).toEqual({ status: 'nao_encontrado' });
    expect(await consultarCep('50030230', env(), responde({}, 503))).toEqual({ status: 'indisponivel' });
    const demora = (async () => { throw new DOMException('tempo', 'TimeoutError'); }) as unknown as typeof fetch;
    expect(await consultarCep('50030230', env(), demora)).toEqual({ status: 'indisponivel' });
  });

  it('resposta fora do formato não é usada', async () => {
    for (const corpo of [null, 'texto', {}, { ...RUA, cep: '01310-100' }, { ...RUA, localidade: '' }, { ...RUA, uf: 'P1' }]) {
      expect(await consultarCep('50030230', env(), responde(corpo))).toEqual({ status: 'indisponivel' });
    }
  });

  it('teste e desligado nunca usam a rede', async () => {
    const f = responde(RUA);
    expect(await consultarCep('50030230', env('teste'), f)).toMatchObject({ status: 'ok', teste: true });
    expect(await consultarCep('52999999', env('teste'), f)).toEqual({ status: 'nao_encontrado' });
    expect(await consultarCep('50030230', env('desligado'), f)).toEqual({ status: 'desligado' });
    expect(f).not.toHaveBeenCalled();
  });

  it('cada resultado tem a própria mensagem', () => {
    const endereco = { street: 'Rua X', district: 'B', city: 'C', uf: 'PE' };
    const mensagens = [
      mensagemDoCep({ status: 'ok', endereco }),
      mensagemDoCep({ status: 'ok', endereco: { ...endereco, street: '' } }),
      mensagemDoCep({ status: 'nao_encontrado' }),
      mensagemDoCep({ status: 'indisponivel' }),
    ];
    expect(new Set(mensagens).size).toBe(4);
    expect(mensagemDoCep({ status: 'desligado' })).toBe('');
  });
});

describe('campos preenchidos pelo CEP', () => {
  const nada = { street: '', district: '', city: '', uf: '' };
  const um = { street: 'Rua Um', district: 'Centro', city: 'Recife', uf: 'PE' };
  const dois = { street: 'Rua Dois', district: 'Boa Vista', city: 'Olinda', uf: 'PE' };

  it('preenche os vazios e respeita o que já estava digitado', () => {
    expect(camposDoCep(nada, nada, um, false)).toEqual(um);
    expect(camposDoCep({ ...nada, street: 'Minha rua' }, nada, um, false)).toEqual({ district: 'Centro', city: 'Recife', uf: 'PE' });
  });

  it('outro CEP troca o endereço do anterior', () => {
    expect(camposDoCep(um, um, dois, true)).toEqual({ street: 'Rua Dois', district: 'Boa Vista', city: 'Olinda' });
    expect(camposDoCep(um, nada, dois, true)).toEqual({ street: 'Rua Dois', district: 'Boa Vista', city: 'Olinda' });
  });

  it('CEP geral ou não encontrado tira só o que a consulta anterior escreveu', () => {
    expect(camposDoCep(um, um, { ...nada, city: 'Recife', uf: 'PE' }, true)).toEqual({ street: '', district: '' });
    expect(camposDoCep({ ...um, street: 'Rua editada' }, um, null, true)).toEqual({ district: '', city: '', uf: '' });
  });
});

it('campos vazios do endereço têm frases corretas', () => {
  expect(validateEndereco({ cep: '', street: '', number: '', district: '', city: '', uf: '' })).toEqual({
    cep: 'Informe um CEP com 8 números.',
    street: 'Informe a rua, avenida ou logradouro.',
    number: 'Informe o número ou s/n.',
    district: 'Informe o bairro.',
    city: 'Informe a cidade.',
    uf: 'Escolha a UF.',
  });
});
