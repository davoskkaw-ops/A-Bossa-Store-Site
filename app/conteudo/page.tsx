import { HeroEditor } from '@/components/admin/HeroEditor';
import { read } from '@/lib/data/repository';
import { posicaoFotoDe } from '@/lib/domain/framing';
import { FONT_NOTICE } from '@/lib/config/brand';

export const metadata = { title: 'Página inicial' };

export default async function ConteudoHome() {
  const dados = await read((s) => ({
    momentos: [...s.hero]
      .sort((a, b) => a.order - b.order)
      .map((h) => ({
        id: h.id,
        productId: h.productId,
        productName: s.products.find((p) => p.id === h.productId)?.name ?? 'Produto removido',
        alt: h.alt,
        publicado: h.published,
        titulo: h.title ?? '',
        subtitulo: h.subtitle ?? '',
        enquadramento: posicaoFotoDe(h.objectPosition),
      })),
    produtos: s.products.map((p) => ({ id: p.id, name: p.name, status: p.status })),
    draft: s.contentDraft ?? null,
  }));

  return (
    <>
      <h1 className="h1">Página inicial</h1>
      <p className="lead">Troque as quatro peças da abertura, a ordem e o enquadramento. A prévia abaixo aproxima computador e celular.</p>
      <p className="notice">
        {FONT_NOTICE.temporary} é substituição temporária de {FONT_NOTICE.requested}. {FONT_NOTICE.difference}
      </p>
      {dados.draft ? <p className="notice">Há um rascunho de {dados.draft.updatedBy}. A vitrine pública continua na versão publicada.</p> : null}
      <div style={{ display: 'grid', gap: 24, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <section className="panel" aria-labelledby="previa-desktop">
          <h2 id="previa-desktop" className="h3">
            Prévia desktop
          </h2>
          <iframe title="Prévia desktop da home" src="/" width="100%" height="420" style={{ border: '1px solid var(--linha)', background: 'var(--marfim)' }} />
        </section>
        <section className="panel" aria-labelledby="previa-celular">
          <h2 id="previa-celular" className="h3">
            Prévia celular
          </h2>
          <iframe title="Prévia celular da home" src="/" width="390" height="640" style={{ border: '1px solid var(--linha)', maxWidth: '100%', background: 'var(--marfim)' }} />
        </section>
      </div>
      <HeroEditor momentos={dados.momentos} produtos={dados.produtos} />
    </>
  );
}
