// Catálogo, estoque, vitrine, looks, promoções, configurações, financeiro e indicadores do painel (ADMIN 01).
// Funções puras sobre StoreState (sem acesso direto ao repositório), por isso podem ser usadas também
// nas telas para prévias. A escrita e a checagem de papel ficam em app/actions/admin.ts.
// Restauração de versão: cada edição grava a versão anterior no audit (marcador ##v=) e pode ser revertida.
import type {
  ArtKind,
  AuditEntry,
  Coupon,
  Department,
  Enquadramento,
  HeroMoment,
  Look,
  LookHotspot,
  LookVersao,
  OptionKey,
  PosicaoFoto,
  Product,
  ProductImage,
  ProductStatus,
  StockMovement,
  StoreState,
  Variant,
} from '@/lib/data/types';
import { fotoParaAbertura, pendenciasDaAbertura, recorteDaPeca, recortePreparado, type PecaDaAbertura } from '@/lib/domain/abertura';
import { contestacaoAberta } from '@/lib/domain/contestacao';
import { computeTotals, type Totals } from '@/lib/domain/pricing';
import { custosDoItem, diferencaRecebidaCents, estimatedProfitCents, movimentoDoPedido, suggestPrice, valorDaVendaCents, type PriceSuggestion } from '@/lib/domain/finance';
import { ENQUADRAMENTO_PADRAO, enquadramentoValido, pontoDentroDaImagem, posicaoFotoDe, posicaoFotoValida } from '@/lib/domain/framing';
import { parseBRLToCents } from '@/lib/domain/money';
import { normalizeText } from '@/lib/domain/catalog';
import { lerImagemEnviada } from '@/lib/domain/imagem';
import { RECORTE_COM_FUNDO } from '@/lib/domain/recorte';
import { availableOf } from '@/lib/domain/stock';
import { estaNaFilaExpedicao, falha, motivoValido, ok, type Resultado } from './fulfillment';

export const ART_LABEL: Record<ArtKind, string> = {
  camisa: 'Camisa',
  camiseta: 'Camiseta',
  blazer: 'Blazer',
  calca: 'Calça',
  vestido: 'Vestido',
  bolsa: 'Bolsa',
  relogio: 'Relógio',
  perfume: 'Perfume',
  acessorio: 'Acessório',
  cinto: 'Cinto',
};
export const ART_KINDS = Object.keys(ART_LABEL) as ArtKind[];
export const DEPARTMENT_LABEL: Record<Department, string> = {
  feminino: 'Feminino',
  masculino: 'Masculino',
  complementos: 'Complementos',
};
export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  rascunho: 'Rascunho',
  publicado: 'Publicado',
  arquivado: 'Arquivado',
};
export const OPTION_LABEL: Record<OptionKey, string> = { color: 'Cor', size: 'Tamanho', volume: 'Volume' };
const DEPARTMENTS = Object.keys(DEPARTMENT_LABEL) as Department[];
const PRODUCT_STATUSES = Object.keys(PRODUCT_STATUS_LABEL) as ProductStatus[];
const OPTION_KEYS = Object.keys(OPTION_LABEL) as OptionKey[];

export type Erros = Record<string, string>;
const VERSAO = ' ##v=';
const DIA_MS = 86_400_000;

