import { beforeEach, describe, expect, it } from 'vitest';
import { read, write } from '@/lib/data/repository';
import { getState, resetState } from '@/lib/data/store';
import { AVISOS_PADRAO } from '@/lib/domain/textos-padrao';
import { EMAILS_EDITAVEIS } from '@/lib/domain/textos-email';
import { ajustarEstoque } from '@/lib/services/admin-catalog';
import { avisosPedidosPor, listarAvisos, MAX_AVISOS_PENDENTES, pedidosDoAviso, pedirAvisoReposicao, prepararAvisosDeReposicao } from '@/lib/services/reposicao';
import { operar } from '@/lib/services/textos';

const T0 = new Date('2026-12-24T12:00:00.000Z');
const depois = (min: number) => new Date(T0.getTime() + min * 60_000);
const SKU = 'CAM-LIN-MAR-GG';
const PECA = 'p-camisa-linho';
const variante = (sku = SKU) => getState().products.flatMap((p) => p.variants).find((v) => v.sku === sku)!;
const repor = (delta: number) => ({ productId: PECA, sku: SKU, tipo: 'entrada' as const, delta, motivo: 'Reposição do fornecedor' });
const pedir = (email = 'ana@exemplo.com', sku = SKU, productId = PECA, quando = T0, frase?: string) =>
  pedirAvisoReposicao(getState(), { productId, sku, email, autorizado: true, frase }, quando);

beforeEach(() => {
  resetState();
  const s = getState();
  s.products = structuredClone(s.products);
  s.restockRequests = [];
  delete s.restockEmails;
  delete s.textos;
});

describe('T6: limite de pedidos por e-mail', () => {
  const esgotar = (n: number) => {
    const s = getState();
    const todas = s.products.filter((p) => p.status === 'publicado').flatMap((p) => p.variants.map((v) => ({ v, productId: p.id }))).slice(0, n);
    for (const { v } of todas) v.stock = v.reserved;
    return todas;
  };

  it('aceita até 20 pedidos em espera; o 21º é recusado com o motivo, e repetir um pedido continua valendo', () => {
    const lista = esgotar(MAX_AVISOS_PENDENTES + 1);
    expect(MAX_AVISOS_PENDENTES).toBe(20);
    expect(lista).toHaveLength(21);
    for (const { v, productId } of lista.slice(0, 20)) expect(pedir('ana@exemplo.com', v.sku, productId).ok).toBe(true);
    const ultima = lista[20];
    expect(pedir('ANA@exemplo.com', ultima.v.sku, ultima.productId)).toEqual({ ok: false, campo: 'email', erro: expect.stringMatching(/^Você já pediu aviso para 20 peças/) });
    expect(getState().restockRequests).toHaveLength(20);
    expect(pedir('ana@exemplo.com', lista[0].v.sku, lista[0].productId).ok).toBe(true);
    expect(pedir('bia@exemplo.com', ultima.v.sku, ultima.productId).ok).toBe(true);
  });

  it('pedido já atendido libera lugar', () => {
    const lista = esgotar(21);
    for (const { v, productId } of lista.slice(0, 20)) pedir('ana@exemplo.com', v.sku, productId);
    lista[0].v.stock = lista[0].v.reserved + 1;
    prepararAvisosDeReposicao(getState(), depois(1));
    expect(pedir('ana@exemplo.com', lista[20].v.sku, lista[20].productId).ok).toBe(true);
  });
});

