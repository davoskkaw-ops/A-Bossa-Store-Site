import { BRAND } from '@/lib/config/brand';
import { loadPublishedProducts } from '@/components/store/data';
import { categoryLabel } from '@/components/store/labels';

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

  const lines = [
    `# ${BRAND.name}`,
    '',
    `> ${BRAND.tagline}`,
    '',
    `Loja online da Bossa (${BRAND.established}), com moda feminina, masculina e unissex, relógios, perfumes e acessórios. Entrega local no Recife.`,
    '',
    '## Categorias',
    ...(categories.length ? categories.map((c) => `- ${c}`) : ['- Em cadastro']),
    '',
    '## Páginas',
    `- [Feminino](${BRAND.siteUrl}/feminino)`,
    `- [Masculino](${BRAND.siteUrl}/masculino)`,
    `- [Complementos](${BRAND.siteUrl}/complementos)`,
    `- [Novidades](${BRAND.siteUrl}/novidades)`,
    `- [Sobre a marca](${BRAND.siteUrl}/sobre)`,
    `- [Ajuda](${BRAND.siteUrl}/ajuda)`,
    '',
    '## Políticas (rascunho para revisão jurídica)',
    `- [Privacidade](${BRAND.siteUrl}/politicas/privacidade)`,
    `- [Cookies](${BRAND.siteUrl}/politicas/cookies)`,
    `- [Termos de uso](${BRAND.siteUrl}/politicas/termos)`,
    `- [Reembolsos](${BRAND.siteUrl}/politicas/reembolsos)`,
    `- [Trocas e devoluções](${BRAND.siteUrl}/politicas/trocas)`,
    `- [Entregas](${BRAND.siteUrl}/politicas/entregas)`,
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
