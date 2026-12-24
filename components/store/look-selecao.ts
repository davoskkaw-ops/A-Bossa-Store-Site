// Seleção temporária do painel "Neste look" (prompt, seção 08). A peça em edição é separada das peças incluídas:
// mudar o foco de uma linha não apaga escolhas anteriores nem adiciona o restante do look. Funções puras, sem DOM.
import { selecaoComOpcoesUnicas, type ProductView, type Selection } from './product-options';

export interface PecaDoLook {
  /** Número da peça sobre a foto. */
  n: number;
  product: ProductView;
}

export interface SelecaoDoLook {
  /** Linha aberta no painel. */
  emEdicao: number | null;
  /** Peças que "Adicionar à sacola" leva, na ordem em que entraram. */
  incluidas: number[];
  /** Cor, tamanho e volume escolhidos em cada peça. */
  selecoes: Record<number, Selection>;
}

export const SELECAO_VAZIA: SelecaoDoLook = { emEdicao: null, incluidas: [], selecoes: {} };

export function esgotado(p: ProductView): boolean {
  return p.variants.every((v) => v.available <= 0);
}

function comInclusao(incluidas: number[], n: number): number[] {
  return incluidas.includes(n) ? incluidas : [...incluidas, n];
}

/** Abre a linha da peça. As outras linhas, e o que já foi incluído, não mudam. */
function focarPeca(s: SelecaoDoLook, { n, product }: PecaDoLook): SelecaoDoLook {
  return {
    ...s,
    emEdicao: n,
    selecoes: s.selecoes[n] ? s.selecoes : { ...s.selecoes, [n]: selecaoComOpcoesUnicas(product) },
  };
}

/** "+": inclui a peça opcional e abre a linha dela para a escolha da variação. */
export function incluirPeca(s: SelecaoDoLook, peca: PecaDoLook): SelecaoDoLook {
  const aberta = focarPeca(s, peca);
  return esgotado(peca.product) ? aberta : { ...aberta, incluidas: comInclusao(s.incluidas, peca.n) };
}

/**
 * Toque no número ou no nome. Com o painel fechado, a peça abre como escolha ativa;
 * com o painel aberto, só muda a peça em edição.
 */
export function tocarPeca(s: SelecaoDoLook, peca: PecaDoLook, painelAberto: boolean): SelecaoDoLook {
  return painelAberto ? focarPeca(s, peca) : incluirPeca(s, peca);
}

/** Escolher cor, tamanho ou volume inclui a peça. */
export function escolherNaPeca(s: SelecaoDoLook, n: number, selecao: Selection): SelecaoDoLook {
  return { ...s, incluidas: comInclusao(s.incluidas, n), selecoes: { ...s.selecoes, [n]: selecao } };
}

/** Desmarca a peça. A linha recolhe e a edição volta para a última peça que continua incluída. */
export function retirarPeca(s: SelecaoDoLook, n: number): SelecaoDoLook {
  const incluidas = s.incluidas.filter((x) => x !== n);
  return { ...s, incluidas, emEdicao: s.emEdicao === n ? (incluidas[incluidas.length - 1] ?? null) : s.emEdicao };
}

/** Peça sob a qual fica o botão de adicionar: a em edição, se estiver incluída; senão, a última incluída. */
export function pecaDaAcao(s: SelecaoDoLook, numeros: number[]): number | undefined {
  if (s.emEdicao !== null && s.incluidas.includes(s.emEdicao)) return s.emEdicao;
  return s.incluidas[s.incluidas.length - 1] ?? s.emEdicao ?? numeros[0];
}
