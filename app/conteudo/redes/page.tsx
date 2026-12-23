import { read } from '@/lib/data/repository';
import { RedesForm } from '@/components/conteudo/RedesForm';

export const metadata = { title: 'Redes sociais' };

export default async function RedesPage() {
  const produtos = await read((s) => s.products.filter((p) => p.status === 'publicado').map((p) => ({ id: p.id, name: p.name })));
  return (
    <>
      <h1 className="h1">Redes sociais</h1>
      <p>Peças 9:16 e 4:5 com a paleta e a tipografia da Bossa. Publicar nas redes exige aprovação e integração autorizada. Nada é publicado daqui.</p>
      <RedesForm produtos={produtos} />
      <div style={{ display: 'grid', gap: 24, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', marginTop: 24 }}>
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/media/demo/social-9x16.png" alt="Peça vertical 9:16 de demonstração" width={270} height={480} />
          <figcaption>Modelo 9:16</figcaption>
        </figure>
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/media/demo/social-4x5.png" alt="Peça de feed 4:5 de demonstração" width={270} height={338} />
          <figcaption>Modelo 4:5</figcaption>
        </figure>
      </div>
    </>
  );
}
