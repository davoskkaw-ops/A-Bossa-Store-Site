// Textos padrão da loja: valem enquanto a gestão não publicar outros em Configurações, Textos da loja. O site público não
// mostra avisos internos: prazos, condições e revisão jurídica que ainda faltam estão em docs/PENDENCIAS.md.
import { BRAND } from '@/lib/config/brand';
import type { LinksDaLoja, PerguntaFrequente, PoliticasEAjuda, TextosDoAviso } from '@/lib/data/types';

export const POLITICAS_PADRAO: PoliticasEAjuda['politicas'] = {
  privacidade: {
    title: 'Privacidade',
    paragraphs: [
      'Guardamos os dados que você informa para criar a conta, entregar pedidos e responder ao atendimento: nome, e-mail, endereços e histórico de compras.',
      'Quando você pede o aviso de reposição de uma peça esgotada, guardamos o e-mail informado e a peça só para esse aviso.',
      'Quando você digita o CEP de um endereço, ele é consultado em um serviço público de endereços, hoje o ViaCEP, para preencher rua, bairro e cidade. Só o CEP é enviado nessa consulta.',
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
};

export type PolicySlug = keyof PoliticasEAjuda['politicas'];

export function isPolicySlug(value: string): value is PolicySlug {
  return Object.prototype.hasOwnProperty.call(POLITICAS_PADRAO, value);
}

/** A resposta desta pergunta vem da lista de meios de pagamento, e não de um texto escrito. */
export const PERGUNTA_DE_PAGAMENTO = 'pagamento';

export const PERGUNTAS_PADRAO: PerguntaFrequente[] = [
  {
    id: 'conta',
    question: 'Preciso de conta para comprar?',
    answer: 'Sim. Você pode navegar e montar a sacola sem conta, mas o pedido só é fechado com uma conta.',
  },
  {
    id: PERGUNTA_DE_PAGAMENTO,
    question: 'Quais formas de pagamento existem?',
    answer: '',
  },
  {
    id: 'frete',
    question: 'Como sei o prazo e o valor do frete?',
    answer: 'Informe o CEP na sacola. O frete e o total aparecem antes da confirmação. Se não houver entrega para o seu CEP, a loja avisa.',
  },
  {
    id: 'acompanhar',
    question: 'Como acompanho meu pedido?',
    answer: 'Em Meus pedidos, na sua conta. Lá aparecem o pagamento, a separação e o código de rastreio, quando houver.',
  },
  {
    id: 'troca',
    question: 'Como troco de tamanho ou cor?',
    answer: 'Veja as regras em Trocas e devoluções. O pedido é feito pela conta, depois da entrega, e passa pela análise do atendimento. A troca também depende de estoque.',
  },
];

export const LINKS_PADRAO: LinksDaLoja = {
  instagram: '',
  tiktok: '',
  whatsapp: '',
  email: BRAND.supportEmail,
  meios: ['visa', 'mastercard', 'elo', 'amex', 'hipercard', 'pix'],
};

/** `autorizacao` é a frase da caixa de marcar: o que aparece na tela é o que fica guardado em cada pedido de aviso. */
export const AVISOS_PADRAO: TextosDoAviso = {
  autorizacao: 'Autorizo a Bossa a usar este e-mail para me avisar quando esta opção voltar ao estoque.',
  confirmacao: 'Pedido de aviso guardado.',
};
