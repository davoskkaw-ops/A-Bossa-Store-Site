import { beforeEach, describe, expect, it } from 'vitest';
import { MODELOS_DE_EMAIL } from '@/components/admin/emails-exemplo';
import { getState, resetState } from '@/lib/data/store';
import type { ModeloDeEmail, TextoDeEmail } from '@/lib/data/types';
import { EMAILS_EDITAVEIS, lerTextoDeEmail, preencher, textosDeEmail } from '@/lib/domain/textos-email';
import { prepararEmail } from '@/lib/services/emails-pedido';
import { operar } from '@/lib/services/textos';
import { modeloEmailCodigo } from '@/lib/services/verificacao-email';

const T0 = new Date('2026-12-24T12:00:00.000Z');
const publicar = (m: ModeloDeEmail, t: Partial<TextoDeEmail>) => operar(getState(), `email:${m}`, 'publicar', { ...EMAILS_EDITAVEIS[m].padrao, ...t }, 'Gestão', T0);
const erros = (m: ModeloDeEmail, t: Partial<TextoDeEmail>) => {
  const r = lerTextoDeEmail(m, { ...EMAILS_EDITAVEIS[m].padrao, ...t });
  return 'erros' in r ? r.erros : {};
};
const pedido = (n: number) => getState().orders.find((o) => o.number === n)!;

beforeEach(() => {
  resetState();
  getState().orderEmails = [];
});

describe('T5: regras dos modelos', () => {
  it('todos os padrões são válidos e cada modelo da lista tem texto editável', () => {
    for (const m of MODELOS_DE_EMAIL) expect(lerTextoDeEmail(m.chave, EMAILS_EDITAVEIS[m.chave].padrao), m.chave).toEqual({ valor: EMAILS_EDITAVEIS[m.chave].padrao });
    expect(MODELOS_DE_EMAIL.map((m) => m.chave).sort()).toEqual(Object.keys(EMAILS_EDITAVEIS).sort());
  });

  it('marcador desconhecido, chave solta e marcação são recusados com o motivo', () => {
    expect(erros('recebido', { abertura: 'Oi, {cpf}.' }).abertura).toMatch(/\{cpf\}/);
    expect(erros('cadastro', { abertura: 'Oi, {numero_do_pedido}.' }).abertura).toMatch(/\{numero_do_pedido\}/);
    expect(erros('recebido', { abertura: 'Oi, {nome.' }).abertura).toMatch(/chaves/);
    expect(erros('recebido', { fechamento: '<b>oi</b>' }).fechamento).toMatch(/texto simples/);
  });

  it('assunto, saudação e abertura são obrigatórios, e o número do pedido fica no assunto', () => {
    expect(Object.keys(erros('envio', { assunto: '', saudacao: '', abertura: '', fechamento: '' }))).toEqual(['assunto', 'saudacao', 'abertura']);
    expect(erros('envio', { assunto: 'Seu pedido saiu' }).assunto).toMatch(/\{numero_do_pedido\}/);
    expect(erros('cadastro', { assunto: 'Seu código' })).toEqual({});
  });

  it('preencher troca só os marcadores conhecidos', () => {
    expect(preencher('{nome}, pedido {numero_do_pedido} {x}', { nome: 'Ana', numero_do_pedido: '#10' })).toBe('Ana, pedido #10 {x}');
    expect(preencher('{nome}', { nome: '{total}', total: 'R$ 1' })).toBe('{total}');
  });
});

describe('T5: mensagens dos pedidos', () => {
  it('a mensagem nova sai com o texto publicado, preenchido e escapado; a já preparada não muda', () => {
    const s = getState();
    const o = pedido(1042);
    o.customerName = '<b>Ana</b> Lima';
    prepararEmail(s, o, 'pedido_recebido', T0);
    const antes = structuredClone(s.orderEmails![0]);
    expect(publicar('recebido', { assunto: 'Pedido {numero_do_pedido} guardado', saudacao: 'Oi, {nome}', abertura: 'Total de {total}.\nObrigada.', fechamento: 'Até já & volte sempre.' }).ok).toBe(true);
    expect(s.orderEmails![0]).toEqual(antes);
    s.orderEmails = [];
    prepararEmail(s, o, 'pedido_recebido', T0);
    const [m] = s.orderEmails!;
    expect(m.subject).toBe('Pedido #1042 guardado');
    expect(m.html).toContain('Oi, &lt;b&gt;Ana&lt;/b&gt;');
    expect(m.html).not.toContain('<b>Ana');
    expect(m.html).toContain('Até já &amp; volte sempre.');
    expect(m.text).toMatch(/Oi, <b>Ana<\/b>[\s\S]*Total de R\$[\s\S]*Até já & volte sempre\./);
  });

  it('rascunho não vale para mensagem nova', () => {
    const s = getState();
    operar(s, 'email:recebido', 'salvar', { ...EMAILS_EDITAVEIS.recebido.padrao, saudacao: 'Rascunho' }, 'Gestão', T0);
    prepararEmail(s, pedido(1042), 'pedido_recebido', T0);
    expect(s.orderEmails![0].html).toContain('Recebemos seu pedido');
  });

  it('volume e pagamento em conferência mantêm a frase automática, com o fechamento publicado', () => {
    const s = getState();
    const o = pedido(1042);
    publicar('envio', { assunto: 'Saiu {numero_do_pedido}', abertura: 'Tudo a caminho.', fechamento: 'Um abraço.' });
    publicar('pagamento', { abertura: 'Vamos separar já.', fechamento: 'Um abraço.' });
    o.packages = [1, 2].map((numero) => ({ ...structuredClone(o.packing), id: `vol-${numero}`, numero, skus: [o.items[0].sku], trackingCode: `AB${numero}` })) as typeof o.packages;
    prepararEmail(s, o, 'envio', T0, { volume: o.packages![0] });
    prepararEmail(s, { ...o, reconciliationNeeded: true }, 'pagamento_confirmado', T0);
    const [volume, conferencia] = s.orderEmails!;
    expect(volume.subject).toBe('Volume 1 de 2 do pedido #1042 enviado');
    expect(volume.text).toMatch(/Este é o volume 1\.[\s\S]*Um abraço\./);
    expect(conferencia.text).toMatch(/conferindo o pedido[\s\S]*Um abraço\./);
    expect(conferencia.text).not.toContain('Vamos separar já.');
  });

  it('e-mail do código: textos editáveis entram, código e aviso de segurança continuam', () => {
    expect(publicar('cadastro', { saudacao: 'Falta pouco', abertura: 'Digite o código em até {validade_do_codigo}.', fechamento: 'Até já.' }).ok).toBe(true);
    const m = modeloEmailCodigo('482619', 'cadastro', textosDeEmail(getState()).cadastro);
    for (const t of ['Falta pouco', 'Digite o código em até 10 minutos.', '482 619', 'Não compartilhe este código.', 'Se você não solicitou este cadastro, ignore este', 'Até já.']) expect(m.html).toContain(t);
    expect(m.texto).toMatch(/Falta pouco[\s\S]*Não compartilhe este código\.[\s\S]*Até já\./);
  });

  it('com o texto padrão, cada modelo é idêntico ao de antes da edição', () => {
    for (const m of MODELOS_DE_EMAIL) expect(m.gerar(EMAILS_EDITAVEIS[m.chave].padrao), m.chave).toEqual(m.gerar());
  });
});
