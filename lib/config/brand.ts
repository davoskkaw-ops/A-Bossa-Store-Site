// Identidade e parâmetros da marca. Textos e cores seguem o Guia de criação (páginas 3 e 21).

export const BRAND = {
  name: 'Bossa',
  /** Usado no rodapé institucional: "a Bossa". */
  institutionalName: 'a Bossa',
  established: 'EST. 2026',
  domain: 'abossastore.com.br',
  siteUrl: 'https://abossastore.com.br',
  locale: 'pt-BR',
  currency: 'BRL',
  copyright: 'Copyright © 2026 Bossa. Todos os direitos reservados.',
  /** Mensagem fixa da página inicial, abaixo do nome. */
  tagline: 'A roupa é o ponto de partida. Relógios, perfumes e acessórios completam cada look.',
  /** Mensagem do rodapé quando não há exemplo de entrega. */
  supportEmail: 'atendimento@abossastore.com.br',
} as const;

export const COLORS = {
  marfim: '#F8F4EB',
  linho: '#EFE7D9',
  cafe: '#39271F',
  cacau: '#564036',
  bento: '#E5D4BA',
} as const;

/**
 * Parâmetros comerciais. O guia diz que "valores comerciais dependem de configuração":
 * os padrões abaixo são provisórios e ficam desligados até a confirmação do responsável.
 */
export const COMMERCIAL_DEFAULTS = {
  pixDiscountPercent: 0,
  discountsAccumulate: false,
  lowStockThreshold: 3,
  localDeliveryCents: 1200,
  localDeliveryCep: { from: '50000000', to: '53999999' },
  freeShippingFromCents: null as number | null,
  /** Só à vista, até a responsável definir o parcelamento em Configurações. */
  installments: { max: 1, minCents: 0 },
  /** Desligada até a responsável dizer onde e como a retirada acontece. */
  pickup: { enabled: false as boolean, instructions: '' as string },
} as const;
