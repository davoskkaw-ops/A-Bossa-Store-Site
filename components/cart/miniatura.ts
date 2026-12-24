// Miniaturas da compra: a fotografia da peça na cor da variação escolhida
// (prompt, seção 03: "miniatura que confirme a escolha feita"). Funções puras, usadas no painel lateral,
// na revisão ampliada, no resumo do checkout e na página do pedido.
import type { SnapshotProduct } from '@/lib/domain/snapshot';

/** Proporção do quadro das miniaturas da sacola (largura / altura), a mesma das telas do guia. */
export const PROPORCAO_MINIATURA = '8 / 9';

/** Quadro deitado do resumo "Seu pedido" do checkout, como na tela do guia (página 13). */
export const PROPORCAO_RESUMO = '7 / 5';

/**
 * Ponto focal no quadro quase quadrado da sacola. Fotos deitadas (cena sobre pedra) levam o foco para onde a
 * peça está; fotos em pé de peças compridas mostram o alto da peça. Recortes aparecem inteiros e não precisam.
 */
const FOCO_DA_MINIATURA: Record<string, string> = {
  '/fotos/camisa-de-linho/repouso': '50% 36%',
  '/fotos/relogio-aco/pedra': '56% 50%',
  '/fotos/perfume-marfim-floral/pedra': '54% 50%',
  '/fotos/vestido-midi/repouso': '50% 0%',
  '/fotos/calca-de-alfaiataria/corpo': '50% 10%',
};

/**
 * Fotos no corpo que funcionam no quadro deitado do resumo do checkout, com o ponto focal sobre a peça.
 * Só entram aqui fotos conferidas uma a uma: fora desta lista, o resumo usa a foto principal da cor.
 */
const FOCO_NO_CORPO: Record<string, string> = {
  '/fotos/camisa-de-linho/corpo': '50% 54%',
  '/fotos/blazer-de-linho/corpo': '50% 85%',
  '/fotos/calca-de-alfaiataria/corpo': '50% 22%',
  '/fotos/vestido-midi/corpo': '50% 40%',
};

/** Ponto focal da foto principal quando ela vai para o quadro deitado do resumo. */
const FOCO_NO_RESUMO: Record<string, string> = {
  '/fotos/vestido-midi/repouso': '50% 12%',
  '/fotos/camisa-de-linho/repouso': '50% 30%',
};

export interface Miniatura {
  /** Caminho-base da fotografia. Ausente quando a peça não tem foto (não acontece com peças publicadas). */
  src?: string;
  foco?: string;
}

function fotoDaCor(product: SnapshotProduct, variantLabel: string | undefined): string | undefined {
  const porCor = product.srcPorCor;
  if (porCor && variantLabel) {
    const cor = variantLabel.split(' · ').find((parte) => typeof porCor[parte] === 'string');
    if (cor) return porCor[cor];
  }
  return product.src;
}

/**
 * Foto da linha da sacola. O rótulo da variação é "Cor · Tamanho · Volume": a parte que tem foto própria
 * no catálogo é a cor. Sem foto da cor, vale a foto principal da peça.
 */
export function miniaturaDaLinha(product: SnapshotProduct | undefined, variantLabel: string | undefined): Miniatura {
  if (!product) return {};
  const src = fotoDaCor(product, variantLabel);
  return { src, foco: src ? FOCO_DA_MINIATURA[src] : undefined };
}

/**
 * Na revisão ampliada (guia, página 11) a peça aparece recortada, direto sobre o marfim. Só entram aqui peças com
 * recorte da mesma cor; as demais seguem com a fotografia da linha.
 */
const RECORTE_NA_REVISAO: Record<string, string> = {
  '/fotos/camisa-de-linho/repouso': '/fotos/camisa-de-linho/recorte',
  '/fotos/camisa-de-linho/areia': '/fotos/camisa-de-linho/recorte-areia',
  '/fotos/perfume-marfim-floral/pedra': '/fotos/perfume-marfim-floral/recorte',
};

/** Foto da linha na revisão ampliada: o recorte da peça quando existe, senão a mesma foto do painel lateral. */
export function miniaturaDaRevisao(product: SnapshotProduct | undefined, variantLabel: string | undefined): Miniatura {
  const linha = miniaturaDaLinha(product, variantLabel);
  const recorte = linha.src ? RECORTE_NA_REVISAO[linha.src] : undefined;
  return recorte ? { src: recorte } : linha;
}

/** Ponto focal de uma foto já escolhida (página do pedido, que recebe o caminho pronto do servidor). */
export function focoDaMiniatura(src: string | undefined): string | undefined {
  return src ? FOCO_DA_MINIATURA[src] : undefined;
}

/**
 * Foto do item no resumo do checkout: a peça vestida, na mesma cor, quando existe foto conferida;
 * senão, a foto principal da cor escolhida.
 */
export function miniaturaDoResumo(
  product: SnapshotProduct | undefined,
  variantLabel: string | undefined,
  noCorpo: string | undefined,
): Miniatura {
  if (noCorpo && FOCO_NO_CORPO[noCorpo]) return { src: noCorpo, foco: FOCO_NO_CORPO[noCorpo] };
  if (!product) return {};
  const src = fotoDaCor(product, variantLabel);
  return { src, foco: src ? FOCO_NO_RESUMO[src] : undefined };
}

interface PecaComFotos {
  images: readonly { src?: string; kind: string; color?: string }[];
  variants: readonly { sku: string; color?: string }[];
}

/**
 * Foto no corpo de cada variação (por SKU), montada no servidor para o resumo do checkout.
 * A foto só vale para a variação da mesma cor: uma camisa areia nunca aparece com a foto da camisa marfim.
 */
export function fotosNoCorpoPorSku(pecas: readonly PecaComFotos[]): Record<string, string> {
  const mapa: Record<string, string> = {};
  for (const peca of pecas) {
    const cores = new Set(peca.variants.map((v) => v.color).filter(Boolean));
    const noCorpo = peca.images.filter((i) => i.kind === 'corpo' && typeof i.src === 'string' && FOCO_NO_CORPO[i.src]);
    for (const variante of peca.variants) {
      const foto = noCorpo.find((i) => (i.color ? i.color === variante.color : cores.size <= 1));
      if (foto?.src) mapa[variante.sku] = foto.src;
    }
  }
  return mapa;
}
