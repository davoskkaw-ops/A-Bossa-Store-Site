'use server';

// Server actions da conta: favoritos, endereços, nome e senha. Sempre limitadas ao cliente da sessão.
import { revalidatePath } from 'next/cache';
import { ipDoPedido } from '@/lib/auth/limite';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { getSessionUser } from '@/lib/auth/session';
import { newId, read, write } from '@/lib/data/repository';
import { checkPasswordPolicy, requireText } from '@/lib/domain/validation';
import {
  normalizeAddressInput,
  validateEndereco,
  validateNomeCompleto,
} from '@/components/store/checkout-rules';
import { normalizarPreferencias } from '@/lib/domain/preferences';
import { ANEXO_LIMITE_BYTES, campoDeArquivoVazio, type AnexoInput } from '@/lib/domain/atendimento';
import { encerrarAcessos } from '@/lib/services/acesso';
import { cancelarPeloCliente, registrarMensagem, solicitarTroca } from '@/lib/services/atendimento';
import { comLimiteDeEntrada } from '@/lib/services/limite-de-acesso';

export interface AccountState {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string>;
  values?: Record<string, string>;
}

const ADDRESS_LIMIT = 10;

function field(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === 'string' ? v : '';
}

export async function toggleFavoriteAction(
  productId: string,
): Promise<{ ok: true; favorited: boolean } | { ok: false; error: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: 'Entre na sua conta para salvar favoritos.' };
  if (typeof productId !== 'string' || productId.length === 0 || productId.length > 60) {
    return { ok: false, error: 'Peça inválida.' };
  }
  const result = await write((s) => {
    const exists = s.products.some((p) => p.id === productId && p.status === 'publicado');
    const u = s.users.find((x) => x.id === user.id);
    if (!exists || !u) return null;
    const has = u.favorites.includes(productId);
    u.favorites = has ? u.favorites.filter((x) => x !== productId) : [...u.favorites, productId].slice(0, 200);
    return { favorited: !has };
  });
  if (!result) return { ok: false, error: 'Esta peça não está disponível.' };
  revalidatePath('/conta/favoritos');
  return { ok: true, favorited: result.favorited };
}

export async function saveAddressAction(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Entre na sua conta para salvar endereços.' };

  const id = field(formData, 'id').trim();
  const label = field(formData, 'label').trim();
  const values: Record<string, string> = {
    label,
    cep: field(formData, 'cep'),
    street: field(formData, 'street'),
    number: field(formData, 'number'),
    complement: field(formData, 'complement'),
    district: field(formData, 'district'),
    city: field(formData, 'city'),
    uf: field(formData, 'uf'),
  };
  const normalized = normalizeAddressInput(values);
  const errors = validateEndereco(normalized);
  const labelError = requireText(label, 'Identificação', 30, 'Dê um nome a este endereço, como Casa ou Trabalho.');
  if (labelError) errors.label = labelError;
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };

  const outcome = await write((s) => {
    const u = s.users.find((x) => x.id === user.id);
    if (!u) return 'sem_conta' as const;
    if (id) {
      const idx = u.addresses.findIndex((a) => a.id === id);
      if (idx < 0) return 'nao_encontrado' as const;
      u.addresses[idx] = { id, label, ...normalized };
      return 'ok' as const;
    }
    // O mesmo endereço enviado de novo (clique duplo, conexão ruim) já está salvo.
    const texto = JSON.stringify({ label, ...normalized });
    if (u.addresses.some(({ id: _id, ...a }) => JSON.stringify({ label: a.label, ...normalizeAddressInput(a) }) === texto)) return 'ok' as const;
    if (u.addresses.length >= ADDRESS_LIMIT) return 'limite' as const;
    u.addresses.push({ id: newId('addr'), label, ...normalized });
    return 'ok' as const;
  });

  const messages = {
    sem_conta: 'Conta não encontrada.',
    nao_encontrado: 'Este endereço não existe mais.',
    limite: `Você pode salvar até ${ADDRESS_LIMIT} endereços.`,
  } as const;
  if (outcome !== 'ok') return { ok: false, message: messages[outcome] };

  revalidatePath('/conta/enderecos');
  revalidatePath('/checkout');
  return { ok: true, message: id ? 'Endereço atualizado.' : 'Endereço salvo.' };
}

export async function removeAddressAction(id: string): Promise<AccountState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Entre na sua conta para alterar endereços.' };
  if (typeof id !== 'string' || id.length === 0 || id.length > 60) return { ok: false, message: 'Endereço inválido.' };
  const removed = await write((s) => {
    const u = s.users.find((x) => x.id === user.id);
    if (!u) return false;
    const before = u.addresses.length;
    u.addresses = u.addresses.filter((a) => a.id !== id);
    return u.addresses.length !== before;
  });
  if (!removed) return { ok: false, message: 'Este endereço não existe mais.' };
  revalidatePath('/conta/enderecos');
  revalidatePath('/checkout');
  return { ok: true, message: 'Endereço removido.' };
}

export async function updateNameAction(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Entre na sua conta para alterar seus dados.' };
  const name = field(formData, 'name').trim();
  const nameError = validateNomeCompleto(name);
  if (nameError) return { ok: false, errors: { name: nameError }, values: { name } };
  await write((s) => {
    const u = s.users.find((x) => x.id === user.id);
    if (u) u.name = name;
  });
  revalidatePath('/conta', 'layout');
  return { ok: true, message: 'Nome atualizado.' };
}

