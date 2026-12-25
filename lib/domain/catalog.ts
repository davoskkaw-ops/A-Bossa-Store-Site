// Busca, filtros e ordenação do catálogo. Sem dependências: roda no servidor e no cliente.
import type { Department, Product } from '@/lib/data/types';

export function normalizeText(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export type SortKey = 'relevancia' | 'novidades' | 'preco-asc' | 'preco-desc';

/** Público de uma peça: feminino, masculino ou unissex (sem recorte de departamento). */
export type Publico = 'feminino' | 'masculino' | 'unissex';
export const PUBLICOS: Publico[] = ['feminino', 'masculino', 'unissex'];

export interface CatalogFilters {
  department?: Department | 'novidades';
  query?: string;
  categories?: string[];
  publics?: Publico[];
  brands?: string[];
  sizes?: string[];
  colors?: string[];
  volumes?: string[];
  olfactoryFamilies?: string[];
  materials?: string[];
  /** Diâmetros em milímetros, como texto (valores vêm da URL). */
  diameters?: string[];
  minCents?: number;
  maxCents?: number;
  inStockOnly?: boolean;
  sort?: SortKey;
}

/**
 * Campos usados pela busca. Produto e item da sacola (snapshot) atendem a este formato: o painel da busca e a página de
 * resultados olham os mesmos campos. A descrição fica de fora ("gola de camisa" não faz da blusa uma camisa); termo que
 * deva achar a peça entra em "Palavras de busca", no cadastro.
 */
export interface SearchableProduct {
  name: string;
  category: string;
  brand: string;
  tags: string[];
  status?: string;
  /**
   * Público, novidade e cores, quando a peça os informa: quem busca "masculino", "novidades" ou "caramelo" acha as
   * mesmas peças dos filtros.
   */
  department?: string;
  unisex?: boolean;
  isNew?: boolean;
  variants?: readonly { sku: string; color?: string }[];
}

export function availableCount(p: Pick<Product, 'variants'>): number {
  return p.variants.reduce((acc, v) => acc + Math.max(0, v.stock - v.reserved), 0);
}

export function matchesDepartment(p: Product, department: CatalogFilters['department']): boolean {
  if (!department) return true;
  if (department === 'novidades') return p.isNew;
  if (department === 'complementos') return p.department === 'complementos';
  if (p.department === 'complementos') return false;
  return p.department === department || p.unisex;
}

/** Público: unissex entra em feminino e masculino; uma peça de departamento entra no próprio público. */
export function matchesPublico(p: Pick<Product, 'department' | 'unisex'>, publico: Publico): boolean {
  if (publico === 'unissex') return p.unisex;
  return p.unisex || p.department === publico;
}

/** Palavras de ligação: sozinhas não dizem o que a pessoa procura. */
const LIGACOES = new Set(['a', 'as', 'o', 'os', 'e', 'de', 'da', 'das', 'do', 'dos', 'com', 'sem', 'em', 'no', 'na', 'para', 'por', 'um', 'uma']);

/** Palavras de um texto, sem acentos nem ligações. */
function palavras(texto: string): string[] {
  return normalizeText(texto)
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !LIGACOES.has(w));
}

/** Palavras procuradas. Se só houver ligações (a pessoa ainda está digitando), valem elas mesmas. */
function palavrasDaBusca(query: string): string[] {
  const uteis = palavras(query);
  return uteis.length > 0 ? uteis : normalizeText(query).split(/[^a-z0-9]+/).filter(Boolean);
}

/** A palavra procurada é o começo da palavra do texto ("cam" acha "camisa") ou o plural dela ("camisas"). */
function combina(procurada: string, doTexto: string): boolean {
  if (doTexto.startsWith(procurada)) return true;
  return procurada.length > 3 && procurada.endsWith('s') && doTexto.startsWith(procurada.slice(0, -1));
}

/** Cores das variações de uma peça, sem repetir. */
function coresDe(p: SearchableProduct): string[] {
  return Array.from(new Set((p.variants ?? []).map((v) => v.color).filter((c): c is string => !!c)));
}

/**
 * Palavras que dizem para quem é a peça e de que cor ela é. O público segue o filtro Público (matchesPublico): peça
 * unissex entra em feminino e em masculino, também a de Complementos. "Novo" e "lançamentos" valem para o que está em Novidades.
 */
function atributos(p: SearchableProduct): string[] {
  const lista: string[] = [];
  if (p.unisex) lista.push('unissex');
  if (p.unisex || p.department === 'feminino') lista.push('feminino');
  if (p.unisex || p.department === 'masculino') lista.push('masculino');
  if (p.department === 'complementos') lista.push('complementos');
  if (p.isNew) lista.push('novidades', 'novo', 'lancamentos');
  return [...lista, ...coresDe(p).flatMap(palavras)];
}

/** Sem plural e sem a vogal do gênero: "pretas", "preta" e "preto" são a mesma cor. */
function radical(palavra: string): string {
  return palavra.replace(/s$/, '').replace(/[ao]$/, '');
}

