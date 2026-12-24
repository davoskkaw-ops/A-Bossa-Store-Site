import { beforeEach, describe, expect, it } from 'vitest';
import type { AuditEntry } from '@/lib/data/types';
import { getState, resetState } from '@/lib/data/store';
import { historicoRecente } from '@/lib/services/historico';

const mostrar = (text: string, actor = 'Gestão', area: AuditEntry['area'] = 'config') => {
  const s = getState();
  s.audit.push({ at: '2026-12-24T12:00:00.000Z', actor, area, text });
  const gravado = structuredClone(s.audit);
  const [ultima] = historicoRecente(s, 1);
  expect(s.audit).toEqual(gravado);
  return ultima;
};

beforeEach(() => resetState());

describe('T8: histórico de Configurações mostra nomes, e não códigos internos', () => {
  it('produto, look e campanha pelo nome', () => {
    expect(mostrar('Produto p-camisa-linho: editado (Camisa de linho, Publicado). ##v={"id":"x"}').text).toBe('Produto Camisa de linho: editado (Camisa de linho, Publicado).');
    const look = getState().looks.find((l) => l.id === 'look-linho')!;
    expect(mostrar('Look look-linho: rascunho descartado.').text).toBe(`Look ${look.title}: rascunho descartado.`);
    expect(mostrar('Campanha camp-linho-google: verba recusada por Ana. Motivo: caro').text).toBe('Campanha Camisa de linho · pesquisa: verba recusada por Ana. Motivo: caro');
    expect(mostrar('Campanha camp-linho-google pausada por Ana.').text).toBe('Campanha Camisa de linho · pesquisa pausada por Ana.');
  });

  it('peça do estúdio pelo nome do produto e pelo formato, também no motivo de rejeição', () => {
    expect(mostrar('Peça job-camisa-1 rejeitada por Ana. Motivo: Legenda job-longa demais').text).toBe('Peça de Camisa de linho (Vídeo vertical) rejeitada por Ana. Motivo: Legenda job-longa demais');
    expect(mostrar('Peça job-camisa-1, versão 1, aprovada por Ana.').text).toBe('Peça de Camisa de linho (Vídeo vertical), versão 1, aprovada por Ana.');
    expect(mostrar('Agendamento da peça job-camisa-1 cancelado por Ana.').text).toBe('Agendamento da peça de Camisa de linho (Vídeo vertical) cancelado por Ana.');
    expect(mostrar('Publicação da peça job-camisa-1 não realizada: sem conta').text).toBe('Publicação da peça de Camisa de linho (Vídeo vertical) não realizada: sem conta');
    expect(mostrar('Tarefa job-camisa-1 criada para Camisa de linho (origem: produto).').text).toBe('Tarefa criada para Camisa de linho (origem: produto).');
  });

  it('estoque pela peça e pela opção', () => {
    const v = getState().products.find((p) => p.id === 'p-camisa-linho')!.variants.find((x) => x.sku === 'CAM-LIN-MAR-GG')!;
    const nome = `Camisa de linho, ${v.color}, ${v.size}`;
    expect(mostrar(`${v.sku}: ajuste +2 (0 → 2). Motivo: chegou. Responsável: Ana.`).text).toBe(`${nome}: ajuste +2 (0 → 2). Motivo: chegou. Responsável: Ana.`);
    expect(mostrar(`Lote ${v.sku}: ajuste +2 (0 → 2).`).text).toBe(`Estoque em lote de ${nome}: ajuste +2 (0 → 2).`);
    expect(mostrar(`Estoque ${v.sku}: ajuste (0 → 2).`).text).toBe(`Estoque de ${nome}: ajuste (0 → 2).`);
  });

  it('atendimento pelo protocolo, cliente pelo nome e valores em reais', () => {
    const s = getState();
    s.messages.push({ id: 'msg-1', protocolo: 'ATE-261224-AB12', userId: 'u-cliente-demo' } as (typeof s.messages)[number]);
    expect(mostrar('Resposta ao atendimento msg-1.').text).toBe('Resposta ao atendimento ATE-261224-AB12.');
    expect(mostrar('Preferências de comunicação alteradas.', 'cliente:u-cliente-demo').actor).toBe('Cliente demonstração');
    expect(mostrar('Preferências de comunicação alteradas.', 'cliente:u-sumiu').actor).toBe('Cliente');
    expect(mostrar('Lançamento financeiro: custo fixo Aluguel, 120000 centavos em 2026-06-01.').text.replace(/\s/g, ' ')).toBe('Lançamento financeiro: custo fixo Aluguel, R$ 1.200,00 em 01/06/2026.');
  });

  it('o que foi apagado aparece como removido, e o resto não muda', () => {
    expect(mostrar('Produto p-sumiu: rascunho apagado (Saia).').text).toBe('Produto removido: rascunho apagado (Saia).');
    expect(mostrar('Look look-sumiu: publicado (Verão).').text).toBe('Look removido: publicado (Verão).');
    expect(mostrar('Campanha camp-sumiu ativada por Ana.').text).toBe('Campanha removida ativada por Ana.');
    expect(mostrar('Peça job-sumiu publicada por Ana.').text).toBe('Peça removida publicada por Ana.');
    expect(mostrar('Publicação da peça job-sumiu não realizada: sem conta').text).toBe('Publicação da peça removida não realizada: sem conta');
    for (const t of ['Pedido #1042: enviado. Motivo: Produto p-camisa-linho trocado', 'Cupom BOAS10: criado (ativo).', 'SKU-ANTIGO: ajuste +1 (0 → 1).', 'E-mail Envio: publicado. Mudou: assunto.']) expect(mostrar(t).text).toBe(t);
  });
});