export async function changePasswordAction(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Entre na sua conta para trocar a senha.' };
  const current = field(formData, 'atual');
  const next = field(formData, 'nova');
  const confirm = field(formData, 'confirma');

  // A senha atual errada soma nos mesmos limites da entrada: quem toma uma sessão aberta não a descobre por aqui.
  const ip = await ipDoPedido();
  const conferida = await write((s) =>
    comLimiteDeEntrada(s, ip, { email: user.email, fatores: ['senha'] }, new Date(), () => {
      const hash = s.users.find((u) => u.id === user.id)?.passwordHash;
      return current && hash && verifyPassword(current, hash)
        ? ({ ok: true } as const)
        : ({ ok: false, error: 'Senha atual incorreta.', tentativaErrada: !!current } as const);
    }),
  );

  // Erros nunca devolvem os valores digitados: senha não volta para a tela.
  const errors: Record<string, string> = {};
  if (!conferida.ok) errors.atual = conferida.error;
  const policy = checkPasswordPolicy(next);
  if (!policy.ok) errors.nova = policy.message ?? 'Senha inválida.';
  if (next !== confirm) errors.confirma = 'A confirmação não é igual à nova senha.';
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const hash = hashPassword(next);
  const encerradas = await write((s) => {
    const u = s.users.find((x) => x.id === user.id);
    if (u) u.passwordHash = hash;
    // Quem entrou com a senha antiga em outro navegador precisa entrar de novo.
    return encerrarAcessos(s, user.id, new Date(), user.sessionId);
  });
  revalidatePath('/conta/dados');
  return { ok: true, message: encerradas > 0 ? 'Senha alterada. As outras sessões da conta foram encerradas.' : 'Senha alterada.' };
}

// ---------------------------------------------------------------- Atendimento, trocas, cancelamento e preferências

/** Arquivo do formulário. O que passa do limite nem é lido: segue só com o tamanho, para a mensagem de erro. */
async function arquivoAnexo(formData: FormData): Promise<AnexoInput | undefined> {
  const anexo = formData.get('anexo');
  if (!(anexo instanceof File) || campoDeArquivoVazio(anexo.name, anexo.size)) return undefined;
  const conteudo = anexo.size <= ANEXO_LIMITE_BYTES ? new Uint8Array(await anexo.arrayBuffer()) : undefined;
  return { name: anexo.name, sizeBytes: anexo.size, conteudo };
}

/** Mensagem ao atendimento. Só aceita pedido da própria conta. */
export async function enviarAtendimentoAction(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Entre na sua conta para enviar uma mensagem.' };
  const orderId = field(formData, 'orderId').trim();
  const attachment = await arquivoAnexo(formData);
  const result = await write((s) =>
    registrarMensagem(
      s,
      user.id,
      { tema: field(formData, 'tema'), orderId: orderId || undefined, body: field(formData, 'body'), attachment },
      new Date(),
    ),
  );
  if (!result.ok) return { ok: false, message: result.erro, errors: result.erros };
  revalidatePath('/ajuda');
  return { ok: true, message: result.mensagem };
}

/** Pedido de troca ou devolução de parte do pedido. O protocolo volta na mensagem de sucesso. */
export async function solicitarTrocaAction(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Entre na sua conta para pedir uma troca ou devolução.' };
  const orderId = field(formData, 'orderId').trim();
  const qty = Number(field(formData, 'qty'));
  const attachment = await arquivoAnexo(formData);
  const result = await write((s) =>
    solicitarTroca(
      s,
      user.id,
      orderId,
      { kind: field(formData, 'kind'), sku: field(formData, 'sku'), qty, motivo: field(formData, 'motivo'), attachment, quer: formData.has('quer') ? field(formData, 'quer') : undefined },
      new Date(),
    ),
  );
  if (!result.ok) return { ok: false, message: result.erro, errors: result.erros };
  revalidatePath(`/conta/pedidos/${orderId}`);
  revalidatePath('/conta/trocas');
  return { ok: true, message: result.mensagem };
}

/** Cancelamento pelo cliente: só antes da separação e sem pagamento aprovado. */
export async function cancelarPedidoClienteAction(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Entre na sua conta para cancelar um pedido.' };
  const orderId = field(formData, 'orderId').trim();
  const result = await write((s) => cancelarPeloCliente(s, user.id, orderId, field(formData, 'motivo'), new Date()));
  if (!result.ok) return { ok: false, message: result.erro };
  revalidatePath(`/conta/pedidos/${orderId}`);
  revalidatePath('/conta/pedidos');
  return { ok: true, message: 'Pedido cancelado. A reserva de estoque foi liberada.' };
}

/** Preferências de canal e alerta. Campos não enviados ficam desligados. */
export async function salvarPreferenciasAction(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Entre na sua conta para salvar preferências.' };
  const marcado = (nome: string) => formData.get(nome) === 'on';
  const prefs = normalizarPreferencias({
    canais: { email: marcado('email'), whatsapp: marcado('whatsapp') },
    alertas: { precoBaixou: marcado('precoBaixou'), reposicao: marcado('reposicao'), sacolaAbandonada: marcado('sacolaAbandonada') },
    frequencia: field(formData, 'frequencia'),
  });
  const salvo = await write((s) => {
    const u = s.users.find((x) => x.id === user.id);
    if (!u) return false;
    u.preferences = prefs;
    s.audit.push({ at: new Date().toISOString(), actor: `cliente:${user.id}`, area: 'conta', text: 'Preferências de comunicação alteradas.' });
    return true;
  });
  if (!salvo) return { ok: false, message: 'Conta não encontrada.' };
  revalidatePath('/conta/dados');
  return { ok: true, message: 'Preferências salvas.' };
}

