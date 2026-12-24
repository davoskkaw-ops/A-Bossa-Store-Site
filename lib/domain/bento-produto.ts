// Resposta do Bento sobre peças. Só fala das peças que a pergunta cita, e só diz que há estoque na cor, no tamanho ou
// no volume perguntado quando essa variação tem unidade livre. A busca da loja (searchScore) segue outra regra.
import type { Product, Variant } from '@/lib/data/types';
import { normalizeText } from './catalog';
import { formatBRL } from './money';
import { availableOf } from './stock';

const VAZIAS = new Set(
  (
    'a o as os um uma uns umas de do da dos das no na nos nas em ao e ou com sem para pra por que qual quais quanto quantos quantas ' +
    'custa custam preco precos valor tem ter temos voce voces ha existe tamanho tamanhos medida medidas numero cor cores estoque disponivel ' +
    'disponiveis esta estao sao ser algo alguma algum algumas alguns peca pecas roupa roupas quero queria gostaria preciso ver mostrar mostra ' +
    'procuro comprar loja ainda ai favor me eu meu minha material feito feita oi ola bom boa dia tarde noite reais ate mais menos outro outra nao sim cm'
  ).split(' '),
);
const TAMANHO_RE = /^(pp|p|m|g|gg|xg|xxg|xs|s|l|xl|xxl|u|3[2-9]|4\d|5[0-6])$/;
const VOLUME_RE = /(\d+)\s*ml\b/gi;
/** "até 150 reais", "R$ 99,90": valor em dinheiro, que não é tamanho. */
const VALOR_RE = /r\$\s*\d+(?:[.,]\d+)*|\d+(?:[.,]\d+)*\s*rea(?:is|l)\b/gi;
/** Começo do nome de cores que a loja pode não ter: a resposta diz que não há, em vez de ignorar a cor pedida. */
const OUTRAS_CORES = /^(azul|azui|pret|branc|vermelh|verde|rosa|cinza|bege|amarel|marro|nude|vinho|lilas|rox|laranja|prata|dourad)/;
/** Tipos de peça que a loja pode não ter: a resposta diz que não há, em vez de "não entendi". */
const OUTRAS_PECAS =
  'sapato tenis sandalia chinelo saia short bermuda calca jeans casaco jaqueta moletom sueter terno gravata lenco cachecol macacao regata ' +
  'camiseta polo cardigan biquini maio sunga pijama cueca sutia chapeu bone oculos colar brinco anel pulseira carteira mochila mala';
const MAXIMO = 3;

interface Pedido {
  termos: string[];
  /** Cores como a pessoa escreveu. */
  cores: string[];
  tamanhos: string[];
  volumes: string[];
}

