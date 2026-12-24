import type { MetadataRoute } from 'next';
import { BRAND } from '@/lib/config/brand';

// Páginas de conta, compra, painéis e busca ficam fora da indexação.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/conta', '/checkout', '/sacola', '/pedido/', '/entrar', '/cadastro', '/recuperar', '/verificacao', '/busca', '/admin', '/estudio', '/api/'],
    },
    sitemap: `${BRAND.siteUrl}/sitemap.xml`,
  };
}
