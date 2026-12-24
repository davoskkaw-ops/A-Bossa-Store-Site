import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRole } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { pendenciasDosLinks } from '@/lib/domain/textos';
import { contagensParaResolver } from '@/lib/services/admin-catalog';
import { verbasAguardando } from '@/lib/services/campaigns';
import { alertasDeAcesso } from '@/lib/services/limite-de-acesso';
import { LINKS, publicado } from '@/lib/services/textos';
import { Assinatura } from '@/components/site/Wordmark';
import { SearchIcon } from '@/components/site/Icons';
import { AdminNav, MenuCelular } from '@/components/admin/AdminNav';
import { Perfil } from '@/components/admin/Perfil';
import { Icone } from '@/components/admin/icones';
import { ITENS_NAV } from '@/components/admin/nav';
import { papelLabel } from '@/components/admin/ui';
import cls from '@/components/admin/admin.module.css';
import styles from './admin.module.css';

// Painel interno: fora de buscadores, com barra lateral própria e sem vitrine, sacola ou conta de consumidor.
export const metadata: Metadata = {
  title: { default: 'Gestão da loja', template: '%s · Gestão Bossa' },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const usuario = await requireRole(['gestao', 'expedicao'], '/admin');
  const podeGestao = usuario.roles.includes('gestao');
  const itens = ITENS_NAV.filter((i) => podeGestao || !i.so_gestao).map(({ href, rotulo, icone }) => ({ href, rotulo, icone }));
  const titulo = podeGestao ? 'Gestão da loja' : 'Expedição da loja';
  const avisos = await read((s) => {
    const c = contagensParaResolver(s);
    if (!podeGestao) return c.paraEnviar;
    const links = pendenciasDosLinks(publicado(s, LINKS));
    return c.conciliacao + c.contestacoes + c.mensagensSemResposta + verbasAguardando(s) + s.audit.filter((a) => a.area === 'integracoes').length
      + links.semEndereco.length + (links.meiosSemConferencia ? 1 : 0) + alertasDeAcesso(s, new Date()).length;
  });
  const marca = (
    <div className={styles.marca}>
      <Assinatura className={styles.marcaNome} />
      <span className={styles.marcaAno}>EST. 2026</span>
    </div>
  );
  return (
    <div className={styles.shell}>
      <a href="#conteudo-admin" className="skip-link">Pular para o conteúdo</a>
      <aside className={styles.lateral}>
        <div>
          {marca}
          <AdminNav itens={itens} titulo={titulo} />
        </div>
      </aside>
      <div className={styles.trabalho}>
        <header className={styles.topo}>
          <MenuCelular itens={itens} titulo={titulo} marca={marca} className={styles.topoMenu} />
          <Link href={podeGestao ? '/admin' : '/admin/pedidos'} className={styles.topoMarca} aria-label="Bossa, início do painel"><Assinatura /></Link>
          <form action={podeGestao ? '/admin/busca' : '/admin/pedidos'} role="search" className={styles.busca} aria-label="Buscar no painel">
            <SearchIcon />
            <input
              type="search"
              name="q"
              maxLength={80}
              aria-label={podeGestao ? 'Buscar pedidos, produtos ou clientes' : 'Buscar pedidos'}
              placeholder={podeGestao ? 'Buscar pedidos, produtos ou clientes' : 'Buscar pedidos'}
            />
          </form>
          <div className={styles.topoAcoes}>
            <Link
              href={podeGestao ? '/admin/avisos' : '/admin/expedicao'}
              className={cls.sino}
              aria-label={podeGestao ? `Avisos: ${avisos}` : `Pedidos para enviar: ${avisos}`}
            >
              <Icone nome="sino" />
              {avisos > 0 ? <span className={cls.sinoNumero} aria-hidden="true">{avisos > 99 ? '99+' : avisos}</span> : null}
            </Link>
            <Perfil nome={usuario.name} papel={papelLabel(usuario.roles)} />
          </div>
        </header>
        <main id="conteudo-admin" className={styles.main} tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