function novoId(prefixo: string): string {
  return `${prefixo}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function auditar(state: StoreState, area: AuditEntry['area'], actor: string, texto: string, now: Date, versao?: unknown) {
  const sufixo = versao === undefined ? '' : `${VERSAO}${JSON.stringify(versao)}`;
  state.audit.push({ at: now.toISOString(), actor, area, text: `${texto}${sufixo}` });
}

/** Texto para exibir no histórico (sem o snapshot da versão). */
export function textoAuditoria(texto: string): string {
  const i = texto.indexOf(VERSAO);
  return i >= 0 ? texto.slice(0, i) : texto;
}

export function ultimaVersao<T>(state: StoreState, prefixo: string): T | null {
  for (let i = state.audit.length - 1; i >= 0; i--) {
    const e = state.audit[i];
    const i2 = e.text.indexOf(VERSAO);
    if (i2 >= 0 && e.text.startsWith(prefixo)) {
      try {
        return JSON.parse(e.text.slice(i2 + VERSAO.length)) as T;
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function temVersaoAnterior(state: StoreState, prefixo: string): boolean {
  return ultimaVersao(state, prefixo) !== null;
}

/** Mudanças feitas fora do formulário aberto, que trocam os valores que ele mostra. */
const REPOSICOES = ['versão anterior', 'rascunho descartado', 'arquivado ('];

/**
 * Data da última restauração registrada com o prefixo. O formulário aberto repõe os campos quando ela muda:
 * sem isso, salvar depois de restaurar devolveria à loja o que foi descartado.
 */
export function ultimaReposicao(state: StoreState, prefixo: string): string {
  for (let i = state.audit.length - 1; i >= 0; i--) {
    const { at, text } = state.audit[i];
    if (REPOSICOES.some((r) => text.startsWith(`${prefixo} ${r}`))) return at;
  }
  return '';
}

/** Histórico de um registro, do mais recente ao mais antigo, sem os dados das versões. */
export function historicoDe(state: StoreState, prefixo: string, limite = 10): Pick<AuditEntry, 'at' | 'actor' | 'text'>[] {
  return state.audit
    .filter((e) => e.text.startsWith(prefixo))
    .slice(-limite)
    .reverse()
    .map((e) => ({ at: e.at, actor: e.actor, text: textoAuditoria(e.text).slice(prefixo.length).trim() }));
}

const round4 = (n: number) => Math.round(n * 10000) / 10000;

export function slugify(texto: string): string {
  const s = normalizeText(texto).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  return s || 'produto';
}

function slugUnico(state: StoreState, base: string): string {
  let slug = base;
  let n = 2;
  while (state.products.some((p) => p.slug === slug)) slug = `${base}-${n++}`;
  return slug;
}

function skusEmUso(state: StoreState, excetoProdutoId?: string): Set<string> {
  return new Set(state.products.filter((p) => p.id !== excetoProdutoId).flatMap((p) => p.variants.map((v) => v.sku)));
}

// ---------------------------------------------------------------- Produtos

export interface ProdutoVarianteInput {
  sku: string;
  color: string;
  size: string;
  volume: string;
  stock: number;
  /** Estoque que a tela mostrava ao abrir. Só o valor digitado diferente dele conta como mudança. Ausente = variação nova. */
  estoqueMostrado?: number;
  /** Peso em gramas (texto do formulário). Ausente = manter o valor atual; vazio = sem peso. */
  weightText?: string;
  /** Dimensões da embalagem em cm, no formato LxCxA (por exemplo 30x20x5). */
  dimensionsText?: string;
  /** Estoque mínimo desta variação. Vazio = vale o limiar global. */
  minStockText?: string;
}

/** Peso em gramas: undefined = não informado, null = inválido. */
export function lerPesoGramas(t: string | undefined): number | null | undefined {
  if (t === undefined || !t.trim()) return undefined;
  const n = Number(t.trim().replace(',', '.'));
  return Number.isInteger(n) && n > 0 && n <= 100000 ? n : null;
}

/** Dimensões LxCxA em cm: undefined = não informado, null = inválido. */
export function lerDimensoesCm(t: string | undefined): { length: number; width: number; height: number } | null | undefined {
  if (t === undefined || !t.trim()) return undefined;
  const m = t.trim().toLowerCase().replace(/\s/g, '').replace(',', '.').match(/^(\d+(?:\.\d)?)x(\d+(?:\.\d)?)x(\d+(?:\.\d)?)$/);
  if (!m) return null;
  const [length, width, height] = m.slice(1).map(Number);
  const cabe = (n: number) => n > 0 && n <= 200;
  if (!cabe(length) || !cabe(width) || !cabe(height)) return null;
  return { length, width, height };
}

/** Estoque mínimo: undefined = não informado, null = inválido. */
export function lerEstoqueMinimo(t: string | undefined): number | null | undefined {
  if (t === undefined || !t.trim()) return undefined;
  const n = Number(t.trim());
  return Number.isInteger(n) && n >= 0 && n <= 99999 ? n : null;
}

export interface ProdutoImagemInput {
  alt: string;
  art: ArtKind;
  kind: 'frente' | 'corpo';
  placeholder: boolean;
  /** Fotografia: caminho-base de /fotos ou imagem enviada pelo painel (data:image/...). Ausente = sem foto. */
  src?: string;
  /** Cor da peça mostrada na foto. Vazio = vale para todas as cores. */
  color?: string;
  /** Recorte com transparência real. */
  recorte?: boolean;
  /** Medidas em pixels lidas no aparelho, para a tela. O que fica gravado é o que o servidor lê do arquivo. */
  width?: number;
  height?: number;
  /** Uso autorizado em conteúdo. Ausente = manter o que a foto já tem. */
  autorizada?: boolean;
}

export type RecorteInput = Pick<ProdutoImagemInput, 'alt' | 'src' | 'color' | 'width' | 'height' | 'autorizada'>;

/** Confere a transparência de uma foto recortada. Só existe no servidor: quem salva a peça entrega. */
export type ConferirRecorte = (dataUrl: string) => { ok: true; width: number; height: number } | { ok: false; erro: string };

/** Limite de uma foto enviada pelo painel (texto da imagem já comprimida no navegador). */
export const FOTO_ENVIADA_MAX_CHARS = 900_000;

/** Uma fotografia aceita: arquivo do conjunto da loja ou imagem enviada pelo painel. */
export function fotoAceita(src: string): boolean {
  if (/^\/fotos\/[a-z0-9\-/]+$/.test(src)) return true;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src) && src.length <= FOTO_ENVIADA_MAX_CHARS;
}

export interface ProdutoInput {
  id?: string;
  name: string;
  brand: string;
  description: string;
  details: string;
  care: string;
  /** Caimento (vestuário). Texto livre; vazio = não cadastrado. */
  fit?: string;
  /** Família olfativa (perfumes). */
  olfactoryFamily?: string;
  /** Material principal (relógios e acessórios). */
  material?: string;
  /** Diâmetro da caixa em milímetros, como digitado (relógios). */
  diameterMm?: string;
  category: ArtKind;
  department: Department;
  unisex: boolean;
  isNew: boolean;
  tags: string;
  optionKeys: OptionKey[];
  priceText: string;
  costText: string;
  status: ProductStatus;
  variants: ProdutoVarianteInput[];
  images: ProdutoImagemInput[];
  /** Foto recortada para a abertura. Ausente = manter a que a peça tem; null = tirar. */
  recorte?: RecorteInput | null;
  motivoEstoque?: string;
  /** Despesas unitárias em reais (texto). Vazio = zero. */
  unitExpenseText?: string;
  /** A expedição passa a pedir a foto da proteção aplicada nos pedidos com esta peça. */
  needsProtection?: boolean;
}

/** Campos opcionais da peça: só entram quando preenchidos. Diâmetro precisa ser um número inteiro entre 10 e 100 mm. */
function atributosOpcionais(input: ProdutoInput): Partial<Pick<Product, 'fit' | 'olfactoryFamily' | 'material' | 'diameterMm'>> {
  const out: Partial<Pick<Product, 'fit' | 'olfactoryFamily' | 'material' | 'diameterMm'>> = {};
  const fit = input.fit?.trim();
  const familia = input.olfactoryFamily?.trim();
  const material = input.material?.trim();
  const diametro = Number((input.diameterMm ?? '').trim());
  if (fit) out.fit = fit;
  if (familia) out.olfactoryFamily = familia;
  if (material) out.material = material;
  if (Number.isInteger(diametro) && diametro >= 10 && diametro <= 100) out.diameterMm = diametro;
  return out;
}

/** Resposta do formulário da peça. `estoques` traz o físico atual de cada código, para a tela não seguir com o antigo. */
export type ResultadoProduto = Resultado & { estoques?: Record<string, number> };

const estoquesDe = (variantes: Variant[]) => Object.fromEntries(variantes.map((v) => [v.sku, v.stock]));

/** Foto recortada como a peça vai guardar. Foto nova ganha código novo; a mesma foto mantém o dela. */
function lerRecorte(input: ProdutoInput, atual: ProductImage | undefined, erros: Erros, conferir: ConferirRecorte): ProductImage | undefined {
  if (input.recorte === undefined) return atual;
  if (input.recorte === null) return undefined;
  const { alt, color, src = '', autorizada } = input.recorte;
  if (!alt.trim()) erros['recorte.alt'] = 'Descreva a foto recortada (texto alternativo).';
  const mesma = atual?.src === src ? atual : undefined;
  const conferida = mesma ? { ok: true as const, width: mesma.width, height: mesma.height } : conferir(src);
  if (!conferida.ok) {
    erros.recorte = conferida.erro;
    return undefined;
  }
  return {
    id: mesma?.id ?? novoId('recorte'),
    kind: 'frente',
    alt: alt.trim(),
    art: input.category,
    placeholder: false,
    src,
    recorte: true,
    paraAbertura: true,
    width: conferida.width,
    height: conferida.height,
    ...(color?.trim() ? { color: color.trim() } : {}),
    ...(autorizada ?? mesma?.autorizada ? { autorizada: true } : {}),
  };
}

/** Registra quantas fotos ganharam ou perderam a autorização de uso. Foto que saiu da peça não conta como retirada. */
function auditarAutorizacao(state: StoreState, id: string, antes: ProductImage[], depois: ProductImage[], actor: string, now: Date) {
  const autorizada = (lista: ProductImage[], src?: string) => lista.find((i) => i.src === src)?.autorizada === true;
  const mudaram = depois.filter((i) => i.src && (i.autorizada === true) !== autorizada(antes, i.src));
  const fotos = (n: number) => `${n} ${n === 1 ? 'foto' : 'fotos'}`;
  const dadas = mudaram.filter((i) => i.autorizada).length;
  const retiradas = mudaram.length - dadas;
  if (dadas) auditar(state, 'produtos', actor, `Produto ${id}: uso em conteúdo autorizado em ${fotos(dadas)}.`, now);
  if (retiradas) auditar(state, 'produtos', actor, `Produto ${id}: autorização de uso em conteúdo retirada de ${fotos(retiradas)}.`, now);
}

/** Sem quem confira a transparência, nenhuma foto recortada nova é aceita. */
const SEM_CONFERENCIA: ConferirRecorte = () => ({ ok: false, erro: RECORTE_COM_FUNDO });

export function salvarProduto(state: StoreState, input: ProdutoInput, actor: string, now: Date, conferirRecorte = SEM_CONFERENCIA): ResultadoProduto {
  const atual = input.id ? state.products.find((p) => p.id === input.id) : undefined;
  if (input.id && !atual) return falha('Produto não encontrado.');
  const erros: Erros = {};

  const nome = input.name.trim();
  if (!nome) erros.name = 'Informe o título do produto.';
  else if (nome.length > 120) erros.name = 'O título tem no máximo 120 caracteres.';
  if (!input.brand.trim()) erros.brand = 'Informe a marca.';
  if (!input.description.trim()) erros.description = 'Informe a descrição.';
  if (!ART_KINDS.includes(input.category)) erros.category = 'Escolha a categoria.';
  if (!DEPARTMENTS.includes(input.department)) erros.department = 'Escolha o departamento.';
  if (!PRODUCT_STATUSES.includes(input.status)) erros.status = 'Escolha o status.';

  const preco = parseBRLToCents(input.priceText);
  if (preco === null || preco <= 0) erros.priceText = 'Informe o preço em reais, por exemplo 189,00.';
  let custo: number | undefined;
  if (input.costText.trim()) {
    const c = parseBRLToCents(input.costText);
    if (c === null) erros.costText = 'Custo inválido. Use reais, por exemplo 72,00.';
    else custo = c;
  }
  let despesa: number | undefined;
  if (input.unitExpenseText?.trim()) {
    const d = parseBRLToCents(input.unitExpenseText);
    if (d === null || d < 0) erros.unitExpenseText = 'Despesa unitária inválida. Use reais, por exemplo 4,50.';
    else despesa = d;
  }

  const optionKeys = input.optionKeys.filter((k, i, arr) => OPTION_KEYS.includes(k) && arr.indexOf(k) === i);
  const outrosSkus = skusEmUso(state, atual?.id);
  const vistos = new Set<string>();
  const estoqueAtual = (sku: string) => atual?.variants.find((x) => x.sku === sku)?.stock ?? 0;
  const mudouNaTela = (v: ProdutoVarianteInput) => v.stock !== (v.estoqueMostrado ?? 0);
  let telaDesatualizada = false;
  if (input.variants.length === 0) erros.variants = 'Cadastre pelo menos uma variação.';
  input.variants.forEach((v, i) => {
    const sku = v.sku.trim().toUpperCase();
    const base = `variants.${i}`;
    if (!/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(sku)) erros[`${base}.sku`] = 'SKU com 2 a 40 letras, números ou hífen.';
    else if (vistos.has(sku) || outrosSkus.has(sku)) erros[`${base}.sku`] = 'Este SKU já existe. Cada variação precisa de um SKU único.';
    vistos.add(sku);
    if (!Number.isInteger(v.stock) || v.stock < 0 || v.stock > 99999) {
      erros[`${base}.stock`] = 'Estoque físico: número inteiro de 0 a 99999.';
    }
    if (lerPesoGramas(v.weightText) === null) erros[`${base}.weight`] = 'Peso em gramas: número inteiro de 1 a 100000.';
    if (lerDimensoesCm(v.dimensionsText) === null) erros[`${base}.dimensions`] = 'Dimensões no formato LxCxA em cm, por exemplo 30x20x5.';
    if (lerEstoqueMinimo(v.minStockText) === null) erros[`${base}.minStock`] = 'Estoque mínimo: número inteiro de 0 a 99999.';
    for (const k of optionKeys) {
      const campo = k === 'color' ? v.color : k === 'size' ? v.size : v.volume;
      if (!campo.trim()) erros[`${base}.${k}`] = `Preencha ${OPTION_LABEL[k].toLowerCase()} desta variação.`;
    }
  });

  if (atual) {
    const novosSkus = new Set(input.variants.map((v) => v.sku.trim().toUpperCase()));
    for (const av of atual.variants) {
      if (!novosSkus.has(av.sku) && (av.reserved > 0 || av.stock > 0)) {
        erros.variants = `A variação ${av.sku} tem estoque ou reservas. Zere o estoque em Estoque antes de remover.`;
      }
    }
    let mudouEstoque = false;
    input.variants.forEach((v, i) => {
      const av = atual.variants.find((x) => x.sku === v.sku.trim().toUpperCase());
      if (!av || !mudouNaTela(v)) return;
      mudouEstoque = true;
      const campo = `variants.${i}.stock`;
      const mostrado = v.estoqueMostrado ?? 0;
      if (av.stock !== mostrado) {
        telaDesatualizada = true;
        const nomeDaVariacao = [av.color, av.size, av.volume].filter(Boolean).join(', ') || av.sku;
        erros[campo] = `O estoque de ${nomeDaVariacao} mudou de ${mostrado} para ${av.stock} enquanto esta tela estava aberta. Confira e salve de novo.`;
      } else if (!erros[campo] && v.stock < av.reserved) {
        erros[campo] = `O estoque não pode ficar abaixo do reservado (${av.reserved}).`;
      }
    });
    if (mudouEstoque && (input.motivoEstoque ?? '').trim().length < 3) {
      erros.motivoEstoque = 'Houve mudança no estoque físico: informe o motivo.';
    }
  }

  const id = atual?.id ?? novoId('p');
  const comuns = atual?.images.filter((im) => !im.paraAbertura) ?? [];
  const imagens: ProductImage[] = input.images.map((im, i) => {
    if (!im.alt.trim()) erros[`images.${i}.alt`] = 'Descreva a imagem (texto alternativo).';
    if (!ART_KINDS.includes(im.art)) erros[`images.${i}.art`] = 'Tipo de peça inválido.';
    const src = im.src?.trim() || undefined;
    const anterior = src ? comuns.find((x) => x.src === src) : undefined;
    // Foto nova: tipo e medidas vêm do arquivo. Foto dos arquivos da loja mantém o que o cadastro declara.
    const lida = src?.startsWith('data:') && !anterior?.width ? lerImagemEnviada(src) : anterior;
    if (src && (!fotoAceita(src) || lida === null)) erros[`images.${i}.src`] = 'Foto inválida ou grande demais. Envie JPG, PNG ou WebP.';
    const cor = im.color?.trim() || undefined;
    return {
      id: comuns[i]?.id ?? `${id}-img-${i + 1}`,
      kind: im.kind === 'corpo' ? 'corpo' : 'frente',
      alt: im.alt.trim(),
      art: im.art,
      // Marcada = foto de exemplo, ainda sem a foto real da peça. Sem fotografia, a linha é só um lugar reservado.
      placeholder: !src || !!im.placeholder,
      ...(src ? { src } : {}),
      ...(cor ? { color: cor } : {}),
      ...(lida?.width && lida.height ? { width: lida.width, height: lida.height } : {}),
      ...(src && (im.autorizada ?? anterior?.autorizada) ? { autorizada: true } : {}),
      // Foto comum enviada pelo painel tem fundo: só vale como recorte a que passa pela conferência, no campo próprio.
      ...(src && im.recorte && !src.startsWith('data:') ? { recorte: true } : {}),
    };
  });
  const recorteAnterior = atual && fotoParaAbertura(atual);
  const recorte = lerRecorte(input, recorteAnterior, erros, conferirRecorte);
  if (recorte) imagens.push(recorte);
  if (input.status === 'publicado' && !imagens.some((im) => im.src)) {
    erros.images = 'Produto publicado precisa de pelo menos uma fotografia.';
  }

  if (Object.keys(erros).length > 0) {
    const erro = telaDesatualizada
      ? 'O estoque mudou enquanto esta tela estava aberta. Nada foi salvo ainda: confira os campos destacados e salve de novo.'
      : 'Revise os campos destacados.';
    return { ok: false, erro, erros, ...(atual ? { estoques: estoquesDe(atual.variants) } : {}) };
  }

  const variantes: Variant[] = input.variants.map((v) => {
    const sku = v.sku.trim().toUpperCase();
    const av = atual?.variants.find((x) => x.sku === sku);
    // Sem mudança na tela, vale o estoque de agora: uma venda com o formulário aberto não é desfeita.
    const out: Variant = { sku, stock: mudouNaTela(v) ? v.stock : estoqueAtual(sku), reserved: av?.reserved ?? 0 };
    const peso = v.weightText !== undefined ? lerPesoGramas(v.weightText) : av?.weightGrams;
    if (typeof peso === 'number') out.weightGrams = peso;
    const dimensoes = v.dimensionsText !== undefined ? lerDimensoesCm(v.dimensionsText) : av?.dimensionsCm;
    if (dimensoes) out.dimensionsCm = dimensoes;
    const minimo = v.minStockText !== undefined ? lerEstoqueMinimo(v.minStockText) : av?.minStock;
    if (typeof minimo === 'number') out.minStock = minimo;
    if (optionKeys.includes('color') && v.color.trim()) out.color = v.color.trim();
    if (optionKeys.includes('size') && v.size.trim()) out.size = v.size.trim();
    if (optionKeys.includes('volume') && v.volume.trim()) out.volume = v.volume.trim();
    return out;
  });

  const produto: Product = {
    id,
    slug: atual?.slug ?? slugUnico(state, slugify(nome)),
    name: nome,
    brand: input.brand.trim(),
    description: input.description.trim(),
    details: input.details.split('\n').map((s) => s.trim()).filter(Boolean),
    care: input.care.trim(),
    ...atributosOpcionais(input),
    category: input.category,
    department: input.department,
    unisex: input.unisex,
    isNew: input.isNew,
    status: input.status,
    tags: input.tags.split(',').map((s) => s.trim()).filter(Boolean),
    optionKeys,
    priceCents: preco as number,
    costCents: custo,
    unitExpenseCents: despesa,
    needsProtection: input.needsProtection || undefined,
    images: imagens,
    variants: variantes,
    createdAt: atual?.createdAt ?? now.toISOString(),
    updatedAt: now.toISOString(),
  };

  const motivoEstoque = input.motivoEstoque?.trim() ?? '';
  for (const { sku, stock } of variantes) {
    const delta = stock - estoqueAtual(sku);
    if (delta === 0) continue;
    const origem = atual ? 'Edição da peça' : 'Cadastro da peça';
    registrarMovimento(state, { sku, delta, tipo: 'ajuste', motivo: motivoEstoque ? `${origem}: ${motivoEstoque}` : origem, ator: actor, criadoEm: now.toISOString() });
  }

  if (atual) {
    const snapshot = structuredClone(atual);
    state.products[state.products.indexOf(atual)] = produto;
    auditar(state, 'produtos', actor, `Produto ${id}: editado (${nome}, ${PRODUCT_STATUS_LABEL[produto.status]}).`, now, snapshot);
    if (recorte?.src !== recorteAnterior?.src) {
      const feito = !recorte ? 'removida' : recorteAnterior ? 'trocada' : 'enviada';
      auditar(state, 'produtos', actor, `Produto ${id}: foto recortada para a abertura ${feito}.`, now);
    }
    auditarAutorizacao(state, id, snapshot.images, imagens, actor, now);
    for (const nv of variantes) {
      const av = snapshot.variants.find((x) => x.sku === nv.sku);
      if (av && av.stock !== nv.stock) {
        auditar(
          state,
          'estoque',
          actor,
          `Estoque ${nv.sku}: ajuste (${av.stock} → ${nv.stock}). Motivo: ${motivoEstoque}. Responsável: ${actor}.`,
          now,
        );
      }
    }
    return { ok: true, mensagem: 'Produto salvo.', id, estoques: estoquesDe(variantes) };
  }

  state.products.push(produto);
  auditar(state, 'produtos', actor, `Produto ${id}: criado como ${PRODUCT_STATUS_LABEL[produto.status].toLowerCase()} (${nome}).`, now);
  auditarAutorizacao(state, id, [], imagens, actor, now);
  return { ok: true, mensagem: 'Produto criado.', id };
}

export function duplicarProduto(state: StoreState, id: string, actor: string, now: Date): Resultado {
  const orig = state.products.find((p) => p.id === id);
  if (!orig) return falha('Produto não encontrado.');
  const novo = novoId('p');
  const usados = skusEmUso(state);
  const variants: Variant[] = orig.variants.map((v) => {
    const base = `${v.sku}-COPIA`;
    let sku = base;
    let n = 2;
    while (usados.has(sku)) sku = `${base}-${n++}`;
    usados.add(sku);
    return { ...v, sku, stock: 0, reserved: 0 };
  });
  const copia: Product = {
    ...structuredClone(orig),
    id: novo,
    slug: slugUnico(state, `${orig.slug}-copia`),
    name: `${orig.name} (cópia)`,
    status: 'rascunho',
    variants,
    images: orig.images.map((im, i) => ({ ...im, id: im.paraAbertura ? novoId('recorte') : `${novo}-img-${i + 1}` })),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  state.products.push(copia);
  auditar(state, 'produtos', actor, `Produto ${novo}: rascunho criado a partir de ${orig.name}. Estoque da cópia começa zerado.`, now);
  return { ok: true, mensagem: 'Rascunho criado. O estoque da cópia começa zerado.', id: novo };
}

/** Arquiva sem apagar: pedidos antigos guardam cópia do item e continuam válidos. */
export function arquivarProduto(state: StoreState, id: string, actor: string, now: Date): Resultado {
  const p = state.products.find((x) => x.id === id);
  if (!p) return falha('Produto não encontrado.');
  if (p.status === 'arquivado') return falha('Produto já está arquivado.');
  p.status = 'arquivado';
  p.updatedAt = now.toISOString();
  auditar(state, 'produtos', actor, `Produto ${id}: arquivado (${p.name}). Pedidos antigos mantêm a cópia do item.`, now);
  return ok('Produto arquivado.');
}

export function excluirRascunho(state: StoreState, id: string, actor: string, now: Date): Resultado {
  const p = state.products.find((x) => x.id === id);
  if (!p) return falha('Produto não encontrado.');
  if (p.status !== 'rascunho') return falha('Só é possível apagar rascunho. Produtos publicados ou arquivados ficam no histórico.');
  if (state.orders.some((o) => o.items.some((i) => i.productId === id))) {
    return falha('Este produto tem pedidos. Arquive-o em vez de apagar.');
  }
  const vinculos = [...state.hero, ...(state.heroDraft ?? []), ...state.looks.flatMap((l) => [...l.hotspots, ...(l.draft?.hotspots ?? [])])];
  if (vinculos.some((v) => v.productId === id)) {
    return falha('Este produto está na vitrine ou em um look. Remova o vínculo antes de apagar.');
  }
  state.products = state.products.filter((x) => x.id !== id);
  auditar(state, 'produtos', actor, `Produto ${id}: rascunho apagado (${p.name}).`, now);
  return ok('Rascunho apagado.');
}

export function restaurarVersaoProduto(state: StoreState, id: string, actor: string, now: Date): Resultado {
  const atual = state.products.find((p) => p.id === id);
  if (!atual) return falha('Produto não encontrado.');
  const anterior = ultimaVersao<Product>(state, `Produto ${id}:`);
  if (!anterior) return falha('Não há versão anterior registrada para este produto.');
  const novosSkus = new Set(anterior.variants.map((v) => v.sku));
  const removidas = atual.variants.filter((v) => !novosSkus.has(v.sku) && (v.stock > 0 || v.reserved > 0));
  if (removidas.length) return falha(`A versão anterior não tem ${removidas[0].sku}, que tem estoque. Ajuste o estoque antes.`);
  const porSku = new Map(atual.variants.map((v) => [v.sku, v]));
  const restaurado: Product = {
    ...anterior,
    id: atual.id,
    createdAt: atual.createdAt,
    updatedAt: now.toISOString(),
    variants: anterior.variants.map((v) => {
      const cur = porSku.get(v.sku);
      return { ...v, stock: cur ? cur.stock : 0, reserved: cur ? cur.reserved : 0 };
    }),
    images: anterior.images,
  };
  state.products[state.products.indexOf(atual)] = restaurado;
  auditar(state, 'produtos', actor, `Produto ${id}: versão anterior restaurada (estoque atual mantido).`, now, structuredClone(atual));
  return ok('Versão anterior restaurada. O estoque atual foi mantido.');
}

// ---------------------------------------------------------------- Estoque

export type TipoMovimento = 'entrada' | 'saida' | 'devolucao' | 'ajuste';
export const TIPO_MOVIMENTO_LABEL: Record<TipoMovimento, string> = {
  entrada: 'Entrada',
  saida: 'Saída',
  devolucao: 'Devolução',
  ajuste: 'Ajuste',
};

export interface AjusteEstoqueInput {
  productId: string;
  sku: string;
  tipo: TipoMovimento;
  delta: number;
  motivo: string;
}

function validarDelta(tipo: TipoMovimento, delta: number): string | null {
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 99999) return 'Quantidade: número inteiro diferente de zero.';
  if ((tipo === 'entrada' || tipo === 'devolucao') && delta < 0) return `${TIPO_MOVIMENTO_LABEL[tipo]} precisa ser positiva.`;
  if (tipo === 'saida' && delta > 0) return 'Saída precisa ser negativa.';
  return null;
}

/** Movimento de estoque por variação (item 22.8). Gravado na mesma escrita do ajuste. */
export function registrarMovimento(state: StoreState, m: Omit<StockMovement, 'id'>): void {
  state.stockMovements.push({ id: novoId('mov'), ...m });
}

export function ajustarEstoque(state: StoreState, input: AjusteEstoqueInput, actor: string, now: Date): Resultado {
  const erroMotivo = motivoValido(input.motivo);
  if (erroMotivo) return falha(erroMotivo);
  const erroDelta = validarDelta(input.tipo, input.delta);
  if (erroDelta) return falha(erroDelta);
  const prod = state.products.find((p) => p.id === input.productId);
  const v = prod?.variants.find((x) => x.sku === input.sku);
  if (!prod || !v) return falha('Variação não encontrada.');
  const novo = v.stock + input.delta;
  if (novo < 0) return falha(`A saída é maior que o estoque (${v.stock}).`);
  if (novo < v.reserved) return falha(`O estoque não pode ficar abaixo do reservado (${v.reserved}).`);
  const antes = v.stock;
  v.stock = novo;
  prod.updatedAt = now.toISOString();
  registrarMovimento(state, { sku: input.sku, delta: input.delta, tipo: input.tipo, motivo: input.motivo.trim(), ator: actor, criadoEm: now.toISOString() });
  const sinal = input.delta > 0 ? `+${input.delta}` : `${input.delta}`;
  auditar(
    state,
    'estoque',
    actor,
    `${input.sku}: ${TIPO_MOVIMENTO_LABEL[input.tipo].toLowerCase()} ${sinal} (${antes} → ${novo}). Motivo: ${input.motivo.trim()}. Responsável: ${actor}.`,
    now,
  );
  return ok('Ajuste registrado.');
}

export interface LinhaLote {
  sku: string;
  delta: number;
  /** Estoque visto na prévia. Se mudou até a confirmação, o lote é recusado. */
  estoqueEsperado?: number;
}

export interface LinhaPrevia {
  sku: string;
  produto: string;
  antes: number | null;
  delta: number;
  depois: number | null;
  erro?: string;
}

export interface PreviaLote {
  linhas: LinhaPrevia[];
  erros: string[];
  pronto: boolean;
}

/** Lê o texto do lote: uma linha por variação, no formato SKU;quantidade (ex.: CAM-LIN-MAR-M;+5). */
export function lerLoteTexto(texto: string): { linhas: { sku: string; delta: number }[]; erros: string[] } {
  const linhas: { sku: string; delta: number }[] = [];
  const erros: string[] = [];
  texto
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((l, i) => {
      const m = /^([A-Za-z0-9-]+)\s*[;\t ]\s*([+-]?\d{1,5})$/.exec(l);
      if (!m) erros.push(`Linha ${i + 1}: use SKU;quantidade, por exemplo CAM-LIN-MAR-M;+5.`);
      else if (Number(m[2]) === 0) erros.push(`Linha ${i + 1}: a quantidade não pode ser zero.`);
      else linhas.push({ sku: m[1].toUpperCase(), delta: Number(m[2]) });
    });
  return { linhas, erros };
}

/** Prévia do lote. Não altera nada: mostra antes, depois e erros por linha. */
export function previaLote(state: StoreState, linhas: { sku: string; delta: number }[], motivo: string): PreviaLote {
  const erros: string[] = [];
  const erroMotivo = motivoValido(motivo);
  if (erroMotivo) erros.push(erroMotivo);
  if (linhas.length === 0) erros.push('Inclua pelo menos uma linha.');
  const todas = state.products.flatMap((p) => p.variants.map((v) => ({ p, v })));
  const vistos = new Set<string>();
  const saida: LinhaPrevia[] = linhas.map((l) => {
    const sku = l.sku.toUpperCase();
    const achado = todas.find((x) => x.v.sku === sku);
    if (vistos.has(sku)) return { sku, produto: achado?.p.name ?? '—', antes: null, delta: l.delta, depois: null, erro: 'SKU repetido no lote.' };
    vistos.add(sku);
    if (!achado) return { sku, produto: '—', antes: null, delta: l.delta, depois: null, erro: 'SKU não encontrado.' };
    if (!Number.isInteger(l.delta) || l.delta === 0) {
      return { sku, produto: achado.p.name, antes: achado.v.stock, delta: l.delta, depois: null, erro: 'Quantidade inválida.' };
    }
    const depois = achado.v.stock + l.delta;
    if (depois < 0) return { sku, produto: achado.p.name, antes: achado.v.stock, delta: l.delta, depois: null, erro: 'Ficaria negativo.' };
    if (depois < achado.v.reserved) {
      return { sku, produto: achado.p.name, antes: achado.v.stock, delta: l.delta, depois: null, erro: `Ficaria abaixo do reservado (${achado.v.reserved}).` };
    }
    return { sku, produto: achado.p.name, antes: achado.v.stock, delta: l.delta, depois };
  });
  for (const l of saida) if (l.erro) erros.push(`${l.sku}: ${l.erro}`);
  return { linhas: saida, erros, pronto: erros.length === 0 };
}

/** Aplica o lote inteiro ou nada. Exige confirmação explícita depois da prévia. */
export function aplicarLote(
  state: StoreState,
  linhas: LinhaLote[],
  motivo: string,
  confirmado: boolean,
  actor: string,
  now: Date,
): Resultado {
  if (!confirmado) return falha('Confirme o lote depois de revisar a prévia.');
  const previa = previaLote(state, linhas, motivo);
  if (!previa.pronto) return falha(`Lote não aplicado. ${previa.erros[0]}`);
  const todas = state.products.flatMap((p) => p.variants.map((v) => ({ p, v })));
  for (const l of linhas) {
    const achado = todas.find((x) => x.v.sku === l.sku.toUpperCase());
    if (!achado) return falha(`SKU ${l.sku} não encontrado.`);
    if (l.estoqueEsperado !== undefined && achado.v.stock !== l.estoqueEsperado) {
      return falha(`O estoque de ${l.sku} mudou desde a prévia (agora ${achado.v.stock}). Gere a prévia de novo.`);
    }
  }
  for (const l of linhas) {
    const achado = todas.find((x) => x.v.sku === l.sku.toUpperCase())!;
    const antes = achado.v.stock;
    achado.v.stock = antes + l.delta;
    registrarMovimento(state, { sku: achado.v.sku, delta: l.delta, tipo: 'ajuste', motivo: motivo.trim(), ator: actor, criadoEm: now.toISOString() });
    achado.p.updatedAt = now.toISOString();
    const sinal = l.delta > 0 ? `+${l.delta}` : `${l.delta}`;
    auditar(
      state,
      'estoque',
      actor,
      `Lote ${achado.v.sku}: ajuste ${sinal} (${antes} → ${achado.v.stock}). Motivo: ${motivo.trim()}. Responsável: ${actor}.`,
      now,
    );
  }
  return ok(`${linhas.length} ajustes aplicados.`);
}

export function estoqueVendido(state: StoreState, sku: string): number {
  return state.orders
    .filter((o) => o.stockConsumed && o.payment.status === 'aprovado')
    .reduce((acc, o) => acc + o.items.filter((i) => i.sku === sku).reduce((s, i) => s + i.qty, 0), 0);
}

export function produtoTemEstoqueBaixo(p: Product, limiar: number): boolean {
  return p.status === 'publicado' && p.variants.some((v) => availableOf(v) <= (v.minStock ?? limiar));
}

// ---------------------------------------------------------------- Vitrine e looks

export interface MomentoInput {
  id: string;
  productId: string;
  ordem: number;
  alt: string;
  /** Recorte por tela (0 a 100). Ausente = mantém o valor salvo. */
  enquadramento?: PosicaoFoto;
}

const ABERTURA = 'Vitrine:';

/** Publicação recusada porque a loja mudou depois de a tela ser aberta. Vem no histórico com o rascunho que ela guardou. */
const RECUSADA = 'publicação recusada';

const DATA_E_HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Recife',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Sucesso que muda a versão gravada: a tela que agiu recebe a marca nova e pode publicar de novo. */
const gravada = (mensagem: string, versao: string): Resultado => ({ ok: true, mensagem, id: versao });

/** Última mudança no conteúdo gravado: só essas entradas do histórico levam a versão anterior. */
function ultimaMudanca(state: StoreState, prefixo: string): AuditEntry | undefined {
  return state.audit.filter((e) => e.text.startsWith(prefixo) && e.text.includes(VERSAO)).at(-1);
}

/** Quem mudou a versão gravada e quando, se a última ação foi uma publicação recusada. A tela avisa antes de publicar. */
export function publicacaoRecusada(state: StoreState, prefixo: string): Pick<AuditEntry, 'at' | 'actor'> | null {
  const ultima = state.audit.filter((e) => e.text.startsWith(prefixo)).at(-1);
  const mudanca = ultima?.text.startsWith(`${prefixo} ${RECUSADA}`) ? ultimaMudanca(state, prefixo) : undefined;
  return mudanca ? { at: mudanca.at, actor: mudanca.actor } : null;
}

/** Recusa da publicação feita em uma tela antiga: diz quem mudou a versão, quando, e onde ficou o que foi preenchido. */
function recusaPorOutraVersao(state: StoreState, prefixo: string, oque: string, guardado: boolean): Resultado {
  const m = ultimaMudanca(state, prefixo);
  const fez = m && /: (editado|retirado)|, fora da loja/.test(textoAuditoria(m.text)) ? 'salvou' : 'publicou';
  const causa = m
    ? `${m.actor} ${fez} outra versão em ${DATA_E_HORA.format(new Date(m.at))}, depois que você abriu esta tela.`
    : 'a versão gravada mudou depois que você abriu esta tela.';
  const destino = guardado
    ? 'O que você preencheu ficou guardado como rascunho.'
    : 'Já existe outro rascunho salvo, e ele não foi trocado: o que você preencheu continua nesta tela.';
  const erro = `${oque} não foi ${oque.startsWith('A ') ? 'publicada' : 'publicado'}: ${causa} ${destino} Recarregue a página para ver a versão atual e publicar de novo.`;
  return { ok: false, erro, erros: { versao: 'A versão mudou.' } };
}

/** Peças do catálogo com o recorte que têm nesses momentos. */
function pecasDaAbertura(state: StoreState, momentos: HeroMoment[]): PecaDaAbertura[] {
  const base = { ...state, hero: momentos };
  return state.products.map((p) => ({ id: p.id, name: p.name, status: p.status, recorte: recorteDaPeca(base, p) }));
}

/** "Blazer de linho, Relógio de aço...": identifica cada versão da abertura no histórico. */
function nomesDosDestaques(state: StoreState, momentos: HeroMoment[]): string {
  return momentos.map((h) => state.products.find((p) => p.id === h.productId)?.name ?? 'peça removida').join(', ');
}

/** Confere o formulário da abertura e monta os momentos, com o recorte de cada peça, sem gravar. */
function lerAbertura(state: StoreState, itens: MomentoInput[]): { erro: string } | { momentos: HeroMoment[] } {
  if (itens.length !== state.hero.length) return { erro: 'Envie todos os destaques da abertura.' };
  const ids = new Set(state.hero.map((h) => h.id));
  if (new Set(itens.map((i) => i.id)).size !== itens.length || !itens.every((i) => ids.has(i.id))) {
    return { erro: 'Destaque desconhecido na abertura.' };
  }
  const ordens = itens.map((i) => i.ordem).sort((a, b) => a - b);
  if (ordens.some((o, i) => o !== i + 1)) return { erro: 'A ordem deve ser uma sequência a partir de 1, sem repetir.' };
  const salvos = state.heroDraft ?? state.hero;
  const momentos: HeroMoment[] = [];
  for (const i of [...itens].sort((a, b) => a.ordem - b.ordem)) {
    const p = state.products.find((x) => x.id === i.productId);
    if (!p) return { erro: 'A peça de um destaque não existe mais. Escolha outra.' };
    if (!i.alt.trim()) return { erro: 'Cada destaque precisa de texto alternativo.' };
    if (i.enquadramento && !posicaoFotoValida(i.enquadramento)) return { erro: `O recorte de ${p.name} vai de 0 a 100 em cada tela.` };
    const foco = i.enquadramento ?? salvos.find((h) => h.id === i.id)?.objectPosition;
    momentos.push({
      ...recortePreparado(state, p),
      id: i.id,
      productId: p.id,
      order: i.ordem,
      alt: i.alt.trim(),
      published: true,
      ...(foco ? { objectPosition: structuredClone(foco) } : {}),
    });
  }
  return { momentos };
}

function conteudoDaAbertura(momentos: HeroMoment[]): string {
  return JSON.stringify(momentos.map((h) => [h.id, h.productId, h.alt, h.published, h.src, h.escala ?? 1, !!h.fundeBase, posicaoFotoDe(h.objectPosition)]));
}

/** Marca da abertura publicada. A tela devolve a que recebeu, e a publicação confere se a loja ainda é a mesma. */
export const versaoDaAbertura = (state: Pick<StoreState, 'hero'>): string => conteudoDaAbertura(state.hero);

/** Guarda o texto alternativo de cada peça, para ele voltar junto quando a peça for escolhida de novo. */
function lembrarTextos(state: StoreState, momentos: HeroMoment[]) {
  state.heroAlts = { ...state.heroAlts, ...Object.fromEntries(momentos.map((h) => [h.productId, h.alt])) };
}

/** Troca a abertura da loja. O recorte das peças que saem fica guardado para quando voltarem a ser escolhidas. */
function porNaLoja(state: StoreState, momentos: HeroMoment[]) {
  const recortes = { ...state.heroCutouts };
  for (const { productId, src, escala, fundeBase } of state.hero) if (src) recortes[productId] = { src, escala, fundeBase };
  state.heroCutouts = recortes;
  lembrarTextos(state, [...state.hero, ...momentos]);
  state.hero = momentos;
  delete state.heroDraft;
}

/** Guarda o rascunho da abertura. A loja continua com a versão publicada. */
export function salvarVitrine(state: StoreState, itens: MomentoInput[], actor: string, now: Date): Resultado {
  const lida = lerAbertura(state, itens);
  if ('erro' in lida) return falha(lida.erro);
  state.heroDraft = lida.momentos;
  lembrarTextos(state, lida.momentos);
  auditar(state, 'vitrine', actor, `${ABERTURA} rascunho da abertura salvo (${nomesDosDestaques(state, lida.momentos)}).`, now);
  return ok('Rascunho salvo. A loja continua com a abertura publicada.');
}

/**
 * Leva à loja a abertura que está na tela. Exige os quatro destaques publicados e com foto recortada.
 * versaoVista é a marca da abertura publicada que a tela mostrava: se a loja já tem outra, nada é publicado.
 */
export function publicarVitrine(state: StoreState, itens: MomentoInput[], actor: string, now: Date, versaoVista?: string): Resultado {
  const lida = lerAbertura(state, itens);
  if ('erro' in lida) return falha(lida.erro);
  const conteudo = conteudoDaAbertura(lida.momentos);
  if (versaoVista !== undefined && versaoVista !== versaoDaAbertura(state) && conteudo !== versaoDaAbertura(state)) {
    const guardar = !state.heroDraft || conteudoDaAbertura(state.heroDraft) === conteudo;
    if (guardar) {
      state.heroDraft = lida.momentos;
      lembrarTextos(state, lida.momentos);
      auditar(state, 'vitrine', actor, `${ABERTURA} ${RECUSADA}, e o rascunho foi guardado (${nomesDosDestaques(state, lida.momentos)}).`, now);
    }
    return recusaPorOutraVersao(state, ABERTURA, 'A abertura', guardar);
  }
  const faltas = pendenciasDaAbertura(lida.momentos, pecasDaAbertura(state, lida.momentos));
  if (faltas.length > 0) return falha(`A abertura não foi publicada. ${faltas.join(' ')}`);
  if (conteudo === versaoDaAbertura(state)) {
    // Uma versão igual à atual tomaria o lugar da anterior na restauração.
    delete state.heroDraft;
    return gravada('A loja já está com esta abertura. Nada mudou.', conteudo);
  }
  const anterior = structuredClone(state.hero);
  porNaLoja(state, lida.momentos);
  auditar(state, 'vitrine', actor, `${ABERTURA} abertura publicada (${nomesDosDestaques(state, state.hero)}).`, now, anterior);
  return gravada('Abertura publicada na loja.', conteudo);
}

export function descartarRascunhoVitrine(state: StoreState, actor: string, now: Date): Resultado {
  if (!state.heroDraft) return falha('Não há rascunho da abertura.');
  delete state.heroDraft;
  lembrarTextos(state, state.hero);
  auditar(state, 'vitrine', actor, `${ABERTURA} rascunho descartado.`, now);
  return ok('Rascunho descartado. A tela mostra a abertura que está na loja.');
}

/**
 * Devolve à loja a abertura publicada antes da atual. Se ela não puder mais ser publicada (peça arquivada, por exemplo),
 * volta como rascunho, e a loja não muda.
 */
export function restaurarVersaoVitrine(state: StoreState, actor: string, now: Date): Resultado {
  const anterior = ultimaVersao<HeroMoment[]>(state, ABERTURA);
  if (!anterior) return falha('Não há versão anterior registrada para a abertura.');
  const faltas = pendenciasDaAbertura(anterior, pecasDaAbertura(state, anterior));
  if (faltas.length > 0) {
    state.heroDraft = anterior;
    auditar(state, 'vitrine', actor, `${ABERTURA} versão anterior restaurada como rascunho (${nomesDosDestaques(state, anterior)}).`, now);
    return ok(`A versão anterior voltou como rascunho, e a loja não mudou. Para publicar, falta: ${faltas.join(' ')}`);
  }
  const atual = structuredClone(state.hero);
  porNaLoja(state, anterior);
  auditar(state, 'vitrine', actor, `${ABERTURA} versão anterior restaurada (${nomesDosDestaques(state, anterior)}).`, now, atual);
  return ok('Versão anterior restaurada e publicada na loja.');
}

export interface MarcadorInput {
  n: number;
  productId: string;
  x: number;
  y: number;
  /** Coordenadas no celular (0 a 1). Ausente = usa x e y. */
  mobile?: { x: number; y: number };
  /** Cor da peça que aparece na foto. Ausente = primeira cor da peça. */
  color?: string;
}

export interface LookInput {
  id: string;
  title: string;
  alt: string;
  hotspots: MarcadorInput[];
  /** Confirmação de que a versão de 390 px foi conferida. Obrigatória para publicar. */
  versaoMovelConferida?: boolean;
  /** Marca da versão gravada que a tela mostrava (versaoGravadaDoLook). Se já houver outra, a publicação é recusada. */
  versaoVista?: string;
  /** Enquadramento da foto no computador: escala de 1 a 3 e deslocamento de -0,5 a 0,5. */
  enquadramento?: Enquadramento;
  /** Enquadramento no celular. null = remove e usa o do computador; ausente = mantém. */
  enquadramentoMovel?: Enquadramento | null;
}

export type PecaDoLookAdmin = Pick<Product, 'id' | 'name' | 'status'> & { variants: { color?: string }[] };

/** Cores da peça, na ordem do cadastro. */
export function coresDaPeca(p: { variants: { color?: string }[] }): string[] {
  return [...new Set(p.variants.flatMap((v) => (v.color ? [v.color] : [])))];
}

/** Avisos do look: vínculo inativo, cor que deixou de existir, número repetido, marcadores sobrepostos e look sem números. */
export function avisosLook(hotspots: LookHotspot[], products: PecaDoLookAdmin[]): string[] {
  const avisos: string[] = [];
  if (hotspots.length === 0) avisos.push('Look sem números. Toque na imagem para adicionar o primeiro.');
  const contagem = new Map<number, number>();
  for (const h of hotspots) contagem.set(h.n, (contagem.get(h.n) ?? 0) + 1);
  for (const [n, c] of contagem) if (c > 1) avisos.push(`O número ${n} aparece ${c} vezes.`);
  for (const h of hotspots) {
    const p = products.find((x) => x.id === h.productId);
    if (!p) avisos.push(`Número ${h.n}: o produto vinculado não existe.`);
    else if (p.status !== 'publicado') avisos.push(`Número ${h.n}: ${p.name} não está publicado (vínculo inativo).`);
    if (p && h.color && !coresDaPeca(p).includes(h.color)) {
      avisos.push(`Número ${h.n}: a cor ${h.color} não existe mais em ${p.name}. Escolha outra cor.`);
    }
  }
  for (let i = 0; i < hotspots.length; i++) {
    for (let j = i + 1; j < hotspots.length; j++) {
      const a = hotspots[i];
      const b = hotspots[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < 0.04) avisos.push(`Os números ${a.n} e ${b.n} estão sobrepostos.`);
    }
  }
  return avisos;
}

/** Confere o formulário do look e monta a versão editada, sem gravar. */
function lerLook(state: StoreState, atual: Look, input: LookInput): Extract<Resultado, { ok: false }> | { versao: LookVersao } {
  const erros: Erros = {};
  const salva = atual.draft ?? atual;
  const conhecidos = [...salva.hotspots, ...atual.hotspots];
  const titulo = input.title.trim();
  if (!titulo) erros.title = 'Informe o título do look.';
  else if (titulo.length > 120) erros.title = 'O título tem no máximo 120 caracteres.';
  if (!input.alt.trim()) erros.alt = 'Descreva a imagem do look (texto alternativo).';
  input.hotspots.forEach((h, i) => {
    if (!Number.isInteger(h.n) || h.n < 1 || h.n > 99) erros[`hotspots.${i}.n`] = 'Número inteiro de 1 a 99.';
    if (!(h.x >= 0 && h.x <= 1 && h.y >= 0 && h.y <= 1)) erros[`hotspots.${i}.x`] = 'Posição fora da imagem.';
    if (h.mobile && !pontoDentroDaImagem(h.mobile)) erros[`hotspots.${i}.mobile`] = 'Posição do celular fora da imagem.';
    const peca = state.products.find((p) => p.id === h.productId);
    if (!peca) erros[`hotspots.${i}.productId`] = 'Escolha um produto.';
    else if (h.color && !coresDaPeca(peca).includes(h.color)) {
      // Cor já gravada que saiu do catálogo ainda pode ser salva no rascunho: vira aviso e impede só a publicação.
      const gravada = conhecidos.some((x) => x.n === h.n && x.productId === h.productId && x.color === h.color);
      if (!gravada) erros[`hotspots.${i}.color`] = `Escolha uma cor de ${peca.name}.`;
    }
  });
  if (Object.keys(erros).length > 0) return { ok: false, erro: 'Revise os campos destacados.', erros };
  if (input.enquadramento && !enquadramentoValido(input.enquadramento)) {
    return { ok: false, erro: 'Enquadramento fora do limite: escala de 1 a 3 e deslocamento de -0,5 a 0,5.' };
  }
  if (input.enquadramentoMovel && !enquadramentoValido(input.enquadramentoMovel)) {
    return { ok: false, erro: 'Enquadramento do celular fora do limite: escala de 1 a 3 e deslocamento de -0,5 a 0,5.' };
  }
  const hotspots: LookHotspot[] = input.hotspots.map((h) => {
    const thumb = conhecidos.find((x) => x.n === h.n && x.productId === h.productId)?.thumb;
    return {
      n: h.n,
      productId: h.productId,
      x: round4(h.x),
      y: round4(h.y),
      ...(h.mobile ? { mobile: { x: round4(h.mobile.x), y: round4(h.mobile.y) } } : {}),
      ...(h.color ? { color: h.color } : {}),
      ...(thumb ? { thumb } : {}),
    };
  });
  const frame = input.enquadramento ?? salva.frame;
  const frameMobile = input.enquadramentoMovel === null ? undefined : (input.enquadramentoMovel ?? salva.frameMobile);
  return { versao: { title: titulo, alt: input.alt.trim(), hotspots, frame: frame && { ...frame }, frameMobile: frameMobile && { ...frameMobile } } };
}

/** O look com a versão editada no lugar da atual. Leva os campos um a um: nada do registro anterior sobra. */
function aplicarVersao(look: Look, { title, alt, hotspots, frame, frameMobile }: LookVersao) {
  Object.assign(look, { title, alt, hotspots, frame, frameMobile });
  delete look.draft;
}

/** Cópia do look como está na loja, para a restauração. O rascunho pendente não faz parte da versão. */
function versaoDoLook(look: Look): Look {
  const copia = structuredClone(look);
  delete copia.draft;
  return copia;
}

function conteudoDoLook({ title, alt, hotspots, frame, frameMobile }: LookVersao): string {
  const numeros = hotspots.map((h) => [h.n, h.productId, h.x, h.y, h.mobile?.x, h.mobile?.y, h.color, h.thumb]);
  const quadro = (e?: Enquadramento) => e && [e.scale, e.offsetX, e.offsetY];
  return JSON.stringify([title, alt, numeros, quadro(frame ?? ENQUADRAMENTO_PADRAO), quadro(frameMobile)]);
}

/** Marca da versão gravada do look, sem o rascunho. */
export const versaoGravadaDoLook = (look: LookVersao): string => conteudoDoLook(look);

/** Salva a edição. Look publicado guarda um rascunho, e a loja não muda; look fora da loja é alterado direto. */
export function salvarLook(state: StoreState, input: LookInput, actor: string, now: Date): Resultado {
  const atual = state.looks.find((l) => l.id === input.id);
  if (!atual) return falha('Look não encontrado.');
  const lido = lerLook(state, atual, input);
  if (!('versao' in lido)) return lido;
  if (atual.published) {
    atual.draft = lido.versao;
    auditar(state, 'vitrine', actor, `Look ${atual.id}: rascunho salvo (${lido.versao.title}).`, now);
    return ok('Rascunho salvo. A loja continua com a versão publicada.');
  }
  const anterior = versaoDoLook(atual);
  aplicarVersao(atual, lido.versao);
  atual.mobileChecked = false;
  auditar(state, 'vitrine', actor, `Look ${atual.id}: editado (${atual.title}).`, now, anterior);
  return gravada('Rascunho salvo. O look continua fora da loja.', versaoGravadaDoLook(atual));
}

/** Leva à loja o look como está na tela. Exige vínculos ativos, números separados e a conferência no celular. */
export function publicarLook(state: StoreState, input: LookInput, actor: string, now: Date): Resultado {
  const atual = state.looks.find((l) => l.id === input.id);
  if (!atual) return falha('Look não encontrado.');
  const lido = lerLook(state, atual, input);
  if (!('versao' in lido)) return lido;
  const conteudo = conteudoDoLook(lido.versao);
  if (input.versaoVista !== undefined && input.versaoVista !== versaoGravadaDoLook(atual) && conteudo !== versaoGravadaDoLook(atual)) {
    const guardar = !atual.draft || conteudoDoLook(atual.draft) === conteudo;
    if (guardar) {
      atual.draft = lido.versao;
      auditar(state, 'vitrine', actor, `Look ${atual.id}: ${RECUSADA}, e o rascunho foi guardado (${lido.versao.title}).`, now);
    }
    return recusaPorOutraVersao(state, `Look ${atual.id}:`, 'O look', guardar);
  }
  const avisos = avisosLook(lido.versao.hotspots, state.products);
  if (avisos.length > 0) return falha(`Corrija antes de publicar: ${avisos.join(' ')}`);
  if (!input.versaoMovelConferida) return falha('Confira a versão do celular e marque a confirmação antes de publicar.');
  if (atual.published && conteudo === versaoGravadaDoLook(atual)) {
    // Uma versão igual à atual tomaria o lugar da anterior na restauração.
    delete atual.draft;
    return gravada('A loja já está com esta versão do look. Nada mudou.', conteudo);
  }
  const anterior = versaoDoLook(atual);
  aplicarVersao(atual, lido.versao);
  atual.published = true;
  atual.mobileChecked = true;
  auditar(state, 'vitrine', actor, `Look ${atual.id}: publicado (${atual.title}).`, now, anterior);
  return gravada('Look publicado na loja.', versaoGravadaDoLook(atual));
}

/** Tira o look da loja. O rascunho pendente, se houver, passa a ser o conteúdo dele. */
export function tirarLookDaLoja(state: StoreState, id: string, actor: string, now: Date): Resultado {
  const atual = state.looks.find((l) => l.id === id);
  if (!atual) return falha('Look não encontrado.');
  if (!atual.published) return falha('Este look já está fora da loja.');
  const anterior = versaoDoLook(atual);
  const rascunho = atual.draft;
  if (rascunho) aplicarVersao(atual, rascunho);
  atual.published = false;
  auditar(state, 'vitrine', actor, `Look ${id}: retirado da loja (${atual.title}).`, now, anterior);
  // Só com rascunho a versão gravada muda. Sem ele, uma tela antiga continua antiga.
  const saiu = 'O look saiu da loja e continua aqui como rascunho.';
  return rascunho ? gravada(saiu, versaoGravadaDoLook(atual)) : ok(saiu);
}

export function descartarRascunhoLook(state: StoreState, id: string, actor: string, now: Date): Resultado {
  const atual = state.looks.find((l) => l.id === id);
  if (!atual) return falha('Look não encontrado.');
  if (!atual.draft) return falha('Não há rascunho deste look.');
  delete atual.draft;
  auditar(state, 'vitrine', actor, `Look ${id}: rascunho descartado.`, now);
  return ok('Rascunho descartado. A tela mostra a versão que está na loja.');
}

/**
 * Devolve a versão anterior, com a situação que ela tinha. Se era publicada e não pode mais ir à loja (vínculo inativo
 * ou sem conferência no celular), volta como rascunho, e o que está na loja não muda.
 */
export function restaurarVersaoLook(state: StoreState, id: string, actor: string, now: Date): Resultado {
  const atual = state.looks.find((l) => l.id === id);
  if (!atual) return falha('Look não encontrado.');
  const anterior = ultimaVersao<Look>(state, `Look ${id}:`);
  if (!anterior) return falha('Não há versão anterior registrada para este look.');
  const faltas = avisosLook(anterior.hotspots, state.products);
  if (!anterior.mobileChecked) faltas.push('Falta a conferência da versão do celular.');
  if (anterior.published && faltas.length > 0) {
    if (atual.published) {
      const { title, alt, hotspots, frame, frameMobile } = anterior;
      atual.draft = { title, alt, hotspots, frame, frameMobile };
      auditar(state, 'vitrine', actor, `Look ${id}: versão anterior restaurada como rascunho.`, now);
      return ok(`A versão anterior voltou como rascunho, e a loja não mudou. ${faltas.join(' ')}`);
    }
    const snapshot = versaoDoLook(atual);
    aplicarVersao(atual, anterior);
    atual.mobileChecked = anterior.mobileChecked;
    auditar(state, 'vitrine', actor, `Look ${id}: versão anterior restaurada, fora da loja.`, now, snapshot);
    return ok(`Versão anterior restaurada, fora da loja. ${faltas.join(' ')}`);
  }
  const snapshot = versaoDoLook(atual);
  const saiu = atual.published && !anterior.published;
  aplicarVersao(atual, anterior);
  atual.mobileChecked = anterior.mobileChecked;
  atual.published = anterior.published;
  auditar(state, 'vitrine', actor, `Look ${id}: versão anterior restaurada${saiu ? ', fora da loja' : ''}.`, now, snapshot);
  if (saiu) return ok('Versão anterior restaurada. Ela ainda não era publicada, e o look saiu da loja.');
  return ok(atual.published ? 'Versão anterior restaurada e publicada na loja.' : 'Versão anterior restaurada.');
}

// ---------------------------------------------------------------- Promoções

export interface CupomInput {
  code: string;
  tipo: 'percentual' | 'valor';
  valor: string;
  minimo: string;
  /** Início da validade, AAAA-MM-DD. Vazio = vale desde já. */
  inicio?: string;
  validade: string;
  ativo: boolean;
  /** Usos máximos por cliente. Vazio = sem limite. */
  limitePorCliente?: string;
  /** Categorias elegíveis. Vazio = todos os itens. */
  categorias?: string[];
}

export function salvarCupom(state: StoreState, input: CupomInput, actor: string, now: Date): Resultado {
  const codigo = input.code.trim().toUpperCase();
  const erros: Erros = {};
  if (!/^[A-Z0-9]{4,20}$/.test(codigo)) erros.code = 'Código com 4 a 20 letras ou números, sem espaços.';
  let percent: number | undefined;
  let fixedCents: number | undefined;
  if (input.tipo === 'percentual') {
    const p = Number(input.valor.trim().replace(',', '.'));
    if (!Number.isInteger(p) || p < 1 || p > 100) erros.valor = 'Percentual inteiro entre 1 e 100.';
    else percent = p;
  } else {
    const c = parseBRLToCents(input.valor);
    if (c === null || c <= 0) erros.valor = 'Valor fixo em reais, por exemplo 30,00.';
    else fixedCents = c;
  }
  let minimo = 0;
  if (input.minimo.trim()) {
    const m = parseBRLToCents(input.minimo);
    if (m === null || m < 0) erros.minimo = 'Compra mínima em reais, por exemplo 200,00.';
    else minimo = m;
  }
  let startsAt: string | undefined;
  if (input.inicio?.trim()) {
    const t0 = Date.parse(`${input.inicio.trim()}T00:00:00-03:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.inicio.trim()) || Number.isNaN(t0)) erros.inicio = 'Data de início inválida.';
    else startsAt = new Date(t0).toISOString();
  }
  let limite: number | undefined;
  if (input.limitePorCliente?.trim()) {
    const n = Number(input.limitePorCliente.trim());
    if (!Number.isInteger(n) || n < 1 || n > 999) erros.limitePorCliente = 'Limite por pessoa: número inteiro de 1 a 999.';
    else limite = n;
  }
  const categorias = Array.from(new Set((input.categorias ?? []).map((c) => c.trim()).filter(Boolean)));
  let expiresAt = '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.validade)) {
    erros.validade = 'Informe a data de validade.';
  } else {
    const t = Date.parse(`${input.validade}T23:59:59-03:00`);
    if (Number.isNaN(t)) erros.validade = 'Data de validade inválida.';
    else {
      expiresAt = new Date(t).toISOString();
      if (input.ativo && t < now.getTime()) erros.validade = 'Cupom ativo com validade vencida.';
    }
  }
  if (startsAt && expiresAt && startsAt > expiresAt) erros.inicio = 'O início deve ser anterior ao fim da validade.';
  if (Object.keys(erros).length > 0) return { ok: false, erro: 'Revise os campos destacados.', erros };
  const cupom: Coupon = {
    code: codigo,
    minSubtotalCents: minimo,
    expiresAt,
    active: input.ativo,
    ...(percent !== undefined ? { percent } : { fixedCents }),
    ...(startsAt ? { startsAt } : {}),
    ...(limite !== undefined ? { perCustomerLimit: limite } : {}),
    ...(categorias.length ? { categories: categorias } : {}),
  };
  const idx = state.coupons.findIndex((c) => c.code === codigo);
  const anterior = idx >= 0 ? structuredClone(state.coupons[idx]) : undefined;
  if (idx >= 0) state.coupons[idx] = cupom;
  else state.coupons.push(cupom);
  auditar(state, 'config', actor, `Cupom ${codigo}: ${idx >= 0 ? 'alterado' : 'criado'} (${input.ativo ? 'ativo' : 'inativo'}).`, now, anterior);
  return ok('Cupom salvo.');
}

