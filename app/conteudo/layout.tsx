import { logoutAction } from '@/app/actions/auth';
import { BentoAdmin } from '@/components/bento/BentoAdmin';
import { ConteudoNav } from '@/components/conteudo/ConteudoNav';
import { requireRole } from '@/lib/auth/session';
import { FONT_NOTICE } from '@/lib/config/brand';

export const metadata = { title: 'Admin de Conteúdo', robots: { index: false, follow: false } };

export default async function ConteudoLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['estudio', 'gestao'], '/conteudo');
  return (
    <div className="container" style={{ paddingBlock: 24 }}>
      <a href="#conteudo-admin" className="skip-link">
        Pular para o conteúdo
      </a>
      <header style={{ display: 'grid', gap: 12, marginBottom: 24 }}>
        <p className="eyebrow">Admin de Conteúdo</p>
        <p>
          Sessão: {user.name}. Fonte temporária: {FONT_NOTICE.temporary} no lugar de {FONT_NOTICE.requested} comercial.{' '}
          {FONT_NOTICE.difference}
        </p>
        <ConteudoNav />
        <form action={logoutAction}>
          <button type="submit" className="btn btn--ghost">
            Sair
          </button>
        </form>
      </header>
      <main id="conteudo-admin">{children}</main>
      <BentoAdmin panel="conteudo" />
    </div>
  );
}
