import type { Metadata, Viewport } from 'next';
import { Bodoni_Moda, Jost } from 'next/font/google';
import { BRAND } from '@/lib/config/brand';
import './globals.css';

// Bodoni Moda é a aproximação editorial do Didot (guia, página 3). Confirmar a licença do Didot antes de usar.
// Fonte variável com peso (400 a 900) e tamanho óptico: os pesos usados são reais, sem negrito sintético.
const serif = Bodoni_Moda({
  subsets: ['latin'],
  variable: '--font-serif',
  display: 'swap',
  style: 'normal',
  axes: ['opsz'],
});
// O itálico só aparece no título da sacola: entra na mesma família, mas não disputa a rede com a primeira tela.
const serifItalico = Bodoni_Moda({
  subsets: ['latin'],
  variable: '--font-serif-italico',
  display: 'swap',
  style: 'italic',
  axes: ['opsz'],
  preload: false,
});
const sans = Jost({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.siteUrl),
  title: {
    default: 'Bossa · Moda, relógios, perfumes e acessórios',
    template: '%s · Bossa',
  },
  description:
    'Bossa: moda feminina, masculina e unissex, com relógios, perfumes e acessórios para completar cada look. Recife.',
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
    <html lang="pt-BR" className={`${serif.variable} ${serifItalico.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