/** Simulação do total com o mesmo cálculo do checkout (computeTotals). */
export function simularCupom(state: StoreState, cupom: Coupon | null, subtotalCents: number, pix: boolean, freteCents: number, now: Date): Totals {
  return computeTotals({
    subtotalCents,
    shippingCents: freteCents,
    method: pix ? 'pix' : 'cartao',
    coupon: cupom,
    couponCode: cupom?.code,
    settings: state.settings,
    now,
  });
}

// ---------------------------------------------------------------- Configurações

export interface ConfigInput {
  pixDescontoPercent: string;
  acumula: boolean;
  estoqueBaixo: string;
  entregaLocal: string;
  cepDe: string;
  cepAte: string;
  freteGratisDe: string;
  /** Taxas sobre a venda, em percentual (texto). Ausente = manter o valor atual. */
  taxasPercent?: string;
  /** Margem-alvo por categoria, em percentual (texto). Vazio = categoria sem margem. */
  margens?: Record<string, string>;
}

export function salvarConfig(state: StoreState, input: ConfigInput, actor: string, now: Date): Resultado {
  const erros: Erros = {};
  const pix = input.pixDescontoPercent.trim();
  if (!/^\d{1,3}$/.test(pix) || Number(pix) > 100) erros.pixDescontoPercent = 'Percentual inteiro de 0 a 100.';
  if (!/^\d{1,3}$/.test(input.estoqueBaixo.trim())) erros.estoqueBaixo = 'Número inteiro de 0 a 999.';
  const entrega = parseBRLToCents(input.entregaLocal);
  if (entrega === null || entrega < 0) erros.entregaLocal = 'Valor da entrega local em reais, por exemplo 12,00.';
  if (!/^\d{8}$/.test(input.cepDe) || !/^\d{8}$/.test(input.cepAte) || input.cepDe > input.cepAte) {
    erros.cepDe = 'Faixa de CEP: oito números em cada ponta, com início menor ou igual ao fim.';
  }
  let gratis: number | null = null;
  if (input.freteGratisDe.trim()) {
    const g = parseBRLToCents(input.freteGratisDe);
    if (g === null || g < 0) erros.freteGratisDe = 'Valor mínimo em reais, ou deixe em branco.';
    else gratis = g;
  }
  let taxas = state.settings.feesPercent ?? 0;
  if (input.taxasPercent !== undefined) {
    const r = lerTaxas(input.taxasPercent, '0');
    if (!r.ok) erros.taxasPercent = r.erro;
    else taxas = r.taxas;
  }
  const margens: Record<string, number> = { ...(state.settings.marginByCategory ?? {}) };
  for (const [categoria, texto] of Object.entries(input.margens ?? {})) {
    if (!texto.trim()) {
      delete margens[categoria];
      continue;
    }
    const r = lerTaxas('0', texto);
    if (!r.ok) erros[`margem.${categoria}`] = `Margem de ${categoria}: percentual entre 0 e 99.`;
    else margens[categoria] = r.margem;
  }
  if (Object.keys(erros).length > 0) return { ok: false, erro: 'Revise os campos destacados.', erros };
  const anterior = structuredClone(state.settings);
  state.settings = {
    pixDiscountPercent: Number(pix),
    discountsAccumulate: input.acumula,
    lowStockThreshold: Number(input.estoqueBaixo),
    localDeliveryCents: entrega as number,
    localDeliveryCep: { from: input.cepDe, to: input.cepAte },
    freeShippingFromCents: gratis,
    feesPercent: taxas,
    marginByCategory: margens,
  };
  auditar(state, 'config', actor, 'Configurações da loja alteradas.', now, anterior);
  return ok('Configurações salvas.');
}

