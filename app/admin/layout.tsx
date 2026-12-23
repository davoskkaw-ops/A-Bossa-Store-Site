import type { Metadata } from 'next';
import { requireRole } from '@/lib/auth/session';
import { AdminNav } from '@/components/admin/AdminNav';
import { BentoAdmin } from '@/components/bento/BentoAdmin';
import { ITENS_NAV } from '@/components/admin/nav';
import { papelLabel } from '@/components/admin/ui';
import styles from './admin.module.css';

// Painel interno: fora de buscadores, com barra lateral própria e sem vitrine, sacola ou conta de consumidor.
export const metadata: Metadata = {
  title: 'Painel de gestão',
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const usuario = await requireRole(['gestao', 'expedicao'], '/admin');
  const podeGestao = usuario.roles.includes('gestao');
  const itens = ITENS_NAV.filter((i) => podeGestao || !i.so_gestao).map(({ href, rotulo }) => ({ href, rotulo }));
  return (
    <div className={styles.shell}>
      <a href="#conteudo-admin" className="skip-link">Pular para o conteúdo</a>
      <header className={styles.top}>
        <div>
          <p className={styles.brand}>Bossa</p>
          <p className={styles.brandSub}>Admin da Loja</p>
        </div>
        <p className={styles.who}>
          {usuario.name} · Papel: {papelLabel(usuario.roles)}
        </p>
        <AdminNav itens={itens} />
      </header>
      <main id="conteudo-admin" className={styles.main} tabIndex={-1}>
        {children}
      </main>
      {podeGestao ? <BentoAdmin panel="loja" /> : null}
    </div>
  );
}
