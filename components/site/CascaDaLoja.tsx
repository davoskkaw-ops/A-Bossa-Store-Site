import type { ReactNode } from 'react';
import { CartProvider } from '@/components/cart/CartProvider';
import { CartDrawer } from '@/components/cart/CartDrawer';
import { Header } from '@/components/site/Header';
import { Footer } from '@/components/site/Footer';
import { Bento } from '@/components/bento/Bento';
import { FotosQueFalham } from '@/components/ui/FotosQueFalham';
import { getSessionUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import type { LinksDaLoja } from '@/lib/data/types';
import { toSnapshot } from '@/lib/domain/snapshot';

/**
 * Casca da vitrine: cabeçalho, sacola, rodapé e Bento. Painéis (/admin e /estudio) não usam esta casca.
 * `rascunho` só na prévia da gestão: o rodapé mostra os links ainda não publicados.
 */
export async function CascaDaLoja({ children, rascunho }: { children: ReactNode; rascunho?: LinksDaLoja }) {
  const [user, catalog] = await Promise.all([
    getSessionUser(),
    read((s) => s.products.filter((p) => p.status === 'publicado').map(toSnapshot)),
  ]);
  return (
    <CartProvider catalog={catalog} contaId={user?.id ?? null}>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <Header user={user ? { name: user.name, roles: user.roles } : null} />
      <main id="conteudo">{children}</main>
      <Footer rascunho={rascunho} />
      <CartDrawer />
      <Bento isLoggedIn={!!user} />
      <FotosQueFalham />
    </CartProvider>
  );
}
