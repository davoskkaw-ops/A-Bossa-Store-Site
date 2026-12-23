import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BentoMascot } from '@/components/bento/BentoMascot';
import { BENTO_EXPRESSIONS, BENTO_EXPRESSION_LABEL } from '@/lib/domain/bento';

export const metadata: Metadata = {
  title: 'Prévia do Bento',
  robots: { index: false, follow: false },
};

// Prévia das cinco expressões do Bento (teste de aceite, guia página 21).
// Só existe com BOSSA_PREVIEW=1; em produção responde 404.
export default function BentoPreviaPage() {
  if (process.env.BOSSA_PREVIEW !== '1') notFound();

  return (
    <main id="conteudo" style={{ padding: '32px 5%', maxWidth: 1100, margin: '0 auto' }}>
      <header>
        <h1 style={{ fontFamily: 'var(--serif)', fontWeight: 400, color: 'var(--cafe)' }}>Bento: cinco expressões</h1>
        <p className="lead">
          Cada estado em prévia. Com redução de movimento, a expressão final fica parada. Irritado existe só para a prévia e nunca aparece
          para o cliente.
        </p>
      </header>
      <ul style={{ display: 'grid', gap: 24, gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', listStyle: 'none', padding: 0, marginTop: 24 }}>
        {BENTO_EXPRESSIONS.map((expressao) => (
          <li key={expressao} style={{ display: 'grid', justifyItems: 'center', gap: 12 }}>
            <div style={{ width: 120, height: 120 }}>
              <BentoMascot expression={expressao} />
            </div>
            <p style={{ margin: 0, fontFamily: 'var(--sans)' }}>
              {BENTO_EXPRESSION_LABEL[expressao]}
              {expressao === 'irritado' ? ' (só na prévia)' : ''}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
