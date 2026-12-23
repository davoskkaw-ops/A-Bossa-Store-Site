import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="section container" aria-labelledby="nao-encontrada">
      <p className="eyebrow">Erro 404</p>
      <h1 id="nao-encontrada" className="h1">
        Página não encontrada
      </h1>
      <p className="lead">O endereço pode ter mudado ou a peça não está mais disponível.</p>
      <nav aria-label="Links úteis">
        <ul className="chips" style={{ listStyle: 'none', padding: 0, margin: '24px 0 0' }}>
          <li>
            <Link href="/" className="chip">
              Início
            </Link>
          </li>
          <li>
            <Link href="/roupas" className="chip">
              Roupas
            </Link>
          </li>
          <li>
            <Link href="/mulheres" className="chip">
              Mulheres
            </Link>
          </li>
          <li>
            <Link href="/homens" className="chip">
              Homens
            </Link>
          </li>
          <li>
            <Link href="/complementos" className="chip">
              Complementos
            </Link>
          </li>
          <li>
            <Link href="/novidades" className="chip">
              Novidades
            </Link>
          </li>
          <li>
            <Link href="/busca" className="chip">
              Buscar
            </Link>
          </li>
          <li>
            <Link href="/ajuda" className="chip">
              Ajuda
            </Link>
          </li>
        </ul>
      </nav>
    </section>
  );
}
