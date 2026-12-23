'use client';

import Link from 'next/link';

// Falha de carregamento ou de rede na vitrine. Não mostra detalhes técnicos ao cliente.
export default function LojaError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="section container" role="alert" aria-labelledby="erro-titulo">
      <p className="eyebrow">Algo não carregou</p>
      <h1 id="erro-titulo" className="h1">
        Não foi possível carregar esta página
      </h1>
      <p className="lead">Verifique sua conexão e tente de novo. Sua sacola continua salva neste aparelho.</p>
      <div className="row" style={{ marginTop: 24 }}>
        <button type="button" className="btn btn--primary" onClick={() => reset()}>
          Tentar de novo
        </button>
        <Link href="/" className="btn btn--ghost">
          Ir para o início
        </Link>
      </div>
    </section>
  );
}
