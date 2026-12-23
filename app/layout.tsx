import type { Metadata, Viewport } from 'next';
import { GFS_Didot, Jost } from 'next/font/google';
import { BRAND } from '@/lib/config/brand';
import './globals.css';

// Didot comercial não foi fornecida. GFS Didot (OFL) é a substituição temporária: contraste de traço
// próximo, desenho um pouco mais aberto. Jost cobre descrições, preços, filtros, formulários e tabelas.
const serif = GFS_Didot({ subsets: ['latin'], weight: '400', variable: '--font-serif', display: 'swap' });
const sans = Jost({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.siteUrl),
  title: {
    default: 'Bossa · Moda, relógios, perfumes e acessórios',
    template: '%s · Bossa',
  },
  description: 'Loja de moda Bossa. Roupas para vestir e combinar, com relógios, perfumes e acessórios.',
  applicationName: 'Bossa',
  openGraph: {
    type: 'website',
    siteName: 'Bossa',
    locale: 'pt_BR',
    url: BRAND.siteUrl,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#F8F4EB',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${serif.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
