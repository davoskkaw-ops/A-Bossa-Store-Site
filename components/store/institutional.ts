// Textos institucionais curtos e genéricos. Tudo que depende da operação real está marcado como pendente.
export const POLICY_PAGES = {
  privacidade: {
    title: 'Política de privacidade',
    paragraphs: [
      'Guardamos os dados que você informa para criar a conta, entregar pedidos e responder ao atendimento: nome, e-mail, endereços e histórico de compras.',
      'Senhas são guardadas apenas como código de proteção (hash). Não exibimos senha nem recebemos dados de cartão na loja.',
      'Você pode atualizar seus dados e endereços na conta. Pedidos de exclusão e outros direitos são tratados pelo atendimento.',
    ],
  },
  cookies: {
    title: 'Cookies',
    paragraphs: [
      'Usamos um cookie de sessão para manter você conectado e um armazenamento local do navegador para guardar a sacola neste aparelho.',
      'Não usamos cookies de publicidade nesta versão. Outras categorias serão listadas aqui antes de qualquer uso.',
    ],
  },
  termos: {
    title: 'Termos de uso',
    paragraphs: [
      'A navegação na vitrine é livre. Para concluir um pedido é preciso ter conta.',
      'Preço, frete, descontos e disponibilidade são confirmados no momento do pedido. Antes de confirmar, o total aparece na tela.',
    ],
  },
  reembolsos: {
    title: 'Reembolsos',
    paragraphs: [
      'Quando um pagamento é estornado, o valor volta pelo mesmo meio de pagamento. O prazo depende da instituição financeira.',
      'Prazos e condições específicos ainda estão pendentes de confirmação.',
    ],
  },
  trocas: {
    title: 'Trocas e devoluções',
    paragraphs: [
      'Trocas de tamanho ou cor, quando houver estoque, são pedidas pela conta, em Meus pedidos.',
      'Prazos, condições e canais de devolução ainda estão pendentes de confirmação.',
    ],
  },
  entregas: {
    title: 'Entregas',
    paragraphs: [
      'O frete é calculado pelo CEP informado na sacola e no checkout. Quando não há cotação para o CEP, a loja informa a indisponibilidade em vez de cobrar zero.',
      'O prazo de entrega é confirmado após a aprovação do pagamento. Modalidades e prazos ainda estão pendentes de confirmação.',
    ],
  },
} as const;

export type PolicySlug = keyof typeof POLICY_PAGES;

export function isPolicySlug(value: string): value is PolicySlug {
  return Object.prototype.hasOwnProperty.call(POLICY_PAGES, value);
}

export const FAQ: { question: string; answer: string }[] = [
  {
    question: 'Preciso de conta para comprar?',
    answer: 'Sim. Você pode navegar e montar a sacola sem conta, mas o pedido só é fechado com uma conta.',
  },
  {
    question: 'Quais formas de pagamento existem?',
    answer: 'Pix está disponível. O cartão de crédito depende da conexão com o Mercado Pago, ainda pendente. As opções aparecem na etapa de pagamento.',
  },
  {
    question: 'Como sei o prazo e o valor do frete?',
    answer: 'Informe o CEP na sacola. O frete e o total aparecem antes da confirmação. Se não houver cotação para o seu CEP, a loja avisa.',
  },
  {
    question: 'Como acompanho meu pedido?',
    answer: 'Em Meus pedidos, na sua conta. Lá aparecem o pagamento, a separação e o código de rastreio, quando houver.',
  },
  {
    question: 'Como troco de tamanho ou cor?',
    answer: 'Veja as regras em Trocas e devoluções. O pedido de troca depende de estoque e de análise do atendimento.',
  },
];

export const CHANNELS = {
  email: 'atendimento@abossastore.com.br',
  whatsapp: 'Número a confirmar',
  hours: 'Horário a confirmar',
} as const;
