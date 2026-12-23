import Link from 'next/link';
import { read } from '@/lib/data/repository';

export const metadata = { title: 'Looks' };

export default async function LooksConteudo() {
  const looks = await read((s) => s.looks.map((l) => ({ id: l.id, title: l.title, n: l.hotspots.length, published: l.published })));
  return (
    <>
      <h1 className="h1">Looks</h1>
      <p>As coordenadas são proporcionais à imagem. O celular pode ter posição própria.</p>
      <ul>
        {looks.map((l) => (
          <li key={l.id}>
            <Link href={`/conteudo/looks/${l.id}`}>{l.title}</Link> · {l.n} pontos · {l.published ? 'publicado' : 'rascunho'}
          </li>
        ))}
      </ul>
    </>
  );
}