/**
 * Público e cor concordam com a peça ("camisa masculina", "bolsa preta"): além do começo da palavra, vale a mesma
 * palavra no outro gênero. Só para esses atributos; nome, tipo e marca seguem a regra de `combina`.
 */
function combinaAtributo(procurada: string, doTexto: string): boolean {
  return combina(procurada, doTexto) || (procurada.length > 3 && radical(procurada) === radical(doTexto));
}

/**
 * Quantas palavras da busca a peça tem e quanto elas pesam: no nome, no tipo (categoria e etiquetas) e na marca; a
 * palavra que não está em nenhum deles ainda pode ser o público ou a cor da peça, com o menor peso.
 */
function pontuar(p: SearchableProduct, query: string): { casadas: number; pontos: number } {
  const nome = palavras(p.name);
  const tipo = [p.category, ...p.tags].flatMap(palavras);
  const marca = palavras(p.brand);
  const doPublicoOuDaCor = atributos(p);
  let casadas = 0;
  let pontos = 0;
  for (const termo of new Set(palavrasDaBusca(query))) {
    const em = (lista: string[]) => lista.some((w) => combina(termo, w));
    const base = (em(nome) ? 4 : 0) + (em(tipo) ? 3 : 0) + (em(marca) ? 2 : 0);
    // Público e cor só entram para a palavra que não está no nome, no tipo nem na marca: a cor "Linho" não faz do
    // blazer mais "linho" que a camisa de linho.
    const daPalavra = base > 0 ? base : doPublicoOuDaCor.some((w) => combinaAtributo(termo, w)) ? 1 : 0;
    if (daPalavra > 0) casadas += 1;
    pontos += daPalavra;
  }
  return { casadas, pontos };
}

export function searchScore(p: SearchableProduct, query: string): number {
  return pontuar(p, query).pontos;
}

/**
 * Peças que combinam com a busca, da mais provável à menos: quem tem mais palavras da busca vem antes e, no empate, quem
 * pontua mais. É a mesma lista no painel da busca e na página de resultados.
 */
export function buscarPecas<T extends SearchableProduct>(pecas: readonly T[], query: string): T[] {
  return pecas
    .map((p) => ({ p, ...pontuar(p, query) }))
    .filter((x) => x.casadas > 0)
    .sort((a, b) => b.casadas - a.casadas || b.pontos - a.pontos)
    .map((x) => x.p);
}

/**
 * A peça tem uma variação que atende, ao mesmo tempo, ao tamanho, à cor, ao volume e à disponibilidade pedidos.
 * Conferir cada filtro em uma variação diferente traria peça que não existe, ou que acabou, naquela combinação.
 */
export function temVariacao(p: Pick<Product, 'variants'>, f: Pick<CatalogFilters, 'sizes' | 'colors' | 'volumes' | 'inStockOnly'>): boolean {
  const serve = (escolhidos: string[] | undefined, valor: string | undefined) =>
    !escolhidos?.length || (!!valor && escolhidos.includes(valor));
  return p.variants.some(
    (v) =>
      serve(f.sizes, v.size) && serve(f.colors, v.color) && serve(f.volumes, v.volume) && (!f.inStockOnly || v.stock - v.reserved > 0),
  );
}

export function filterCatalog(products: Product[], f: CatalogFilters): Product[] {
  let list = products.filter((p) => p.status === 'publicado');
  list = list.filter((p) => matchesDepartment(p, f.department));

  // A busca já devolve a lista por relevância, a ordem padrão.
  if (f.query && normalizeText(f.query)) list = buscarPecas(list, f.query);
  if (f.categories?.length) list = list.filter((p) => f.categories!.includes(p.category));
  if (f.publics?.length) list = list.filter((p) => f.publics!.some((pb) => matchesPublico(p, pb)));
  if (f.brands?.length) list = list.filter((p) => f.brands!.includes(p.brand));
  if (f.sizes?.length || f.colors?.length || f.volumes?.length || f.inStockOnly) list = list.filter((p) => temVariacao(p, f));
  if (f.olfactoryFamilies?.length) {
    list = list.filter((p) => p.olfactoryFamily !== undefined && f.olfactoryFamilies!.includes(p.olfactoryFamily));
  }
  if (f.materials?.length) list = list.filter((p) => p.material !== undefined && f.materials!.includes(p.material));
  if (f.diameters?.length) {
    list = list.filter((p) => p.diameterMm !== undefined && f.diameters!.includes(String(p.diameterMm)));
  }
  if (f.minCents !== undefined) list = list.filter((p) => p.priceCents >= f.minCents!);
  if (f.maxCents !== undefined) list = list.filter((p) => p.priceCents <= f.maxCents!);

  const sort = f.sort ?? 'relevancia';
  const sorted = [...list];
  if (sort === 'preco-asc') sorted.sort((a, b) => a.priceCents - b.priceCents);
  else if (sort === 'preco-desc') sorted.sort((a, b) => b.priceCents - a.priceCents);
  else if (sort === 'novidades') sorted.sort((a, b) => Number(b.isNew) - Number(a.isNew) || b.createdAt.localeCompare(a.createdAt));
  return sorted;
}

