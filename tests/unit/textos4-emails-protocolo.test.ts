import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MODELOS_DE_EMAIL } from '@/components/admin/emails-exemplo';
import { getState, resetState } from '@/lib/data/store';
import type { ModeloDeEmail, Order, TextoDeEmail } from '@/lib/data/types';
import { EMAILS_EDITAVEIS, lerTextoDeEmail } from '@/lib/domain/textos-email';
import { atualizarProtocolo, solicitarTroca } from '@/lib/services/atendimento';
import { operar } from '@/lib/services/textos';

vi.mock('server-only', () => ({}));

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const SKU = 'CAM-LIN-MAR-M';
const TRES = ['protocolo-aprovado', 'protocolo-recusado', 'protocolo-concluido'] as const;
let o: Order;
const caixa = () => getState().orderEmails!.filter((m) => m.kind === 'protocolo');
const ultimo = () => getState().exchanges.at(-1)!;
const pedir = (kind: 'troca' | 'devolucao', motivo = 'Não serviu') => solicitarTroca(getState(), o.customerId, o.id, { kind, sku: SKU, qty: 1, motivo }, AGORA);
const mover = (status: string, texto = '') => atualizarProtocolo(getState(), ultimo().id, { status, texto, voltaram: 0 }, 'Gestão', AGORA);
const gravar = (operacao: string, m: ModeloDeEmail, t: Partial<TextoDeEmail>) => operar(getState(), `email:${m}`, operacao, { ...EMAILS_EDITAVEIS[m].padrao, ...t }, 'Gestão', AGORA);
const erros = (m: ModeloDeEmail, t: Partial<TextoDeEmail>) => {
  const r = lerTextoDeEmail(m, { ...EMAILS_EDITAVEIS[m].padrao, ...t });
  return 'erros' in r ? r.erros : {};
};

beforeEach(() => {
  resetState();
  o = getState().orders.find((x) => x.number === 1042)!;
  Object.assign(o, { fulfillment: 'entregue', refunds: undefined, customerName: 'Ana <i> Lima' });
  o.payment.status = 'aprovado';
  o.items = [{ ...o.items[0], sku: SKU, variantId: SKU, name: 'Camisa de linho', qty: 3 }];
});

describe('modelos de troca e devolução', () => {
  it('os três entram na lista, com os marcadores do protocolo', () => {
    expect(MODELOS_DE_EMAIL.map((m) => m.rotulo)).toEqual(expect.arrayContaining(['Troca ou devolução aprovada', 'Troca ou devolução recusada', 'Troca ou devolução concluída']));
    for (const m of TRES) expect(EMAILS_EDITAVEIS[m].marcadores).toEqual(['nome', 'numero_do_pedido', 'protocolo', 'tipo', 'peca', 'valor_a_devolver']);
  });

  it('a mensagem usa o modelo publicado, preenchido e escapado; o rascunho não vale', () => {
    gravar('salvar', 'protocolo-aprovado', { saudacao: 'Rascunho' });
    pedir('devolucao');
    mover('aprovada', 'Envie até sexta.');
    expect(caixa()[0].html).not.toContain('Rascunho');
    expect(
      gravar('publicar', 'protocolo-aprovado', {
        assunto: '{tipo} do pedido {numero_do_pedido}, protocolo {protocolo}',
        saudacao: 'Tudo certo, {nome}',
        abertura: 'A {tipo} de {peca} foi aceita.\nVamos devolver {valor_a_devolver}.',
      }).ok,
    ).toBe(true);
    pedir('devolucao', 'Mudei de ideia');
    mover('aprovada', 'Envie até sexta.');
    const m = caixa()[1];
    expect(m.subject).toBe(`Devolução do pedido #1042, protocolo ${ultimo().protocolo}`);
    expect(m.text).toContain('Tudo certo, Ana');
    expect(m.text).toMatch(/A devolução de Camisa de linho foi aceita\.\nVamos devolver R\$\s?[\d.,]+\./);
    expect(m.text).toContain('Envie até sexta.');
    expect(m.text).toContain('Valor a devolver:');
  });

  it('na troca, a linha do valor some, e o resto fica', () => {
    gravar('publicar', 'protocolo-aprovado', { abertura: 'A {tipo} foi aceita.\nVamos devolver {valor_a_devolver}.\nAté logo.' });
    pedir('troca');
    mover('aprovada');
    const [m] = caixa();
    expect(m.text).toContain('A troca foi aceita.\nAté logo.');
    expect(m.html).toContain('A troca foi aceita.<br>Até logo.');
    expect(m.text).not.toMatch(/devolver|\{/);
    expect(m.html).not.toMatch(/devolver|valor_a/);
  });

  it('recusada e concluída usam cada uma o seu modelo, com a resposta da equipe e o fechamento', () => {
    gravar('publicar', 'protocolo-recusado', { fechamento: 'Fale com a gente se quiser conversar.' });
    gravar('publicar', 'protocolo-concluido', { saudacao: 'Pronto, {nome}' });
    pedir('troca');
    mover('recusada', 'A peça foi usada.');
    expect(caixa()[0].text).toMatch(/A peça foi usada\.[\s\S]*Fale com a gente se quiser conversar\./);
    pedir('troca');
    mover('aprovada');
    mover('concluida');
    expect(caixa()[2].text).toContain('Pronto, Ana');
  });

  it('o valor a devolver fica numa linha só dele, fora do assunto e da saudação', () => {
    const linha = 'Vamos devolver {valor_a_devolver}.';
    expect(erros('protocolo-aprovado', { assunto: 'Protocolo {protocolo}: {valor_a_devolver}' }).assunto).toMatch(/valor_a_devolver/);
    expect(erros('protocolo-aprovado', { saudacao: linha }).saudacao).toMatch(/valor_a_devolver/);
    expect(erros('protocolo-aprovado', { abertura: linha }).abertura).toMatch(/outra linha/);
    expect(erros('protocolo-aprovado', { abertura: `Oi.\n${linha}`, fechamento: linha })).toEqual({});
    expect(erros('protocolo-aprovado', { assunto: 'Sua troca' }).assunto).toMatch(/\{protocolo\}/);
  });

  it('um dado com chaves ou marcação não vira marcador nem HTML', () => {
    o.items[0].name = '<b>{nome}</b>';
    gravar('publicar', 'protocolo-aprovado', { abertura: 'Sobre {peca}.' });
    pedir('troca');
    mover('aprovada');
    expect(caixa()[0].text).toContain('Sobre <b>{nome}</b>.');
    expect(caixa()[0].html).toContain('Sobre &lt;b&gt;{nome}&lt;/b&gt;.');
  });
});
