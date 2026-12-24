import Link from 'next/link';
import { connection } from 'next/server';
import { Footer } from '@/components/site/Footer';
import { BagIcon, MenuIcon, SearchIcon, UserIcon } from '@/components/site/Icons';
import { Assinatura } from '@/components/site/Wordmark';
import { NaoEncontrada } from '@/components/store/NaoEncontrada';
import { FotosQueFalham } from '@/components/ui/FotosQueFalham';

export const metadata = { title: 'Página não encontrada' };

// Endereço que não existe em lugar nenhum: fica fora da casca da loja. O cabeçalho tem a mesma aparência, mas só com
// links (o menu abre na página inicial; busca, conta e sacola têm página própria). Não usa a casca completa porque o Next envia este arquivo junto de
// todas as páginas, e ela levaria a sessão e o catálogo em dobro.
export default async function NotFound() {
  // O rodapé muda quando a gestão publica links: a página não pode ficar com o da montagem do site.
  await connection();
  return (
    <>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <header className="site-header">
        <div className="site-header__inner">
          <div className="site-header__left">
            <Link href="/#menu" className="icon-btn" aria-label="Abrir menu">
              <MenuIcon />
            </Link>
            <Link href="/busca" className="icon-btn" aria-label="Buscar">
              <SearchIcon />
            </Link>
          </div>
          <Link href="/" className="site-brand" aria-label="Bossa, página inicial">
            <Assinatura className="site-brand__name" />
            <span className="site-brand__est" aria-hidden="true">
              EST. 2026
            </span>
          </Link>
          <div className="site-header__right">
            <Link href="/conta" className="icon-btn" aria-label="Minha conta">
              <UserIcon />
            </Link>
            <Link href="/sacola" className="icon-btn" aria-label="Sacola">
              <BagIcon />
            </Link>
          </div>
        </div>
      </header>
      <main id="conteudo">
        <NaoEncontrada />
      </main>
      <Footer />
      <FotosQueFalham />
    </>
  );
}
