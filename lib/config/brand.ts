// Identidade e parâmetros da marca. Textos e cores seguem o Guia de criação (páginas 3 e 21).

export const BRAND = {
  name: 'Bossa',
  /** Assinatura visual da abertura e do cabeçalho compacto. */
  wordmark: 'BOSSA',
  /** Usado no rodapé institucional: "a Bossa". */
  institutionalName: 'a Bossa',
  domain: 'abossastore.com.br',
  siteUrl: 'https://abossastore.com.br',
  locale: 'pt-BR',
  currency: 'BRL',
  copyright: 'Copyright © 2026 Bossa. Todos os direitos reservados.',
  /** Texto curto da home. Sem história de fundação inventada. */
  tagline: 'Roupas para vestir e combinar. Relógios, perfumes e acessórios entram quando fizer sentido.',
  /** Contato provisório da prévia. Não é um canal oficial confirmado. */
  supportEmail: 'atendimento@abossastore.com.br',
} as const;

/** Didot comercial não está no repositório. GFS Didot (OFL) é a substituição temporária. */
export const FONT_NOTICE = {
  requested: 'Didot',
  temporary: 'GFS Didot',
  license: 'SIL Open Font License 1.1',
  body: 'Jost',
  difference:
    'GFS Didot preserva o contraste de traço da família Didot, com desenho um pouco mais aberto e menos condensado que a Didot comercial. A troca pelo arquivo licenciado fica pendente.',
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
  /** Margem inicial quando nenhuma regra foi definida. */
  defaultMarginPercent: 30,
  localDeliveryCents: 1200,
  localDeliveryCep: { from: '50000000', to: '53999999' },
  freeShippingFromCents: null as number | null,
} as const;