/** Trocas, faltas, sobras e inversões de letras vizinhas entre duas palavras. */
function distancia(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const troca = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + troca);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Erros de digitação aceitos: nenhum em palavra muito curta, um até seis letras, dois daí em diante. */
function tolerancia(palavra: string): number {
  return palavra.length <= 3 ? 0 : palavra.length <= 6 ? 1 : 2;
}

const naVitrine = (products: readonly SearchableProduct[]) =>
  products.filter((p) => p.status === undefined || p.status === 'publicado');

/** Termos parecidos com a palavra, do mais próximo ao mais distante. Só há o que corrigir se ela não existir na loja. */
function parecidos(palavra: string, termos: string[]): string[] {
  const limite = tolerancia(palavra);
  return termos
    .map((termo) => ({ termo, d: distancia(palavra, normalizeText(termo)) }))
    .filter((x) => x.d <= limite)
    .sort((a, b) => a.d - b.d)
    .map((x) => x.termo);
}

/**
 * A busca com as palavras erradas corrigidas ("camiza de lino" vira "camisa de linho"), pelas palavras das peças
 * publicadas. null = nada a corrigir, ou nenhuma palavra parecida.
 */
export function correcaoDaBusca(products: readonly SearchableProduct[], query: string): string | null {
  const pecas = naVitrine(products);
  // Etiquetas e nomes vêm antes da categoria: guardam os acentos ("calça", não "calca"). As cores fecham a lista.
  const termos = [
    ...pecas.flatMap((p) => [...p.tags, ...p.name.toLowerCase().split(/\s+/), p.category, p.brand]),
    ...pecas.flatMap((p) => coresDe(p).map((c) => c.toLowerCase())),
  ];
  let corrigiu = false;
  const frase = query
    .trim()
    .split(/\s+/)
    .map((palavra) => {
      const n = normalizeText(palavra);
      if (!n || LIGACOES.has(n) || pecas.some((p) => searchScore(p, n) > 0)) return palavra;
      const certa = parecidos(n, termos)[0];
      if (!certa) return palavra;
      corrigiu = true;
      return certa;
    });
  return corrigiu ? frase.join(' ') : null;
}

/**
 * Termos próximos da busca, sem inventar estoque: a frase corrigida; as categorias, marcas e etiquetas que começam
 * igual (a partir de três letras) ou diferem por um erro de digitação; e a categoria das peças achadas pelo termo.
 */
export function suggestionsFor(products: readonly SearchableProduct[], query: string): string[] {
  const pecas = naVitrine(products);
  const buscadas = palavras(query);
  const termos = Array.from(new Set([...pecas.map((p) => p.category), ...pecas.map((p) => p.brand), ...pecas.flatMap((p) => p.tags)]));
  // Cor digitada com erro ("caramello") também tem conserto; cor certa já traz as peças e dispensa sugestão.
  const cores = Array.from(new Set(pecas.flatMap(coresDe))).filter((c) => !termos.some((t) => normalizeText(t) === normalizeText(c)));
  const sugestoes: string[] = [];

  const frase = buscadas.length > 1 ? correcaoDaBusca(pecas, query) : null;
  if (frase) sugestoes.push(frase);

  for (const palavra of buscadas) {
    if (pecas.some((p) => searchScore(p, palavra) > 0)) {
      if (palavra.length >= 3) sugestoes.push(...termos.filter((t) => combina(palavra, normalizeText(t))));
    } else sugestoes.push(...parecidos(palavra, [...termos, ...cores]));
  }

  // Quem busca pela marca já recebe o grupo de marcas: a categoria só ajuda quando o termo descreve a peça.
  const daPeca = (p: SearchableProduct, palavra: string) => [p.name, ...p.tags].flatMap(palavras).some((w) => combina(palavra, w));
  if (buscadas.length > 0) sugestoes.push(...pecas.filter((p) => buscadas.every((w) => daPeca(p, w))).map((p) => p.category));

  return Array.from(new Set(sugestoes)).slice(0, 6);
}

/**
 * Nomes de uma lista (as seções da loja, por exemplo) que a busca cita: pelo começo da palavra, a partir de três
 * letras, no plural, no outro gênero ("masculina") ou com erro de digitação ("masculno").
 */
export function nomesCitados(query: string, nomes: readonly string[]): string[] {
  const buscadas = palavras(query).filter((w) => w.length >= 3);
  return nomes.filter((nome) => {
    const n = normalizeText(nome);
    return buscadas.some((w) => combinaAtributo(w, n) || parecidos(w, [n]).length > 0);
  });
}
