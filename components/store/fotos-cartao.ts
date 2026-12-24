// Fotografias do cartão de peça (catálogo, busca, favoritos, sugestões e vistos recentemente).
// O quadro do cartão é sempre 2 por 3. Aqui se decide qual foto fica em repouso, qual aparece como segunda
// vista e como cada uma se acomoda no quadro, para nenhuma peça sair cortada nem perdida.
// Funções puras: servem ao servidor e ao navegador.
import { FOTOS } from '@/lib/fotos.gen';
import { fotoPrincipal, type FotoDaPeca } from '@/lib/domain/fotos';

/**
 * Como a foto ocupa o quadro:
 * - cobre: preenche o quadro (foto 2 por 3, ou foto com ponto focal definido);
 * - recorte: PNG transparente, inteiro e com respiro, sobre o fundo de estúdio;
 * - inteira: foto de estúdio fora da proporção do quadro; aparece inteira e se funde ao fundo.
 */
export type ModoFoto = 'cobre' | 'recorte' | 'inteira';

export interface FotoCartao {
  src: string;
  alt: string;
  modo: ModoFoto;
  /** Ponto focal no modo "cobre" (object-position). */
  foco?: string;
  /** Recorte apoiado na base do quadro: a peça continua além da borda da foto (pulseira do relógio). */
  naBase?: boolean;
  /** Modo "inteira": true quando a foto é mais larga que o quadro (encosta nas laterais). */
  larga?: boolean;
}

export interface FotosCartao {
  /** A peça sozinha, em repouso. Ausente = peça sem fotografia. */
  repouso?: FotoCartao;
  /** Segunda vista: a mesma peça no corpo ou, em complementos, a foto ambientada. */
  segunda?: FotoCartao;
}

/** Foto cadastrada na peça. `ProductImage` atende a este formato. */
export interface ImagemDaPeca extends FotoDaPeca {
  alt?: string;
}

interface Direcao {
  modo?: ModoFoto;
  foco?: string;
  naBase?: boolean;
  /** Recorte transparente da mesma peça que existe no acervo, para o quadro em repouso. */
  recorte?: string;
  recorteAlt?: string;
}

/**
 * Direção de arte por fotografia: só para as fotos que não nasceram na proporção do quadro.
 * Foto que não está aqui segue a regra geral (recorte inteiro; foto retangular preenche o quadro).
 */
const DIRECAO: Record<string, Direcao> = {
  // Retrato quase quadrado: o quadro fica com o rosto, a lapela e o ombro.
  '/fotos/blazer-de-linho/corpo': { foco: '46% 50%' },
  // Calça no corpo, mais alta que o quadro e sobre fundo liso: inteira, para a barra e os pés não saírem.
  '/fotos/calca-de-alfaiataria/corpo': { modo: 'inteira' },
  // Detalhe da cintura à coxa: o quadro fecha no cós e nas pregas.
  '/fotos/calca-de-alfaiataria/detalhe': { foco: '40% 50%' },
  // Peças dobradas, fotografadas de cima em formato paisagem: inteiras, sem cortar as laterais.
  '/fotos/blusa-de-seda/dobrada': { modo: 'inteira' },
  '/fotos/polo-de-algodao/dobrada': { modo: 'inteira' },
  '/fotos/camisa-de-linho/areia': { modo: 'inteira' },
  '/fotos/bolsa-de-couro/frente': { modo: 'inteira' },
  // Relógio sobre a pedra (paisagem): em repouso vale o recorte da peça; a foto na pedra vira a segunda vista.
  '/fotos/relogio-aco/pedra': {
    foco: '46% 50%',
    recorte: '/fotos/relogio-aco/recorte',
    recorteAlt: 'Relógio de aço dourado, de caixa retangular e pulseira de elos',
  },
  '/fotos/relogio-aco/recorte': { naBase: true },
  // Frasco ao lado da pedra (paisagem): o frasco é mais largo que o quadro, então não serve de segunda vista.
  '/fotos/perfume-marfim-floral/pedra': {
    recorte: '/fotos/perfume-marfim-floral/recorte',
    recorteAlt: 'Frasco do perfume marfim floral, rótulo Bossa eau de parfum 100 ml',
  },
};

/** Proporção do quadro do cartão (largura / altura). */
export const QUADRO = 2 / 3;

function razao(src: string): number | undefined {
  const info = FOTOS[src];
  return info ? info.w / info.h : undefined;
}

function ehRecorte(foto: ImagemDaPeca): boolean {
  return foto.recorte === true || (foto.src ? FOTOS[foto.src]?.alfa === true : false);
}

/** A foto preenche o quadro 2 por 3 perdendo pouco (até cerca de um décimo) nas bordas. */
function cabeNoQuadro(src: string): boolean {
  const r = razao(src);
  return r === undefined || (r >= 0.58 && r <= 0.76);
}

function montar(foto: ImagemDaPeca, nome: string): FotoCartao {
  const src = foto.src as string;
  const direcao = DIRECAO[src] ?? {};
  const alt = foto.alt && foto.alt.trim() ? foto.alt : nome;
  if (ehRecorte(foto)) return { src, alt, modo: 'recorte', naBase: direcao.naBase };
  const r = razao(src);
  // Sem medida conhecida (foto enviada pelo painel) não há como centrar a foto inteira: ela preenche o quadro.
  if (direcao.modo === 'inteira' && r !== undefined) return { src, alt, modo: 'inteira', larga: r > QUADRO };
  return { src, alt, modo: 'cobre', foco: direcao.foco };
}

/**
 * Escolhe as fotos do cartão.
 * Em repouso: a foto principal da peça (na cor pedida, quando houver foto dessa cor). Se ela não couber no
 * quadro e existir recorte transparente da mesma peça, vale o recorte.
 * Segunda vista: a peça no corpo, da mesma cor; em complementos, a foto ambientada que deu lugar ao recorte.
 * Sem segunda vista adequada, o cartão mantém a primeira.
 */
export function fotosDoCartao(images: readonly ImagemDaPeca[], nome: string, cor?: string): FotosCartao {
  const principal = fotoPrincipal(images, cor);
  if (!principal?.src) return {};

  const comFoto = images.filter((i) => typeof i.src === 'string' && i.src.length > 0);
  const mesmaCor = (i: ImagemDaPeca) => !principal.color || !i.color || i.color === principal.color;

  let repouso: ImagemDaPeca = principal;
  let ambientada: ImagemDaPeca | undefined;
  const direcao = DIRECAO[principal.src];
  if (!ehRecorte(principal) && !direcao?.modo && !cabeNoQuadro(principal.src)) {
    const recorte: ImagemDaPeca | undefined =
      comFoto.find((i) => ehRecorte(i) && mesmaCor(i)) ??
      (direcao?.recorte
        ? { src: direcao.recorte, kind: 'frente', recorte: true, color: principal.color, alt: direcao.recorteAlt ?? principal.alt }
        : undefined);
    if (recorte) {
      repouso = recorte;
      // A foto ambientada só serve de segunda vista quando tem ponto focal que mantém a peça inteira no quadro.
      if (direcao?.foco) ambientada = principal;
    }
  }

  const noCorpo = comFoto.find((i) => i.kind === 'corpo' && i.src !== repouso.src && mesmaCor(i));
  const segunda = noCorpo ?? ambientada;

  return {
    repouso: montar(repouso, nome),
    segunda: segunda ? montar(segunda, nome) : undefined,
  };
}
