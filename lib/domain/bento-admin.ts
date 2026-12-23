// Bento interno: consulta, rascunho e execução, com permissão do papel atual.
import type { Role } from '@/lib/data/types';

export type BentoKind = 'consulta' | 'rascunho' | 'execucao';

export interface BentoAdminReply {
  kind: BentoKind;
  text: string;
  needsConfirm: boolean;
  confirmLabel?: string;
  action?: string;
  links: { label: string; href: string }[];
  blocked?: boolean;
}

const COST_WORDS = /(custo|margem|lucro|financeiro|pre[cç]o de custo)/i;
const CLIENT_WORDS = /(cliente|e-?mail|telefone|endere[cç]o|cpf)/i;
const IMPACT_WORDS = /(publicar|estornar|excluir|apagar|enviar mensagem|alterar permiss)/i;

export function classifyAdminBento(message: string): BentoKind {
  if (IMPACT_WORDS.test(message) || /(aplica|executa|confirma|desfaz|restaura)/i.test(message)) return 'execucao';
  if (/(troca|rascunho|simula|gera|faz um v[ií]deo|prepara)/i.test(message)) return 'rascunho';
  return 'consulta';
}

export function canSeeCosts(roles: Role[]): boolean {
  return roles.includes('gestao');
}

export function canSeeClients(roles: Role[]): boolean {
  return roles.includes('gestao');
}

export function replyAdminBento(input: {
  message: string;
  roles: Role[];
  panel: 'loja' | 'conteudo';
  path: string;
}): BentoAdminReply {
  const message = input.message.trim();
  const kind = classifyAdminBento(message);

  if (!canSeeCosts(input.roles) && COST_WORDS.test(message)) {
    return {
      kind: 'consulta',
      text: 'Este papel não consulta custo, margem ou financeiro. Peça a alguém da gestão.',
      needsConfirm: false,
      links: [],
      blocked: true,
    };
  }
  if (!canSeeClients(input.roles) && CLIENT_WORDS.test(message)) {
    return {
      kind: 'consulta',
      text: 'Este papel não consulta dados de clientes. O Admin de Conteúdo não abre cadastro pessoal.',
      needsConfirm: false,
      links: [],
      blocked: true,
    };
  }

  if (/sem foto|sem medidas/i.test(message)) {
    return {
      kind: 'consulta',
      text: 'Vou listar os produtos publicados sem foto comercial ou sem medidas. Os recortes atuais são de demonstração.',
      needsConfirm: false,
      links: [{ label: 'Abrir produtos', href: '/admin/produtos' }],
    };
  }

  if (/simula/i.test(message) && /desconto|pix/i.test(message)) {
    return {
      kind: 'rascunho',
      text: 'Simulação apenas, sem aplicar. Exemplo com 5% no Pix: uma peça de R$ 189,00 passaria a R$ 179,55. Itens abaixo da margem de 30% entram na lista de revisão. Nada é aplicado.',
      needsConfirm: false,
      links: [{ label: 'Abrir promoções', href: '/admin/promocoes' }],
    };
  }

  if (/segunda pe[cç]a da abertura/i.test(message) || /troca a segunda/i.test(message)) {
    return {
      kind: 'rascunho',
      text: 'Posso criar um rascunho da abertura com a peça pedida na segunda posição e preservar a ordem das demais. A vitrine pública só muda depois da publicação.',
      needsConfirm: true,
      confirmLabel: 'Criar rascunho da abertura',
      action: 'draft-hero',
      links: [{ label: 'Abrir página inicial', href: '/conteudo' }],
    };
  }

  if (/v[ií]deo vertical/i.test(message)) {
    return {
      kind: 'rascunho',
      text: 'Vou conferir as mídias, montar a sequência 9:16 e colocar o vídeo na fila. O aviso de pronto só aparece quando o arquivo existir.',
      needsConfirm: true,
      confirmLabel: 'Gerar vídeo de demonstração',
      action: 'queue-video',
      links: [{ label: 'Abrir fila', href: '/conteudo/fila' }],
    };
  }

  if (/desfaz/i.test(message)) {
    return {
      kind: 'execucao',
      text: 'Restaurar a versão anterior da home altera a vitrine pública. Confirme para continuar.',
      needsConfirm: true,
      confirmLabel: 'Restaurar versão anterior',
      action: 'restore-home',
      links: [{ label: 'Abrir publicação', href: '/conteudo/publicacao' }],
    };
  }

  if (kind === 'execucao') {
    return {
      kind,
      text: 'Esta ação tem impacto. Confirme antes de executar. Sem conexão real, o que depender de serviço externo fica pendente.',
      needsConfirm: true,
      confirmLabel: 'Confirmar ação',
      action: 'confirm-impact',
      links: [],
    };
  }

  return {
    kind,
    text: `Estou no ${input.panel === 'loja' ? 'Admin da Loja' : 'Admin de Conteúdo'}, em ${input.path}. Posso consultar, preparar rascunho ou pedir confirmação para executar.`,
    needsConfirm: false,
    links: [],
  };
}