// ---------------------------------------------------------------- Financeiro

export function lerTaxas(taxas: string, margem: string): { ok: true; taxas: number; margem: number } | { ok: false; erro: string } {
  const lerPct = (t: string) => {
    const s = t.trim();
    if (!s) return 0;
    if (!/^\d{1,2}([.,]\d{1,2})?$/.test(s)) return null;
    return Number(s.replace(',', '.'));
  };
  const t = lerPct(taxas);
  const m = lerPct(margem);
  if (t === null) return { ok: false, erro: 'Taxas: percentual entre 0 e 99.' };
  if (m === null) return { ok: false, erro: 'Margem-alvo: percentual entre 0 e 99.' };
  if (t + m >= 100) return { ok: false, erro: 'Taxas somadas à margem chegam a 100% ou mais. O preço sugerido ficaria indefinido.' };
  return { ok: true, taxas: t, margem: m };
}

export interface LinhaFinanceiro {
  id: string;
  nome: string;
  status: ProductStatus;
  precoCents: number;
  custoCents: number | null;
  /** Margem-alvo usada na conta. Ausente = ninguém informou. */
  margem?: number;
  sugestao: PriceSuggestion;
  lucroCents: number | null;
  completo: boolean;
}

/**
 * Linhas do financeiro. Margem: a da categoria (settings.marginByCategory) quando informada; sem ela, a margem global.
 * Categoria sem margem fica incompleta e não recebe preço sugerido.
 */
