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
});
