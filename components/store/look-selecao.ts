// Seleção temporária do painel "Neste look" (prompt, seção 08). A peça em edição é separada das peças incluídas:
// mudar o foco de uma linha não apaga escolhas anteriores nem adiciona o restante do look. Funções puras, sem DOM.
import { MAX_QTY_PER_LINE, type CartLine } from '@/lib/domain/cart';
import { colorsOf, esgotamento, selecaoComOpcoesUnicas, type ProductView, type Selection, type VariantView } from './product-options';

export interface PecaDoLook {
  /** Número da peça sobre a foto. */
  n: number;
  product: ProductView;
  /** Cor da peça na foto, escolhida na gestão. */
  color?: string;
}

export interface SelecaoDoLook {
  /** Linha aberta no painel. */
  emEdicao: number | null;
  /** Peças que "Adicionar à sacola" leva, na ordem em que entraram. */
  incluidas: number[];
  /** Peça incluída só por ter sido aberta, sem variação escolhida nem "+". Sai quando a pessoa abre outra. */
  consultada?: number;
  /** Cor, tamanho e volume escolhidos em cada peça. */
  selecoes: Record<number, Selection>;
}

export const SELECAO_VAZIA: SelecaoDoLook = { emEdicao: null, incluidas: [], selecoes: {} };

/** Cor em que a peça abre: a associada na gestão, se ainda existir; senão, a primeira do cadastro. */
export function corInicial({ product, color }: PecaDoLook): string | undefined {
  const cores = colorsOf(product);
  return color && cores.includes(color) ? color : cores[0];
}

/** Escolha com que a peça abre no painel. Tamanho com mais de uma opção nunca vem marcado. */
export function selecaoInicial(peca: PecaDoLook): Selection {
  const color = corInicial(peca);
  return selecaoComOpcoesUnicas(peca.product, color ? { color } : {});
}

/** A escolha atual da peça não tem unidade: a linha oferece o aviso de reposição, e a peça não entra na compra. */
export function semUnidade(s: SelecaoDoLook, peca: PecaDoLook): boolean {
  return esgotamento(peca.product, s.selecoes[peca.n] ?? selecaoInicial(peca)) !== null;
}

function comInclusao(incluidas: number[], n: number): number[] {
  return incluidas.includes(n) ? incluidas : [...incluidas, n];
}

/** Abre a linha da peça. As outras linhas, e o que já foi incluído, não mudam. */
export function focarPeca(s: SelecaoDoLook, peca: PecaDoLook): SelecaoDoLook {
  const { n } = peca;
  return {
    ...s,
    emEdicao: n,
    selecoes: s.selecoes[n] ? s.selecoes : { ...s.selecoes, [n]: selecaoInicial(peca) },
  };
}

/** "+": inclui a peça opcional e abre a linha dela para a escolha da variação. */
export function incluirPeca(s: SelecaoDoLook, peca: PecaDoLook): SelecaoDoLook {
  const aberta = focarPeca(s, peca);
  if (semUnidade(s, peca)) return aberta;
  return { ...aberta, incluidas: comInclusao(s.incluidas, peca.n), consultada: s.consultada === peca.n ? undefined : s.consultada };
}

/**
 * Toque no número ou no nome. A peça que estava só em consulta sai: olhar uma por uma não vai somando o look.
 * Com o painel fechado, ou sem nenhuma peça escolhida, a peça tocada abre como escolha ativa;
 * com o painel aberto e escolhas já feitas, só muda a peça em edição.
 */
export function tocarPeca(s: SelecaoDoLook, peca: PecaDoLook, painelAberto: boolean): SelecaoDoLook {
  const { n } = peca;
  const escolhidas = s.incluidas.filter((x) => x !== s.consultada);
  const consulta = !semUnidade(s, peca) && !escolhidas.includes(n) && (!painelAberto || escolhidas.length === 0);
  return { ...focarPeca(s, peca), incluidas: consulta ? [...escolhidas, n] : escolhidas, consultada: consulta ? n : undefined };
}

/** Escolher cor, tamanho ou volume inclui a peça. */
export function escolherNaPeca(s: SelecaoDoLook, n: number, selecao: Selection): SelecaoDoLook {
  return {
    ...s,
    incluidas: comInclusao(s.incluidas, n),
    consultada: s.consultada === n ? undefined : s.consultada,
    selecoes: { ...s.selecoes, [n]: selecao },
  };
}

/** Opção sem unidade, tocada para pedir o aviso: fica marcada na linha, e a peça sai da compra até a pessoa escolher outra. */
export function escolherEsgotada(s: SelecaoDoLook, n: number, selecao: Selection): SelecaoDoLook {
  return {
    ...s,
    incluidas: s.incluidas.filter((x) => x !== n),
    consultada: s.consultada === n ? undefined : s.consultada,
    selecoes: { ...s.selecoes, [n]: selecao },
  };
}

/** O que foi para a sacola é escolha da pessoa, mesmo a peça de variação única que ela só tinha aberto. */
export function confirmarPecas(s: SelecaoDoLook): SelecaoDoLook {
  return { ...s, consultada: undefined };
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

/**
 * O painel representa uma unidade de cada peça: adicionar outra variação troca a que já está na sacola.
 * Se a pessoa juntou mais de uma variação da peça por conta própria, só a que veio deste painel pode ser trocada.
 */
export function linhaParaTrocar(
  linhas: CartLine[],
  productId: string,
  skuNovo: string | undefined,
  skuDoPainel?: string,
): CartLine | undefined {
  const daPeca = linhas.filter((l) => l.productId === productId);
  if (daPeca.some((l) => l.variantId === skuNovo)) return undefined;
  return daPeca.find((l) => l.variantId === skuDoPainel) ?? (daPeca.length === 1 ? daPeca[0] : undefined);
}

/** O que distingue uma variação da outra: "M", "Caramelo" ou "Marfim, M". */
export function diferencaDaVariante(v: Selection, outra: Selection): string {
  return (['color', 'size', 'volume'] as const)
    .filter((k) => v[k] && v[k] !== outra[k])
    .map((k) => v[k])
    .join(', ');
}

export function avisoDaTroca(p: ProductView, antiga: VariantView, nova: VariantView, quantidade: number): string {
  const de = diferencaDaVariante(antiga, nova);
  const para = diferencaDaVariante(nova, antiga);
  const mudou = (['color', 'size', 'volume'] as const).filter((k) => antiga[k] !== nova[k]);
  const nomes = { color: 'a cor foi trocada', size: 'o tamanho foi trocado', volume: 'o volume foi trocado' };
  const troca = mudou.length === 1 ? `${nomes[mudou[0]]} de ${de} para ${para}` : `${de} foi trocado por ${para}`;
  const limite = Math.min(MAX_QTY_PER_LINE, nova.available);
  const falta =
    quantidade > limite
      ? ` Só há ${limite} ${limite === 1 ? 'unidade disponível' : 'unidades disponíveis'}, e a quantidade foi ajustada.`
      : '';
  return `${p.name}: ${troca}.${falta}`;
}
