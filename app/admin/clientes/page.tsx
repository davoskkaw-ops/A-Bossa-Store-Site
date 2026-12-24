import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { listarClientes } from '@/components/admin/clientes';
import { TabelaClientes } from '@/components/admin/TabelaClientes';
import { PageHead, Paginacao, Vazio } from '@/components/admin/ui';
import { TextField } from '@/components/store/Field';
import { read } from '@/lib/data/repository';
import styles from '../admin.module.css';

export const metadata = { title: 'Clientes' };
const POR_PAGINA = 25;

export default async function Clientes({ searchParams }: { searchParams: Promise<{ q?: string; pagina?: string }> }) {
  await exigirGestao();
  const sp = await searchParams;
  const q = String(sp.q ?? '').slice(0, 80);
  const todos = await read((s) => listarClientes(s, q));
  const paginas = Math.max(1, Math.ceil(todos.length / POR_PAGINA));
  const pagina = Math.min(paginas, Math.max(1, Math.floor(Number(sp.pagina)) || 1));
  return (
    <>
      <PageHead titulo="Clientes" />
      <form method="get" role="search" className={styles.toolbar} aria-label="Filtrar clientes">
        <TextField id="q" name="q" type="search" label="Nome ou e-mail" defaultValue={q} />
        <button type="submit" className="btn">Filtrar</button>
      </form>
      <p className={styles.contagem} aria-live="polite">{todos.length} {todos.length === 1 ? 'cliente' : 'clientes'}</p>
      {todos.length === 0
        ? <Vazio>Nenhum cliente encontrado. <Link href="/admin/clientes">Limpar busca</Link></Vazio>
        : <TabelaClientes clientes={todos.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)} />}
      <Paginacao base="/admin/clientes" pagina={pagina} paginas={paginas} query={{ q }} />
    </>
  );
}