export function linhasFinanceiro(
  products: Product[],
  taxas: number,
  margem: number | undefined,
  margensPorCategoria?: Record<string, number>,
): LinhaFinanceiro[] {
  return products.map((p) => {
    const custo = p.costCents ?? null;
    const margemDaLinha = margensPorCategoria ? margensPorCategoria[p.category] : margem;
    const despesa = p.unitExpenseCents ?? 0;
    return {
      id: p.id,
      nome: p.name,
      status: p.status,
      precoCents: p.priceCents,
      custoCents: custo,
      margem: margemDaLinha,
      sugestao: suggestPrice({
        costCents: custo ?? undefined,
        unitExpenseCents: despesa,
        feesPercent: taxas,
        marginPercent: margemDaLinha,
      }),
      lucroCents: estimatedProfitCents({ priceCents: p.priceCents, costCents: custo ?? undefined, feesPercent: taxas, unitExpenseCents: despesa }),
      completo: custo !== null && margemDaLinha !== undefined,
    };
  });
}

/** Preço sugerido na planilha: o valor ou, sem ele, o que falta para calcular. */
export function sugestaoNoCsv({ sugestao, custoCents, margem }: Pick<LinhaFinanceiro, 'sugestao' | 'custoCents' | 'margem'>): string {
  if (sugestao.status === 'ok') return (sugestao.priceCents / 100).toFixed(2).replace('.', ',');
  if (sugestao.status === 'invalido') return 'bloqueado';
  return [custoCents === null && 'sem custo', margem === undefined && 'sem margem-alvo'].filter(Boolean).join(' e ');
}

