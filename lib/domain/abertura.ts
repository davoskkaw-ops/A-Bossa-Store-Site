// Abertura da página inicial: recorte de cada peça e o que falta para publicar. Funções puras, sem DOM.
import type { HeroMoment, Product, ProductImage, ProductStatus, RecorteDaAbertura, StoreState } from '@/lib/data/types';
import { fotoRecorte } from './fotos';
import { availableOf } from './stock';

/** A abertura apresenta sempre quatro destaques (prompt, seções 06 e 15). */
export const DESTAQUES_DA_ABERTURA = 4;

/** Altura em relação à do blazer para as peças pequenas (prompt, seção 06: escala pela forma e pelo peso visual). */
const ESCALA_POR_CATEGORIA: Record<string, number> = { relogio: 0.86, perfume: 0.62, bolsa: 0.72, acessorio: 0.62, cinto: 0.62 };

/** Largura dividida pela altura do blazer, que define a largura máxima de uma peça na abertura (home.module.css). */
const PROPORCAO_DO_BLAZER = 1200 / 1441;

/** Altura e proporção de uma foto recortada enviada: a altura da categoria, sem passar da largura do blazer. */
export function medidasNaAbertura(category: string, width: number, height: number): Required<Pick<RecorteDaAbertura, 'escala' | 'proporcao'>> {
  const proporcao = width / height;
  return { proporcao, escala: Math.min(ESCALA_POR_CATEGORIA[category] ?? 1, PROPORCAO_DO_BLAZER / proporcao) };
}

/** Foto recortada que a gestão enviou para a abertura desta peça. */
export function fotoParaAbertura(p: Pick<Product, 'images'>): ProductImage | undefined {
  return p.images.find((i) => i.paraAbertura && i.src);
}

/** A foto enviada sai por um endereço próprio, com um código novo a cada troca: não pesa no HTML da página inicial. */
function recorteEnviado(p: Product): RecorteDaAbertura | undefined {
  const foto = fotoParaAbertura(p);
  if (!foto?.width || !foto.height) return undefined;
  return { src: `/api/recortes/${encodeURIComponent(foto.id)}`, ...medidasNaAbertura(p.category, foto.width, foto.height) };
}

type Aberturas = Pick<StoreState, 'hero' | 'heroDraft' | 'heroCutouts'>;

/** Recorte dos arquivos da loja: o preparado para a peça, quando existe, ou o do cadastro. */
export function recortePreparado(state: Aberturas, p: Product): RecorteDaAbertura | undefined {
  const comRecorte = (h: HeroMoment) => h.productId === p.id && !!h.src;
  const proprio = state.hero.find(comRecorte) ?? state.heroDraft?.find(comRecorte) ?? state.heroCutouts?.[p.id];
  if (proprio?.src) return { src: proprio.src, escala: proprio.escala, fundeBase: proprio.fundeBase };
  const src = fotoRecorte(p.images.filter((i) => !i.paraAbertura))?.src;
  return src ? { src, escala: ESCALA_POR_CATEGORIA[p.category] } : undefined;
}

/**
 * Recorte transparente que a peça usa na abertura: o enviado pela gestão, quando existe, ou o dos arquivos da loja.
 * Sem recorte, undefined: foto com fundo cobriria o letreiro BOSSA.
 */
export function recorteDaPeca(state: Aberturas, p: Product): RecorteDaAbertura | undefined {
  return recorteEnviado(p) ?? recortePreparado(state, p);
}

/** Recorte de um destaque gravado. A foto enviada vale na hora, como as outras fotos da peça: o destaque não guarda cópia. */
export function recorteDoMomento(state: Aberturas, h: HeroMoment, p: Product): RecorteDaAbertura | undefined {
  const { src, escala, fundeBase } = h;
  return recorteEnviado(p) ?? (src ? { src, escala, fundeBase } : recortePreparado(state, p));
}

