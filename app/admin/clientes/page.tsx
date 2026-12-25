import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { listarClientes } from '@/components/admin/clientes';
import { TabelaClientes } from '@/components/admin/TabelaClientes';
import { PageHead, Paginacao, Vazio } from '@/components/admin/ui';
import { TextField } from '@/components/store/Field';
import { read } from '@/lib/data/repository';
import { naPagina, textoDoFiltro, type Parametro } from '@/lib/domain/listas';
import { paginar } from '@/lib/domain/paginacao';
import styles from '../admin.module.css';

export const metadata = { title: 'Clientes' };
const POR_PAGINA = 25;

export default async function Clientes({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await exigirGestao();
  const sp = await searchParams;
  const q = textoDoFiltro(sp.q);
  const lista = paginar(await read((s) => listarClientes(s, q)), Number(sp.pagina), POR_PAGINA);
  return (
    <>
      <PageHead titulo="Clientes" />
      <form method="get" role="search" className={styles.toolbar} aria-label="Filtrar clientes">
        <TextField key={q} id="q" name="q" type="search" label="Nome ou e-mail" defaultValue={q} />
        <button type="submit" className="btn">Filtrar</button>
      </form>
      <p className={styles.contagem} aria-live="polite">{lista.total} {lista.total === 1 ? 'cliente' : 'clientes'}</p>
      {lista.total > 0 ? (
        <TabelaClientes clientes={lista.itens} escolhas={{ q, pagina: naPagina(lista) }} />
      ) : q ? (
        <Vazio>Nenhum cliente encontrado. <Link href="/admin/clientes">Limpar busca</Link></Vazio>
      ) : (
        <Vazio>Nenhum cliente ainda. Quem criar uma conta ou comprar na loja aparece aqui.</Vazio>
      )}
      <Paginacao base="/admin/clientes" pagina={lista.pagina} paginas={lista.paginas} query={{ ...(q ? { q } : {}) }} />
    </>
  );
}