// ---------------------------------------------------------------- Indicadores (Visão geral e relatórios)

const TZ = 'America/Recife';
const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Dia civil em Recife, no formato AAAA-MM-DD. */
export function diaLocal(date: Date): string {
  return fmtDia.format(date);
}

/**
 * Meia-noite em que começam os últimos N dias de calendário no Recife, contando hoje. É a janela do indicador, do gráfico,
 * da tabela, do CSV e da lista de pedidos que o indicador abre. "Últimos 7 dias" são hoje e os seis dias anteriores.
 */
export function inicioDoPeriodo(now: Date, dias: number): number {
  return Date.parse(`${diaLocal(now)}T00:00:00-03:00`) - (dias - 1) * DIA_MS;
}

/** A data (com hora ou só o dia) cai nos últimos N dias de calendário? Sem período, vale qualquer data. */
export function dentroDosDias(data: string, dias: number | undefined, now: Date): boolean {
  if (dias === undefined) return true;
  const dia = data.length === 10 ? data : diaLocal(new Date(data));
  return dia >= diaLocal(new Date(inicioDoPeriodo(now, dias))) && dia <= diaLocal(now);
}

export interface ResumoPeriodo {
  pedidos: number;
  pagos: number;
  vendasCents: number;
  ticketMedioCents: number | null;
  lucroCents: number;
  lucroIncompleto: boolean;
  produtosSemCusto: string[];
}

