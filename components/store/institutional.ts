// Textos institucionais curtos. O site público não mostra avisos internos: prazos, condições e revisão jurídica que
// ainda faltam estão em docs/PENDENCIAS.md.
export const POLICY_PAGES = {
  privacidade: {
    title: 'Privacidade',
    paragraphs: [
      'Guardamos os dados que você informa para criar a conta, entregar pedidos e responder ao atendimento: nome, e-mail, endereços e histórico de compras.',
      'Quando você pede o aviso de reposição de uma peça esgotada, guardamos o e-mail informado e a peça só para esse aviso.',
      'Sua senha é guardada de forma protegida e ninguém da loja consegue vê-la. Também não guardamos dados de cartão.',
      'Você pode atualizar seus dados e endereços na conta. Pedidos de exclusão e outros direitos são tratados pelo atendimento.',
    ],
  },
  cookies: {
    title: 'Cookies',
    paragraphs: [
      'Usamos um cookie de sessão para manter você conectado e o armazenamento local do navegador para guardar a sacola neste aparelho. Depois que você entra, a sacola também fica guardada na sua conta e aparece em outros aparelhos.',
      'Não usamos cookies de publicidade. Se isso mudar, esta página será atualizada antes.',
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
      'Para saber como está um reembolso, abra o pedido na sua conta ou fale com o atendimento.',
    ],
  },
  trocas: {
    title: 'Trocas e devoluções',
    paragraphs: [
      'A troca de tamanho ou cor, quando houver estoque, e a devolução são pedidas pela conta, no pedido já entregue.',
      'Cada pedido recebe um protocolo. Espere a resposta da equipe antes de enviar a peça: ela traz a orientação para o seu caso.',
    ],
  },
  entregas: {
    title: 'Entregas e prazos',
    paragraphs: [
      'O frete é calculado pelo CEP informado na sacola e no checkout. Se não houver entrega para o seu CEP, a loja avisa antes do pagamento.',
      'O prazo de entrega é confirmado após a aprovação do pagamento. Depois do envio, o andamento aparece em Meus pedidos.',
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
    answer: 'Você pode pagar com Pix ou cartão de crédito. As opções disponíveis aparecem na etapa de pagamento, antes de confirmar o pedido.',
  },
  {
    question: 'Como sei o prazo e o valor do frete?',
    answer: 'Informe o CEP na sacola. O frete e o total aparecem antes da confirmação. Se não houver entrega para o seu CEP, a loja avisa.',
  },
  {
    question: 'Como acompanho meu pedido?',
    answer: 'Em Meus pedidos, na sua conta. Lá aparecem o pagamento, a separação e o código de rastreio, quando houver.',
  },
  {
    question: 'Como troco de tamanho ou cor?',
    answer: 'Veja as regras em Trocas e devoluções. O pedido é feito pela conta, depois da entrega, e passa pela análise do atendimento. A troca também depende de estoque.',
  },
];

export const CHANNELS = {
  email: 'atendimento@abossastore.com.br',
} as const;
