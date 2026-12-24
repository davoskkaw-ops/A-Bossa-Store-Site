// Bento: cinco expressões, transições e respostas. Regras do guia (página 21):
// sem boca, sem sobrancelhas; irritado nunca é dirigido ao cliente; nunca pede senha, código ou cartão.

export type BentoExpression = 'neutro' | 'feliz' | 'triste' | 'irritado' | 'entusiasmado';

export const BENTO_EXPRESSIONS: BentoExpression[] = ['neutro', 'feliz', 'triste', 'irritado', 'entusiasmado'];

export const BENTO_EXPRESSION_LABEL: Record<BentoExpression, string> = {
  neutro: 'Neutro',
  feliz: 'Feliz',
  triste: 'Triste',
  irritado: 'Irritado',
  entusiasmado: 'Entusiasmado',
};

export type BentoEvent =
  | { type: 'item_added' }
  | { type: 'order_confirmed' }
  | { type: 'unavailable' }
  | { type: 'error' }
  | { type: 'tapped' }
  | { type: 'new_drop' }
  | { type: 'idle_return' };

/** Expressão resultante de um evento. "irritado" só entra por evento lúdico explícito. */
export function nextExpression(current: BentoExpression, event: BentoEvent): BentoExpression {
  switch (event.type) {
    case 'item_added':
      return 'feliz';
    /** Evento de sucesso (pedido concluído): entusiasmado. */
    case 'order_confirmed':
      return 'entusiasmado';
    case 'unavailable':
    case 'error':
      return 'triste';
    case 'tapped':
    case 'new_drop':
      return 'entusiasmado';
    case 'idle_return':
      return 'neutro';
    default:
      return current;
  }
}

export type BentoIntent =
  | 'saudacao'
  | 'produto'
  | 'combinacao'
  | 'entrega'
  | 'pedido'
  | 'troca'
  | 'dados_pessoais'
  | 'humano'
  | 'desconhecido';

const RULES: { intent: BentoIntent; pattern: RegExp }[] = [
  { intent: 'dados_pessoais', pattern: /(senha|c[oó]digo|cart[aã]o|cvv|cpf do cart|pin\b|login do)/i },
  { intent: 'humano', pattern: /(atendente|humano|pessoa|falar com (a )?equipe|whats ?app)/i },
  { intent: 'pedido', pattern: /(meu pedido|rastre|status do pedido|onde est[aá] meu|pedido #?\d+)/i },
  { intent: 'troca', pattern: /(troca|devolu|reembolso|devolver)/i },
  { intent: 'entrega', pattern: /(entrega|frete|prazo|cep|envio|chega)/i },
  { intent: 'combinacao', pattern: /(combin|look|o que usar|com o que|cor(es)? (voc|outra))/i },
  { intent: 'produto', pattern: /(tamanho|medida|estoque|dispon[ií]vel|pre[cç]o|quanto custa|material|camisa|cal[cç]a|vestido|blazer|bolsa|rel[oó]gio|perfume)/i },
  { intent: 'saudacao', pattern: /^(oi|ol[aá]|bom dia|boa tarde|boa noite|e a[ií])\b/i },
];

export function classifyIntent(message: string): BentoIntent {
  for (const rule of RULES) if (rule.pattern.test(message)) return rule.intent;
  return 'desconhecido';
}

export interface BentoReply {
  intent: BentoIntent;
  text: string;
  expression: BentoExpression;
  /** Ações sugeridas, como rótulos que a interface transforma em links. */
  actions: { label: string; href: string }[];
  /** Quando true, a resposta depende de dados reais e deve ser conferida na loja antes de afirmar. */
  needsStoreData: boolean;
}

export interface BentoContext {
  isLoggedIn: boolean;
}

export function replyFor(message: string, ctx: BentoContext): BentoReply {
  const intent = classifyIntent(message);
  switch (intent) {
    case 'dados_pessoais':
      return {
        intent,
        text: 'Por segurança, eu nunca peço senha, código ou dados de cartão. Para acessar sua conta, use a página de entrada.',
        expression: 'neutro',
        actions: [{ label: 'Entrar na conta', href: '/entrar' }],
        needsStoreData: false,
      };
    case 'humano':
      return {
        intent,
        text: 'Posso encaminhar você para a equipe. Na página de ajuda, sua mensagem recebe um protocolo e a resposta fica guardada lá.',
        expression: 'neutro',
        actions: [{ label: 'Fale conosco', href: '/ajuda#contato' }],
        needsStoreData: false,
      };
    case 'pedido':
      return ctx.isLoggedIn
        ? {
            intent,
            text: 'Você pode acompanhar seus pedidos na sua conta. Se preferir, a equipe confirma o status por aqui.',
            expression: 'neutro',
            actions: [{ label: 'Meus pedidos', href: '/conta/pedidos' }],
            needsStoreData: true,
          }
        : {
            intent,
            text: 'Para ver um pedido, entre na sua conta. Assim eu consigo consultar só os seus dados.',
            expression: 'neutro',
            actions: [{ label: 'Entrar na conta', href: '/entrar' }],
            needsStoreData: false,
          };
    case 'troca':
      return {
        intent,
        text: 'Trocas e devoluções são feitas pela sua conta, em Pedidos. Eu explico o passo a passo.',
        expression: 'neutro',
        actions: [{ label: 'Trocas e devoluções', href: '/politicas/trocas' }],
        needsStoreData: false,
      };
    case 'entrega':
      return {
        intent,
        text: 'O frete é calculado pelo CEP na sacola. Quando a cotação não estiver disponível, eu aviso em vez de mostrar valor.',
        expression: 'neutro',
        actions: [{ label: 'Ver sacola', href: '/sacola' }],
        needsStoreData: true,
      };
    case 'combinacao':
      return {
        intent,
        text: 'Posso mostrar quais peças combinam com o que você escolheu. Confira os looks na página inicial.',
        expression: 'feliz',
        actions: [{ label: 'Ver looks', href: '/#looks' }],
        needsStoreData: true,
      };
    case 'produto':
      return {
        intent,
        text: 'Consulto a loja antes de afirmar preço, prazo ou estoque. Qual peça você quer ver?',
        expression: 'neutro',
        actions: [{ label: 'Feminino', href: '/feminino' }, { label: 'Masculino', href: '/masculino' }],
        needsStoreData: true,
      };
    case 'saudacao':
      return {
        intent,
        text: 'Oi, eu sou o Bento. Posso ajudar com produtos, pedidos e trocas.',
        expression: 'feliz',
        actions: [],
        needsStoreData: false,
      };
    default:
      return {
        intent: 'desconhecido',
        text: 'Ainda não entendi. Você pode perguntar sobre produtos, entrega, pedidos ou trocas. Se preferir, falo com a equipe.',
        expression: 'neutro',
        actions: [{ label: 'Fale conosco', href: '/ajuda#contato' }],
        needsStoreData: false,
      };
  }
}
