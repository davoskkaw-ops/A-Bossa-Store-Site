// Atalhos da busca. Termos próximos do que foi digitado (categorias, marcas e etiquetas das peças publicadas)
// viram links: a categoria abre a lista da categoria, a marca abre a lista da marca, a etiqueta refaz a busca.
// Funções puras: servem ao painel da busca (navegador) e à página /busca (servidor).
import { categoryLabel } from '@/components/store/labels';
import { nomesCitados, normalizeText, suggestionsFor, type SearchableProduct } from '@/lib/domain/catalog';

export interface Atalho {
  chave: string;
  rotulo: string;
  href: string;
}

export function atalhoDaCategoria(slug: string): Atalho {
  return { chave: `c-${slug}`, rotulo: categoryLabel(slug), href: `/busca?categoria=${encodeURIComponent(slug)}` };
}

export function atalhoDaMarca(marca: string): Atalho {
  return { chave: `m-${marca}`, rotulo: marca, href: `/busca?marca=${encodeURIComponent(marca)}` };
}

export function atalhoDoTermo(termo: string): Atalho {
  return { chave: `t-${termo}`, rotulo: termo, href: `/busca?q=${encodeURIComponent(termo)}` };
}

/** Seções da loja, na ordem do menu. Quem digita o nome de uma delas recebe o link da própria seção. */
const SECOES: { nome: string; href: string }[] = [
  { nome: 'Novidades', href: '/novidades' },
  { nome: 'Feminino', href: '/feminino' },
  { nome: 'Masculino', href: '/masculino' },
  { nome: 'Complementos', href: '/complementos' },
];

/** Seções que o termo cita: "masculino", "masculina", "novidade", "complemento" ou o nome com erro de digitação. */
export function atalhosDeSecao(termo: string): Atalho[] {
  const citadas = new Set(nomesCitados(termo, SECOES.map((s) => s.nome)));
  return SECOES.filter((s) => citadas.has(s.nome)).map((s) => ({ chave: `s-${s.href}`, rotulo: s.nome, href: s.href }));
}

/**
 * Termos próximos de `termo`, sem repetir o que a tela já mostra em outro grupo (`jaMostrados`: seções, categorias e
 * marcas listadas à parte) nem o próprio termo. A seção citada vem primeiro, mesmo com o nome igual ao termo: o link
 * leva à lista da seção, não a outra busca. A comparação ignora acentos e maiúsculas.
 */
export function atalhosProximos(pecas: SearchableProduct[], termo: string, jaMostrados: string[] = []): Atalho[] {
  const categorias = new Set(pecas.map((p) => p.category));
  const marcas = new Set(pecas.map((p) => p.brand));
  const mostrados = new Set(jaMostrados.map(normalizeText));
  const atalhos: Atalho[] = atalhosDeSecao(termo).filter((a) => !mostrados.has(normalizeText(a.rotulo)));
  const vistos = new Set([normalizeText(termo), ...mostrados, ...atalhos.map((a) => normalizeText(a.rotulo))]);
  for (const proximo of suggestionsFor(pecas, termo)) {
    const chave = normalizeText(proximo);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    if (categorias.has(proximo)) atalhos.push(atalhoDaCategoria(proximo));
    else if (marcas.has(proximo)) atalhos.push(atalhoDaMarca(proximo));
    else atalhos.push(atalhoDoTermo(proximo));
  }
  return atalhos;
}
