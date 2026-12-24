import Link from 'next/link';
import { CartProvider } from '@/components/cart/CartProvider';
import { HeaderSimples } from '@/components/site/HeaderSimples';
import { Bento } from '@/components/bento/Bento';
import { FotosQueFalham } from '@/components/ui/FotosQueFalham';
import { getSessionUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { toSnapshot } from '@/lib/domain/snapshot';
import styles from './foco.module.css';

// Casca das telas de foco: entrar, criar conta, recuperar acesso e checkout.
// Cabeçalho simplificado (só a assinatura; no checkout, "Voltar à sacola"), sem rodapé de loja.
// A sacola continua disponível (o checkout lê a mesma seleção) e o Bento mantém o acesso ao atendimento.
export default async function FocoLayout({ children }: { children: React.ReactNode }) {
  const [user, catalog] = await Promise.all([
    getSessionUser(),
    read((s) => s.products.filter((p) => p.status === 'publicado').map(toSnapshot)),
  ]);
  return (
    <CartProvider catalog={catalog} contaId={user?.id ?? null}>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <div className={styles.topo}>
        <HeaderSimples />
      </div>
      <main id="conteudo" className="foco-main">
        {children}
      </main>
      <footer className={`rodape-simples ${styles.legais}`}>
        <span>© 2026 Bossa</span>
        <Link href="/politicas/privacidade">Privacidade</Link>
        <Link href="/politicas/termos">Termos de uso</Link>
        <Link href="/ajuda">Ajuda</Link>
      </footer>
      <Bento isLoggedIn={!!user} />
      <FotosQueFalham />
    </CartProvider>
  );
}