describe('T6: e-mail "Sua peça voltou"', () => {
  it('fica pronto quando a gestão repõe, uma vez por pedido, com a situação de não enviado', async () => {
    pedir('ana@exemplo.com');
    pedir('bia@exemplo.com');
    await write((s) => ajustarEstoque(s, repor(3), 'Gestão', depois(1)));
    const s = getState();
    expect(s.restockEmails).toHaveLength(2);
    expect(s.restockEmails![0]).toMatchObject({ to: 'ana@exemplo.com', variantId: SKU, status: 'nao_enviada' });
    expect(s.restockEmails![0].subject).toContain('Camisa');
    expect(s.restockEmails![0].text).toMatch(/Marfim · GG/);
    expect(s.restockRequests!.every((r) => r.emailPreparedAt)).toBe(true);
    await read(() => 0);
    variante().stock = variante().reserved;
    await write(() => 0);
    await write((st) => ajustarEstoque(st, repor(2), 'Gestão', depois(2)));
    expect(getState().restockEmails).toHaveLength(2);
  });

  it('sem estoque disponível ou com a peça fora da loja, nada é preparado', () => {
    const s = getState();
    pedir();
    prepararAvisosDeReposicao(s, T0);
    variante().stock = 2;
    variante().reserved = 2;
    prepararAvisosDeReposicao(s, T0);
    expect(s.restockEmails ?? []).toHaveLength(0);
    variante().reserved = 0;
    const p = s.products.find((x) => x.id === PECA)!;
    p.status = 'arquivado';
    prepararAvisosDeReposicao(s, T0);
    expect(s.restockEmails ?? []).toHaveLength(0);
    p.status = 'publicado';
    prepararAvisosDeReposicao(s, T0);
    expect(s.restockEmails).toHaveLength(1);
  });

  it('depois do e-mail preparado, a mesma pessoa pode pedir de novo', () => {
    pedir();
    variante().stock = 1;
    prepararAvisosDeReposicao(getState(), T0);
    expect(avisosPedidosPor(getState(), 'ana@exemplo.com', PECA)).toEqual([]);
    variante().stock = variante().reserved = 0;
    expect(pedir('ana@exemplo.com', SKU, PECA, depois(10)).ok).toBe(true);
    expect(getState().restockRequests).toHaveLength(2);
    variante().stock = 1;
    prepararAvisosDeReposicao(getState(), depois(11));
    expect(getState().restockEmails).toHaveLength(2);
  });

  it('usa o modelo publicado, com os marcadores da peça', () => {
    const s = getState();
    const padrao = EMAILS_EDITAVEIS.reposicao.padrao;
    expect(operar(s, 'email:reposicao', 'publicar', { ...padrao, assunto: 'Chegou' }, 'Gestão', T0)).toMatchObject({ ok: false, erros: { assunto: expect.stringMatching(/\{peca\}/) } });
    expect(operar(s, 'email:reposicao', 'publicar', { ...padrao, assunto: 'Chegou: {peca}', abertura: 'A opção {opcao} voltou.' }, 'Gestão', T0).ok).toBe(true);
    pedir();
    variante().stock = 1;
    prepararAvisosDeReposicao(s, T0);
    expect(s.restockEmails![0].subject).toMatch(/^Chegou: Camisa/);
    expect(s.restockEmails![0].html).toContain('A opção Marfim · GG voltou.');
  });
});

describe('T6: frase de autorização', () => {
  it('o pedido guarda a frase publicada; se ela mudou com a página aberta, a pessoa lê a nova antes', () => {
    const s = getState();
    pedir('ana@exemplo.com', SKU, PECA, T0, AVISOS_PADRAO.autorizacao);
    operar(s, 'avisos', 'publicar', { ...AVISOS_PADRAO, autorizacao: 'Pode me avisar por e-mail.' }, 'Gestão', T0);
    expect(pedir('bia@exemplo.com', SKU, PECA, T0, AVISOS_PADRAO.autorizacao)).toMatchObject({ ok: false, campo: 'autorizacao', frase: 'Pode me avisar por e-mail.' });
    expect(pedir('bia@exemplo.com', SKU, PECA, T0, 'Pode me avisar por e-mail.').ok).toBe(true);
    expect(s.restockRequests!.map((r) => r.authorization)).toEqual([AVISOS_PADRAO.autorizacao, 'Pode me avisar por e-mail.']);
  });
});

describe('T6: lista da gestão', () => {
  it('junta por opção e situação, sem e-mails na lista; os e-mails saem só ao abrir a linha', () => {
    const s = getState();
    pedir('ana@exemplo.com', SKU, PECA, T0);
    pedir('bia@exemplo.com', SKU, PECA, depois(60));
    const r = listarAvisos(s, { q: '', situacao: 'todas', pagina: 1 });
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0]).toMatchObject({ opcao: 'Marfim, GG', pedidos: 2, primeiro: T0.toISOString(), ultimo: depois(60).toISOString(), situacao: 'aguardando' });
    expect(JSON.stringify(r)).not.toContain('@');
    expect(pedidosDoAviso(s, r.itens[0].chave).map((p) => p.email)).toEqual(['bia@exemplo.com', 'ana@exemplo.com']);
    expect(pedidosDoAviso(s, 'nada')).toEqual([]);
    variante().stock = 1;
    prepararAvisosDeReposicao(s, depois(61));
    variante().stock = 0;
    pedir('ana@exemplo.com', SKU, PECA, depois(90));
    expect(listarAvisos(s, { q: 'camisa', situacao: 'todas', pagina: 1 }).contagens).toEqual({ todas: 2, aguardando: 1, preparado: 1 });
    expect(listarAvisos(s, { q: '', situacao: 'preparado', pagina: 1 }).itens.map((i) => i.pedidos)).toEqual([2]);
    expect(listarAvisos(s, { q: 'relógio', situacao: 'todas', pagina: 1 }).total).toBe(0);
  });
});
