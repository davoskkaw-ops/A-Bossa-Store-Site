'use server';

// Aviso de reposição na página da peça. Funciona com ou sem conta; o servidor confere tudo de novo.
import { getSessionUser } from '@/lib/auth/session';
import { write } from '@/lib/data/repository';
import { pedirAvisoReposicao, type RespostaDeAviso } from '@/lib/services/reposicao';

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

export async function pedirAvisoReposicaoAction(pedido: {
  productId: string;
  sku: string;
  email: string;
  autorizado: boolean;
  /** Frase de autorização que estava na tela. */
  frase: string;
}): Promise<RespostaDeAviso> {
  const user = await getSessionUser();
  return write((s) =>
    pedirAvisoReposicao(
      s,
      {
        productId: texto(pedido?.productId, 80),
        sku: texto(pedido?.sku, 80),
        email: texto(pedido?.email, 400),
        autorizado: pedido?.autorizado === true,
        frase: texto(pedido?.frase, 400),
        userId: user?.id,
      },
      new Date(),
    ),
  );
}
