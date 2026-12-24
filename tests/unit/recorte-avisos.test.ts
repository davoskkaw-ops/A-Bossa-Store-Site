import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { avisosDaAbertura } from '@/lib/domain/abertura';
import { auditarQualidade } from '@/lib/domain/quality';

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const estado = (): StoreState => structuredClone(createSeedState());
const peca = (s: StoreState, id: string) => s.products.find((p) => p.id === id)!;
const daVitrine = (s: StoreState) => auditarQualidade(s, AGORA).filter((a) => a.area === 'vitrine');
const relogio = 'p-relogio-aco';

describe('avisos da abertura e do look para a gestão', () => {
  it('no estado inicial não há aviso', () => {
    expect(avisosDaAbertura(estado())).toEqual([]);
    expect(daVitrine(estado())).toEqual([]);
  });

  it('peça da abertura arquivada, ou de volta a rascunho, some até alguém trocar o destaque', () => {
    const s = estado();
    peca(s, relogio).status = 'arquivado';
    expect(daVitrine(s)).toEqual([
      { area: 'vitrine', severidade: 'alta', item: 'Relógio de aço', detalhe: 'Destaque 2 da abertura: peça arquivada. Some da abertura até alguém trocar o destaque.', href: '/admin/vitrine' },
    ]);
    peca(s, relogio).status = 'rascunho';
    expect(daVitrine(s)[0].detalhe).toContain('peça em rascunho. Some da abertura');
  });

  it('peça da abertura que ficou sem foto recortada leva ao campo da foto', () => {
    const s = estado();
    s.hero[1] = { ...s.hero[1], productId: 'p-vestido-midi', src: undefined };
    expect(daVitrine(s)).toEqual([
      { area: 'vitrine', severidade: 'alta', item: 'Vestido midi', detalhe: 'Destaque 2 da abertura: peça sem foto recortada. Some da abertura até alguém enviar a foto ou trocar o destaque.', href: '/admin/produtos/p-vestido-midi#recorte' },
    ]);
    // Com a foto enviada, o aviso sai.
    peca(s, 'p-vestido-midi').images.push({ id: 'recorte-1', kind: 'frente', alt: 'Vestido', art: 'vestido', placeholder: false, src: 'data:image/webp;base64,AAAA', recorte: true, paraAbertura: true, width: 600, height: 1200 });
    expect(daVitrine(s)).toEqual([]);
  });

  it('peça da abertura sem estoque em nenhuma variação leva ao estoque dela', () => {
    const s = estado();
    const [v] = peca(s, relogio).variants;
    v.reserved = v.stock;
    expect(daVitrine(s)).toEqual([
      { area: 'vitrine', severidade: 'media', item: 'Relógio de aço', detalhe: 'Destaque 2 da abertura: peça sem estoque em nenhuma opção. Continua na abertura, mas não pode ser comprada.', href: '/admin/estoque?q=Rel%C3%B3gio%20de%20a%C3%A7o' },
    ]);
    const perfume = peca(s, 'p-perfume-cafe').variants;
    perfume[0].stock = 0;
    expect(daVitrine(s)).toHaveLength(1);
  });

  it('peça removida do catálogo também é avisada', () => {
    const s = estado();
    s.products = s.products.filter((p) => p.id !== relogio);
    expect(daVitrine(s)[0]).toMatchObject({ item: 'Destaque 2', severidade: 'alta', href: '/admin/vitrine' });
  });

  it('número do look com uma cor que a peça não tem mais', () => {
    const s = estado();
    const look = s.looks.find((l) => l.id === 'look-linho')!;
    look.hotspots[2].color = 'Verde';
    expect(daVitrine(s)).toEqual([
      { area: 'vitrine', severidade: 'media', item: 'Linho ao sol', detalhe: 'Número 3: a cor Verde não existe mais em Bolsa de couro. Escolha outra cor.', href: '/admin/vitrine/looks/look-linho' },
    ]);
    look.hotspots[2].color = 'Caramelo';
    expect(daVitrine(s)).toEqual([]);
  });
});