/** Sem acento, sem maiúscula e sem o "s" do plural, para "Calças" e "calça" serem a mesma palavra. */
const raiz = (palavra: string) => normalizeText(palavra).replace(/(?<=...)s$/, '');
const palavras = (texto: string) => texto.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const lista = (itens: string[], ligacao = 'e') => (itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} ${ligacao} ${itens[itens.length - 1]}`);
const unicos = <T>(itens: (T | undefined)[]) => [...new Set(itens.filter((i): i is T => i !== undefined))];

function lerPedido(texto: string, products: Product[]): Pedido {
  const variantes = products.flatMap((p) => p.variants);
  const coresDaLoja = new Set(variantes.flatMap((v) => (v.color ? [raiz(v.color)] : [])));
  // Peça com numeração (cinto 90): qualquer número da mesma ordem é um tamanho perguntado, exista ou não.
  const numeros = variantes.flatMap((v) => (/^\d+$/.test(v.size ?? '') ? [Number(v.size)] : []));
  const ehTamanho = (s: string) => TAMANHO_RE.test(s) || (/^\d{2,3}$/.test(s) && numeros.some((n) => Math.abs(n - Number(s)) <= 20));
  const pedido: Pedido = { termos: [], cores: [], tamanhos: [], volumes: [...texto.matchAll(VOLUME_RE)].map((m) => `${m[1]} ml`) };
  palavras(texto.replace(VOLUME_RE, ' ').replace(VALOR_RE, ' ')).forEach((palavra) => {
    const simples = normalizeText(palavra);
    if (ehTamanho(simples)) pedido.tamanhos.push(simples.toUpperCase());
    else if (VAZIAS.has(simples)) return;
    else if (coresDaLoja.has(raiz(palavra)) || OUTRAS_CORES.test(simples)) pedido.cores.push(palavra);
    else pedido.termos.push(raiz(palavra));
  });
  return pedido;
}

const nomeTem = (p: Product, palavra: string) => palavras(p.name).some((n) => raiz(n) === raiz(palavra));

const tipoDaPeca = (p: Product) => [raiz(palavras(p.name)[0] ?? ''), raiz(p.category)];
const palavrasDaPeca = (p: Product) => new Set([...tipoDaPeca(p), ...palavras(p.name).map(raiz), ...p.tags.map(raiz)]);

/** Peças citadas. Quem diz o tipo ("camisa") não recebe peça de outro tipo só porque o tecido é o mesmo. */
function pecasCitadas(products: Product[], termos: string[]): Product[] {
  const citadas = products.map((p) => {
    const tipo = tipoDaPeca(p);
    const todas = palavrasDaPeca(p);
    return { p, achados: termos.filter((t) => todas.has(t)), doTipo: termos.some((t) => tipo.includes(t)) };
  });
  const comTipo = citadas.some((c) => c.doTipo);
  const possiveis = citadas.filter((c) => (comTipo ? c.doTipo : c.achados.length > 0));
  // "camisa de linho" fica só com a camisa: quem combina com menos palavras das mesmas sai.
  return possiveis
    .filter((c) => !possiveis.some((o) => o.achados.length > c.achados.length && c.achados.every((t) => o.achados.includes(t))))
    .map((c) => c.p);
}

/** Variações que atendem ao pedido. A cor que faz parte do nome ("perfume marfim") já foi atendida pela peça. */
function variacoes(p: Product, pedido: Pedido): Variant[] {
  const cores = pedido.cores.filter((c) => !nomeTem(p, c));
  return p.variants.filter(
    (v) =>
      (cores.length === 0 || cores.some((c) => v.color && raiz(v.color) === raiz(c))) &&
      (pedido.tamanhos.length === 0 || (!!v.size && pedido.tamanhos.includes(v.size))) &&
      (pedido.volumes.length === 0 || (!!v.volume && pedido.volumes.includes(v.volume))),
  );
}

const livres = (vs: Variant[]) => vs.filter((v) => availableOf(v) > 0);

/** "Marfim (PP, P e M) e Areia (G)", "50 ml e 100 ml" ou vazio, quando a peça não tem variação. */
function resumo(vs: Variant[]): string {
  const cores = unicos(vs.map((v) => v.color));
  const medidas = (x: Variant[]) => lista(unicos(x.map((v) => v.size ?? v.volume)));
  if (cores.length === 0) return medidas(vs);
  return lista(
    cores.map((cor) => {
      const m = medidas(vs.filter((v) => v.color === cor));
      return m ? `${cor} (${m})` : cor;
    }),
  );
}

function frase(p: Product, pedido: Pedido, detalhada: boolean): string {
  const inicio = `${p.name}, ${formatBRL(p.priceCents)}:`;
  const pedidas = variacoes(p, pedido);
  const comEstoque = livres(pedidas);
  if (comEstoque.length > 0) {
    const quais = detalhada ? resumo(comEstoque) : '';
    return `${inicio} com estoque${quais ? ` em ${quais}` : ''}.`;
  }
  const cores = pedido.cores.filter((c) => !nomeTem(p, c));
  const pediu = [
    lista(cores.map((c) => p.variants.find((v) => v.color && raiz(v.color) === raiz(c))?.color ?? c), 'ou'),
    pedido.tamanhos.length > 0 ? `tamanho ${lista(pedido.tamanhos, 'ou')}` : '',
    lista(pedido.volumes, 'ou'),
  ].filter(Boolean).join(', ');
  if (!pediu) return `${inicio} sem estoque no momento.`;
  // Primeiro o que existe na cor perguntada; se não houver, o que existe na peça.
  const naCor = cores.length > 0 ? livres(variacoes(p, { ...pedido, tamanhos: [], volumes: [] })) : [];
  const outras = resumo(naCor.length > 0 ? naCor : livres(p.variants));
  return `${inicio} ${pedidas.length > 0 ? `${pediu}, sem estoque no momento` : `não há ${pediu}`}.${outras ? ` Há em ${outras}.` : ''}`;
}

export interface RespostaDeProduto {
  text: string;
  actions: { label: string; href: string }[];
}

const naVitrine = (products: Product[]) => products.filter((p) => p.status === 'publicado');

/**
 * A pergunta é sobre uma peça, mesmo sem "tamanho", "preço" ou "estoque": cita um tipo de peça ("tem blusa?", "polo") ou
 * é feita só de palavras do catálogo ("seda", "bolsa caramelo"). Frase com palavra de fora ("vocês servem café?") não conta.
 */
export function citaPeca(products: Product[], texto: string): boolean {
  const publicadas = naVitrine(products);
  const pedido = lerPedido(texto, publicadas);
  if (pedido.termos.length === 0) return pedido.cores.length + pedido.volumes.length > 0;
  const tipos = new Set([...palavras(OUTRAS_PECAS).map(raiz), ...products.flatMap(tipoDaPeca)]);
  if (pedido.termos.some((t) => tipos.has(t))) return true;
  const conhecidas = new Set(publicadas.flatMap((p) => [...palavrasDaPeca(p)]));
  return pedido.termos.every((t) => conhecidas.has(t));
}

/** null quando a pergunta não cita peça, cor, tamanho nem volume: falta saber qual peça a pessoa quer ver. */
export function responderSobrePecas(products: Product[], texto: string): RespostaDeProduto | null {
  const publicadas = naVitrine(products);
  const pedido = lerPedido(texto, publicadas);
  const especifica = pedido.cores.length + pedido.tamanhos.length + pedido.volumes.length > 0;
  if (pedido.termos.length === 0 && !especifica) return null;

  let pecas: Product[];
  if (pedido.termos.length > 0) {
    pecas = pecasCitadas(publicadas, pedido.termos);
    // "perfume marfim" é o que tem marfim no nome, e não o outro perfume.
    const comCorNoNome = pecas.filter((p) => pedido.cores.some((c) => nomeTem(p, c)));
    pecas = pecas.filter((p) => comCorNoNome.includes(p) || !comCorNoNome.some((o) => o.category === p.category));
  } else {
    pecas = publicadas.filter((p) => livres(variacoes(p, pedido)).length > 0);
  }
  if (pecas.length === 0) {
    return {
      text: 'Não encontrei essa peça na loja agora. Fale com a equipe para conferir.',
      actions: [{ label: 'Fale conosco', href: '/ajuda#contato' }],
    };
  }
  const mostradas = pecas.slice(0, MAXIMO);
  const detalhada = especifica || mostradas.length === 1;
  return {
    text: [...mostradas.map((p) => frase(p, pedido, detalhada)), ...(detalhada ? [] : ['Confirme tamanho e cor na página da peça.'])].join(' '),
    actions: mostradas.map((p) => ({ label: p.name, href: `/produto/${p.slug}` })),
  };
}
