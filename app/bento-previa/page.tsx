import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Expressoes } from './Expressoes';
import s from './previa.module.css';

export const metadata: Metadata = {
  title: 'Prévia do Bento',
  robots: { index: false, follow: false },
};

// Prévia das cinco expressões do Bento (teste de aceite, guia página 21), na composição da referência.
// Só existe com BOSSA_PREVIEW=1; em produção responde 404.
export default function BentoPreviaPage() {
  if (process.env.BOSSA_PREVIEW !== '1') notFound();

  return (
    <main id="conteudo" className={s.pagina}>
      <h1 className={s.titulo}>Bento</h1>
      <Expressoes />
    </main>
  );
}
