import { describe, expect, it } from 'vitest';
import { interpretarAjuste, type Rascunho } from '@/components/studio/ajuste';

const base: Rascunho = {
  legenda: 'Camisa de linho em marfim. Conheça a nova coleção.',
  texto: '',
  capa: '',
  duracao: '15',
  cenas: 'Gola\nManga\nBarra',
  formato: 'video_vertical',
  canais: ['instagram', 'tiktok'],
  imagem: 'i-1',
};

describe('ajuste por texto do editor', () => {
  it('muda a duração sem tocar no rascunho original', () => {
    const r = interpretarAjuste('encurte para 10 segundos e mantenha o produto centralizado', base);
    expect(r.rascunho.duracao).toBe('10');
    expect(r.mudancas).toHaveLength(1);
    expect(base.duracao).toBe('15');
  });

  it('recusa duração fora do limite e duração em post', () => {
    expect(interpretarAjuste('200 segundos', base).mudancas).toEqual([]);
    expect(interpretarAjuste('10 segundos', { ...base, formato: 'post' }).aviso).toMatch(/vídeo/);
  });

  it('retira cena, muda a cena inicial e avisa quando a cena não existe', () => {
    expect(interpretarAjuste('retire a cena 2', base).rascunho.cenas).toBe('Gola\nBarra');
    expect(interpretarAjuste('comece pela cena 3', base).rascunho.cenas).toBe('Barra\nGola\nManga');
    expect(interpretarAjuste('retire a cena 9', base).aviso).toMatch(/cena 9/);
  });

  it('inclui e retira canais, sem deixar a peça sem canal', () => {
    expect(interpretarAjuste('retire o TikTok', base).rascunho.canais).toEqual(['instagram']);
    expect(interpretarAjuste('inclua Meta Ads', base).rascunho.canais).toContain('meta_ads');
    expect(interpretarAjuste('retire o Instagram', { ...base, canais: ['instagram'] }).mudancas).toEqual([]);
  });

  it('troca a legenda pelo texto escrito, sem ler comandos dentro dele', () => {
    const r = interpretarAjuste('Legenda: Linho para 10 segundos de sol', base);
    expect(r.rascunho.legenda).toBe('Linho para 10 segundos de sol');
    expect(r.rascunho.duracao).toBe('15');
  });

  it('diz que não entendeu em vez de fingir que mudou', () => {
    const r = interpretarAjuste('deixe mais bonito', base);
    expect(r.rascunho).toEqual(base);
    expect(r.aviso).toMatch(/Não entendi/);
  });

  it('aplica o que entendeu e diz o que ficou de fora', () => {
    const r = interpretarAjuste('encurte para 10 segundos e deixe mais bonito', base);
    expect(r.rascunho.duracao).toBe('10');
    expect(r.aviso).toContain('“deixe mais bonito”');
    expect(r.aviso).toMatch(/Não apliquei/);
  });

  it('explica o pedido de centralizar em vez de calar ou fingir uma mudança', () => {
    const video = interpretarAjuste('encurte para 10 segundos e mantenha o produto centralizado', base);
    expect(video.mudancas).toEqual(['duração de 15 para 10 segundos']);
    expect(video.aviso).toContain('“mantenha o produto centralizado”');
    expect(video.aviso).toContain('já está no centro do quadro');
    const post = interpretarAjuste('centralize a peça', { ...base, formato: 'post' });
    // O post parte do alto da foto: aqui o pedido muda o enquadramento de verdade.
    expect(post.mudancas).toEqual(['peça no centro do quadro']);
    expect(post.rascunho.enquadramentos).toEqual({ retrato: { x: 50, y: 50, zoom: 100 } });
  });

  it('a ação vale para todos os itens da lista, com vírgula ou "e"', () => {
    const r = interpretarAjuste('inclua Google Ads, Meta Ads e retire o TikTok', base);
    expect(r.rascunho.canais).toEqual(['instagram', 'google_ads', 'meta_ads']);
    expect(r.aviso).toBeUndefined();
    const cenas = interpretarAjuste('retire as cenas 2 e 3', base);
    expect(cenas.rascunho.cenas).toBe('Gola');
    expect(cenas.aviso).toBeUndefined();
  });

  it('retirar todos os canais tira os que pode e avisa do último', () => {
    const r = interpretarAjuste('retire o Instagram e o TikTok', base);
    expect(r.rascunho.canais).toEqual(['tiktok']);
    expect(r.aviso).toMatch(/pelo menos um canal/);
  });

  it('uma recusa não derruba o resto do pedido', () => {
    const r = interpretarAjuste('retire a cena 9 e encurte para 8 segundos', base);
    expect(r.rascunho.duracao).toBe('8');
    expect(r.aviso).toMatch(/cena 9/);
  });

  it('trecho entendido pela metade não é aplicado', () => {
    for (const pedido of ['não retire o TikTok', 'mostre a gola nos primeiros 3 segundos', 'cena 2 com 5 segundos', 'reduza em 5 segundos', 'vídeo de 10,5 segundos']) {
      const r = interpretarAjuste(pedido, base);
      expect(r.rascunho, pedido).toEqual(base);
      expect(r.mudancas, pedido).toEqual([]);
      expect(r.aviso, pedido).toBeTruthy();
    }
  });

  it('lê o que vem antes da legenda e separa legenda e capa', () => {
    const r = interpretarAjuste('encurte para 10 segundos e legenda: Linho leve; capa: Nova camisa', base);
    expect(r.rascunho).toMatchObject({ duracao: '10', legenda: 'Linho leve', capa: 'Nova camisa' });
    expect(r.mudancas).toHaveLength(3);
    expect(r.aviso).toBeUndefined();
    const depois = interpretarAjuste('mude a legenda para “Linho leve” e retire o TikTok', base);
    expect(depois.rascunho).toMatchObject({ legenda: 'Linho leve', canais: ['instagram'] });
  });

  it('não corta em silêncio uma capa longa e não confunde "encurte a legenda" com legenda nova', () => {
    const capa = interpretarAjuste(`capa: ${'a'.repeat(81)}`, base);
    expect(capa.rascunho.capa).toBe('');
    expect(capa.aviso).toMatch(/80 caracteres/);
    expect(interpretarAjuste('encurte a legenda para uma frase', base).rascunho.legenda).toBe('Camisa de linho em marfim.');
  });

  it('avisa quando o pedido já está atendido', () => {
    expect(interpretarAjuste('inclua o TikTok', base).aviso).toMatch(/já está/);
    expect(interpretarAjuste('15 segundos', base)).toMatchObject({ mudancas: [] });
    expect(interpretarAjuste('15 segundos', base).aviso).toMatch(/já tem 15 segundos/);
  });
});
