// Atalhos da busca. Termos próximos do que foi digitado (categorias, marcas e etiquetas das peças publicadas)
// viram links: a categoria abre a lista da categoria, a marca abre a lista da marca, a etiqueta refaz a busca.
// Funções puras: servem ao painel da busca (navegador) e à página /busca (servidor).
import { categoryLabel } from '@/components/store/labels';
import { normalizeText, suggestionsFor, type SearchableProduct } from '@/lib/domain/catalog';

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

/**
 * Termos próximos de `termo`, sem repetir o próprio termo nem o que a tela já mostra em outro grupo
 * (`jaMostrados`: categorias e marcas listadas à parte). A comparação ignora acentos e maiúsculas.
 */
export function atalhosProximos(pecas: SearchableProduct[], termo: string, jaMostrados: string[] = []): Atalho[] {
  const categorias = new Set(pecas.map((p) => p.category));
  const marcas = new Set(pecas.map((p) => p.brand));
  const vistos = new Set([normalizeText(termo), ...jaMostrados.map(normalizeText)]);
  const atalhos: Atalho[] = [];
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
