// Mensagens preparadas e históricos dos textos em páginas de dez, sem esconder o que é antigo.
import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { paginar } from '@/lib/domain/paginacao';
import { caixaDeSaida, POR_PAGINA } from '@/lib/services/caixa-de-saida';
import { AVISOS, operar, situacaoDe } from '@/lib/services/textos';

const em = (minuto: number) => new Date(Date.UTC(2026, 11, 24, 10, minuto)).toISOString();
const corpo = { subject: 'Assunto', html: '<p>corpo</p>', text: 'corpo', status: 'nao_enviada' as const, to: 'ana@exemplo.com' };

/** 21 mensagens de pedido e 4 de reposição, em minutos alternados. */
function comMensagens(): StoreState {
  const s = structuredClone(createSeedState());
  const [pedido] = s.orders;
  const [peca] = s.products;
  s.orderEmails = Array.from({ length: 21 }, (_, i) => ({ ...corpo, id: `m-${i}`, kind: 'envio' as const, orderId: pedido.id, createdAt: em(i * 2) }));
  s.restockEmails = Array.from({ length: 4 }, (_, i) => ({ ...corpo, requestId: `r-${i}`, productId: peca.id, variantId: peca.variants[0].sku, createdAt: em(i * 2 + 1) }));
  return s;
}

describe('mensagens preparadas', () => {
  it('dez por página, da mais recente à mais antiga, sem repetir nem perder', () => {
    const s = comMensagens();
    const paginas = [1, 2, 3].map((pagina) => caixaDeSaida(s, { pagina }).lista);
    expect(paginas.map((p) => p.itens.length)).toEqual([POR_PAGINA, POR_PAGINA, 5]);
    expect(paginas[0]).toMatchObject({ total: 25, pagina: 1, paginas: 3 });
    const todas = paginas.flatMap((p) => p.itens);
    expect(new Set(todas.map((m) => m.id)).size).toBe(25);
    expect(todas.map((m) => m.createdAt)).toEqual(todas.map((m) => m.createdAt).sort().reverse());
  });

  it('a lista não leva o corpo das mensagens; só a aberta traz', () => {
    const { lista, aberta } = caixaDeSaida(comMensagens(), { mensagem: 'r-0' });
    expect(JSON.stringify(lista)).not.toContain('corpo');
    expect(aberta).toMatchObject({ id: 'r-0', html: '<p>corpo</p>' });
    expect(aberta?.origem.rotulo).toMatch(/^aviso de reposição de /);
  });

  it('mensagem aberta por um atalho, sem página no endereço, abre a página em que ela está', () => {
    const s = comMensagens();
    const { lista } = caixaDeSaida(s, { mensagem: 'm-0' });
    expect(lista.pagina).toBe(3);
    expect(lista.itens.some((m) => m.id === 'm-0')).toBe(true);
    expect(caixaDeSaida(s, { mensagem: 'm-0', pagina: 1 }).lista.pagina).toBe(1);
  });

  it('página fora do intervalo cai na mais próxima, e a caixa vazia tem uma página', () => {
    const s = comMensagens();
    expect(caixaDeSaida(s, { pagina: 99 }).lista.pagina).toBe(3);
    expect(caixaDeSaida(s, { pagina: Number('x') }).lista.pagina).toBe(1);
    s.orderEmails = [];
    delete s.restockEmails;
    expect(caixaDeSaida(s, { mensagem: 'm-0' })).toMatchObject({ aberta: undefined, lista: { total: 0, paginas: 1, itens: [] } });
  });
});

describe('histórico de um texto', () => {
  it('guarda todas as alterações, e não só as dez últimas', () => {
    const s = structuredClone(createSeedState());
    for (let i = 1; i <= 23; i++) {
      const aberta = situacaoDe(s, AVISOS).versao;
      expect(operar(s, 'avisos', 'salvar', { ...AVISOS.padrao, confirmacao: `Aviso ${i}.` }, 'Ana', new Date(em(i)), aberta).ok).toBe(true);
    }
    const { historico } = situacaoDe(s, AVISOS);
    expect(historico).toHaveLength(23);
    expect(paginar(historico, 3, POR_PAGINA).itens.map((e) => e.at)).toEqual([em(3), em(2), em(1)]);
  });
});
