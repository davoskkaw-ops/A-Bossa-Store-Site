import { describe, expect, it } from 'vitest';
import { pecaDoCartao } from '@/lib/domain/content';
import type { ContentChannel, ContentJob } from '@/lib/data/types';

const peca = (id: string, format: ContentJob['format'], channels: ContentChannel[], versions = 1): ContentJob => ({
  id,
  productId: 'p',
  format,
  channels,
  status: 'pronto_para_revisao',
  versions: Array.from({ length: versions }, (_, i) => ({ id: `${id}-v${i + 1}`, caption: 'Legenda', assetAlt: '', art: 'camisa', createdAt: '' })),
  regenerationsUsed: 0,
  createdAt: '',
  updatedAt: '',
});

describe('peça de cada cartão da criação automática', () => {
  const social = { canais: ['instagram', 'tiktok'] as ContentChannel[], formato: 'video_vertical' as const };

  it('o cartão de vídeo continua no vídeo mesmo com um post mais novo no mesmo canal', () => {
    const jobs = [peca('post', 'post', ['instagram']), peca('video', 'video_vertical', ['instagram', 'tiktok'])];
    expect(pecaDoCartao(jobs, social)?.id).toBe('video');
  });

  it('sem vídeo gerado, o cartão fica vazio em vez de mostrar o post', () => {
    expect(pecaDoCartao([peca('post', 'post', ['instagram'])], social)).toBeUndefined();
  });

  it('peça sem versão não entra; anúncio dos dois canais serve ao Google e à Meta', () => {
    const jobs = [peca('vazia', 'anuncio', ['google_ads'], 0), peca('dois', 'anuncio', ['google_ads', 'meta_ads'])];
    expect(pecaDoCartao(jobs, { canais: ['google_ads'], formato: 'anuncio' })?.id).toBe('dois');
    expect(pecaDoCartao(jobs, { canais: ['meta_ads'], formato: 'anuncio' })?.id).toBe('dois');
  });
});
