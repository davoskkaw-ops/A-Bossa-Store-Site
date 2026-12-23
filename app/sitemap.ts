import type { MetadataRoute } from 'next';
import { BRAND } from '@/lib/config/brand';
import { loadPublishedProducts } from '@/components/store/data';

// Somente páginas públicas: vitrine, institucionais e produtos publicados.
const STATIC_PATHS = [
  '/',
  '/roupas',
  '/mulheres',
  '/homens',
  '/complementos',
  '/novidades',
  '/sobre',
  '/ajuda',
  '/politicas/privacidade',
  '/politicas/cookies',
  '/politicas/termos',
  '/politicas/reembolsos',
  '/politicas/trocas',
  '/politicas/entregas',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const base: MetadataRoute.Sitemap = STATIC_PATHS.map((path) => ({
    url: `${BRAND.siteUrl}${path}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: path === '/' ? 1 : 0.6,
  }));

  try {
    const products = await loadPublishedProducts();
    const items: MetadataRoute.Sitemap = products.map((p) => ({
      url: `${BRAND.siteUrl}/produto/${p.slug}`,
      lastModified: new Date(p.updatedAt),
      changeFrequency: 'weekly',
      priority: 0.8,
    }));
    return [...base, ...items];
  } catch {
    // Sem dados disponíveis, o mapa segue com as páginas fixas.
    return base;
  }
}
