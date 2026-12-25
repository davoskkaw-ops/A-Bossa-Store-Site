import { BRAND } from '@/lib/config/brand';
import { loadPublishedProducts } from '@/components/store/data';
import { categoryLabel } from '@/components/store/labels';
import { read } from '@/lib/data/repository';
import { PAGINAS_DE_POLITICA } from '@/lib/domain/textos';
import { POLITICAS, publicado } from '@/lib/services/textos';

/** Os títulos e as categorias mudam no painel: a resposta é montada a cada pedido. */
export const dynamic = 'force-dynamic';

/** Título digitado pela gestão dentro de um link: colchete não fecha o texto antes da hora. */
const noLink = (titulo: string) => titulo.replace(/[[\]\\]/g, '\\$&');

// llms.txt: somente conteúdo público (nome, descrição, categorias e links de políticas). Sem preço, estoque ou dados de clientes.
export async function GET() {
  let categories: string[] = [];
  try {
    const products = await loadPublishedProducts();
    categories = Array.from(new Set(products.map((p) => categoryLabel(p.category)))).sort((a, b) =>
      a.localeCompare(b, 'pt-BR'),
    );
  } catch {
    categories = [];
  }
  const { politicas } = await read((s) => publicado(s, POLITICAS));

  const lines = [
    `# ${BRAND.name}`,
    '',
    `> ${BRAND.tagline}`,
    '',
    `Loja online da Bossa (${BRAND.established}), com moda feminina, masculina e unissex, relógios, perfumes e acessórios. Entrega local no Recife.`,
    '',
    ...(categories.length ? ['## Categorias', ...categories.map((c) => `- ${c}`), ''] : []),
    '## Páginas',
    `- [Feminino](${BRAND.siteUrl}/feminino)`,
    `- [Masculino](${BRAND.siteUrl}/masculino)`,
    `- [Complementos](${BRAND.siteUrl}/complementos)`,
    `- [Novidades](${BRAND.siteUrl}/novidades)`,
    `- [Sobre a marca](${BRAND.siteUrl}/sobre)`,
    `- [Ajuda](${BRAND.siteUrl}/ajuda)`,
    '',
    '## Políticas',
    ...PAGINAS_DE_POLITICA.map((slug) => `- [${noLink(politicas[slug].title)}](${BRAND.siteUrl}/politicas/${slug})`),
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
