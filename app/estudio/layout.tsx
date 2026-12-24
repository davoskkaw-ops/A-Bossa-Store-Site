import type { Metadata } from 'next';
import Link from 'next/link';
import { logoutAction } from '@/app/actions/auth';
import { Icone } from '@/components/studio/Icones';
import { MenuDaPessoa, StudioNav } from '@/components/studio/StudioNav';
import { requireRole } from '@/lib/auth/session';
import { studioOverview } from '@/lib/services/content';
import styles from './estudio.module.css';

export const metadata: Metadata = {
  title: 'Estúdio de conteúdo',
  robots: { index: false, follow: false },
};

// Estúdio de conteúdo (ADMIN 02). Só papel "estudio". Não usa a casca da vitrine e não lê pedidos nem expedição.
export default async function EstudioLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['estudio'], '/estudio');
  const { prontosParaRevisao, rejeitadas, falhas } = await studioOverview();
  const avisos = prontosParaRevisao + rejeitadas + falhas;
  return (
    <div className={styles.casca}>
      <a href="#estudio-conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <StudioNav />
      <div className={styles.conta}>
        <Link
          href="/estudio/aprovacoes"
          className={styles.sino}
          aria-label={avisos === 0 ? 'Aprovações, nada esperando' : `Aprovações, ${avisos} ${avisos === 1 ? 'peça espera' : 'peças esperam'} por você`}
        >
          <Icone nome="sino" />
          {avisos > 0 && <span aria-hidden="true">{avisos}</span>}
        </Link>
        <MenuDaPessoa nome={user.name}>
          {user.roles.includes('gestao') && <Link href="/admin">Painel de gestão</Link>}
          <Link href="/">Ver a loja</Link>
          <form action={logoutAction}>
            <button type="submit">Sair</button>
          </form>
        </MenuDaPessoa>
      </div>
      <main id="estudio-conteudo" className={styles.conteudo} tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