/**
 * Vendas, ticket e lucro dos últimos N dias de calendário, já sem o que voltou ao cliente. A devolução sai no dia em que foi registrada, mesmo
 * de compra antiga. O ticket é a média dos pedidos do período, para uma devolução antiga não distorcer o valor.
 */
export function resumoPeriodo(state: StoreState, now: Date, dias: number, taxasPercent = 0): ResumoPeriodo {
  const limite = inicioDoPeriodo(now, dias);
  let vendasCents = 0;
  let doPeriodoCents = 0;
  let pagos = 0;
  let lucroCents = 0;
  const semCusto = new Set<string>();
  for (const o of state.orders) {
    const m = movimentoDoPedido(o, limite);
    vendasCents += m.vendaCents - m.devolvidoCents;
    lucroCents -= m.devolvidoSemFreteCents;
    if (m.vendaCents > m.devolvidoCents) {
      pagos += 1;
      doPeriodoCents += m.vendaCents - m.devolvidoCents;
    }
    if (!m.vendaCents && !m.desfeito) continue;
    let lucroDaVenda = diferencaRecebidaCents(o) - o.discountCents;
    for (const i of o.items) {
      const prod = state.products.find((p) => p.id === i.productId);
      const lucroItem = estimatedProfitCents({ priceCents: i.unitPriceCents, feesPercent: taxasPercent, ...custosDoItem(i, prod) });
      if (lucroItem !== null) lucroDaVenda += lucroItem * i.qty;
      else if (!m.desfeito) semCusto.add(prod?.name ?? i.name);
    }
    if (m.vendaCents) lucroCents += lucroDaVenda;
    // Desfeito: além do valor, voltam o custo e as taxas que a venda tinha descontado.
    if (m.desfeito) lucroCents += valorDaVendaCents(o) - o.shippingCents - lucroDaVenda;
  }
  return {
    pedidos: state.orders.filter((o) => new Date(o.createdAt).getTime() >= limite).length,
    pagos,
    vendasCents,
    ticketMedioCents: pagos > 0 ? Math.round(doPeriodoCents / pagos) : null,
    lucroCents,
    lucroIncompleto: semCusto.size > 0,
    produtosSemCusto: [...semCusto],
  };
}