/** Texto alternativo da peça na abertura: o último gravado para ela ou, na primeira vez, o nome e a cor. */
export function textoDaPeca(state: Pick<StoreState, 'heroAlts'>, p: Product): string {
  const cor = (fotoParaAbertura(p) ?? fotoRecorte(p.images))?.color ?? p.variants.find((v) => v.color)?.color;
  return state.heroAlts?.[p.id] ?? [p.name, cor?.toLowerCase()].filter(Boolean).join(', ');
}

export interface PecaDaAbertura {
  id: string;
  name: string;
  status: ProductStatus;
  recorte?: RecorteDaAbertura;
  /** Texto alternativo sugerido quando a peça é escolhida. */
  texto?: string;
}

/** O que impede a publicação da abertura, em frases para a tela. Vazio = pode publicar. */
export function pendenciasDaAbertura(momentos: Pick<HeroMoment, 'productId'>[], pecas: PecaDaAbertura[]): string[] {
  const faltas: string[] = [];
  if (momentos.length !== DESTAQUES_DA_ABERTURA) {
    faltas.push(`A abertura tem ${DESTAQUES_DA_ABERTURA} destaques, e aqui há ${momentos.length}.`);
  }
  momentos.forEach((m, i) => {
    const peca = pecas.find((p) => p.id === m.productId);
    const onde = `Destaque ${i + 1}:`;
    if (!peca) return faltas.push(`${onde} a peça foi removida do catálogo. Escolha outra.`);
    if (momentos.findIndex((x) => x.productId === m.productId) < i) faltas.push(`${onde} ${peca.name} já está em outro destaque. Escolha outra peça.`);
    if (peca.status !== 'publicado') faltas.push(`${onde} ${peca.name} não está publicada na loja. Publique a peça ou escolha outra.`);
    if (!peca.recorte) faltas.push(`${onde} ${peca.name} não tem foto recortada, sem fundo. Envie a foto na ficha da peça ou escolha outra.`);
  });
  return faltas;
}

export interface AvisoDaAbertura {
  item: string;
  detalhe: string;
  /** A peça some da abertura (alta) ou aparece sem poder ser comprada (média). */
  severidade: 'alta' | 'media';
  /** Onde se resolve, e o nome do link na tela da vitrine. */
  href: string;
  acao: string;
}

/** O que mudou nas peças da abertura que está na loja e pede uma decisão da gestão. */
export function avisosDaAbertura(state: Aberturas & Pick<StoreState, 'products'>): AvisoDaAbertura[] {
  return [...state.hero].sort((a, b) => a.order - b.order).flatMap((h, i): AvisoDaAbertura[] => {
    const onde = `Destaque ${i + 1} da abertura:`;
    const some = 'Some da abertura até alguém';
    const p = state.products.find((x) => x.id === h.productId);
    if (!p) return [{ item: `Destaque ${i + 1}`, detalhe: `${onde} peça removida do catálogo. ${some} trocar o destaque.`, severidade: 'alta', href: '/admin/vitrine', acao: 'Trocar o destaque' }];
    if (p.status !== 'publicado') {
      const situacao = p.status === 'arquivado' ? 'peça arquivada' : 'peça em rascunho';
      return [{ item: p.name, detalhe: `${onde} ${situacao}. ${some} trocar o destaque.`, severidade: 'alta', href: '/admin/vitrine', acao: 'Trocar o destaque' }];
    }
    if (!recorteDoMomento(state, h, p)) {
      return [{ item: p.name, detalhe: `${onde} peça sem foto recortada. ${some} enviar a foto ou trocar o destaque.`, severidade: 'alta', href: `/admin/produtos/${p.id}#recorte`, acao: 'Enviar a foto recortada' }];
    }
    if (p.variants.every((v) => availableOf(v) <= 0)) {
      return [{ item: p.name, detalhe: `${onde} peça sem estoque em nenhuma opção. Continua na abertura, mas não pode ser comprada.`, severidade: 'media', href: `/admin/estoque?q=${encodeURIComponent(p.name)}`, acao: 'Ver o estoque' }];
    }
    return [];
  });
}