export interface PontoSerie {
  dia: string;
  rotulo: string;
  pedidos: number;
  vendasCents: number;
}

/** Série dos últimos N dias civis (padrão 7): a venda no dia da compra, a devolução no dia do registro. */
export function serieDiaria(state: StoreState, now: Date, dias = 7): PontoSerie[] {
  const primeiro = inicioDoPeriodo(now, dias);
  return Array.from({ length: dias }, (_, i) => {
    const inicio = primeiro + i * DIA_MS;
    const dia = diaLocal(new Date(inicio));
    const doDia = state.orders.map((o) => movimentoDoPedido(o, inicio, inicio + DIA_MS));
    return {
      dia,
      rotulo: `${dia.slice(8, 10)}/${dia.slice(5, 7)}`,
      pedidos: state.orders.filter((o) => diaLocal(new Date(o.createdAt)) === dia).length,
      vendasCents: doDia.reduce((acc, m) => acc + m.vendaCents - m.devolvidoCents, 0),
    };
  });
}

/** Contagens de "Para resolver hoje". Cada número usa o mesmo filtro da fila para onde o link leva. */
export function contagensParaResolver(state: StoreState) {
  const limiar = state.settings.lowStockThreshold;
  return {
    paraEnviar: state.orders.filter(estaNaFilaExpedicao).length,
    estoqueBaixo: state.products.filter((p) => produtoTemEstoqueBaixo(p, limiar)).length,
    mensagensSemResposta: state.messages.filter((m) => m.status === 'aberta').length,
    conciliacao: state.orders.filter((o) => o.reconciliationNeeded).length,
    contestacoes: state.orders.filter((o) => contestacaoAberta(o)).length,
  };
}

export function totaisPorSituacao(state: StoreState) {
  const porExpedicao: Record<string, number> = {};
  const porPagamento: Record<string, number> = {};
  for (const o of state.orders) {
    porExpedicao[o.fulfillment] = (porExpedicao[o.fulfillment] ?? 0) + 1;
    porPagamento[o.payment.status] = (porPagamento[o.payment.status] ?? 0) + 1;
  }
  return { porExpedicao, porPagamento, conciliacao: state.orders.filter((o) => o.reconciliationNeeded).length };
}
