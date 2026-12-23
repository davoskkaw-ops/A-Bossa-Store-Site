import { DEMO_MEDIA_NOTICE } from '@/lib/config/media';
import { read } from '@/lib/data/repository';

export const metadata = { title: 'Biblioteca' };

export default async function BibliotecaConteudo() {
  const rows = await read((s) =>
    s.products.flatMap((p) =>
      p.images.map((img) => ({
        id: img.id,
        produto: p.name,
        src: img.src ?? '',
        alt: img.alt,
        placeholder: img.placeholder,
        autorizada: !!img.autorizada,
        usedIn: [
          s.hero.some((h) => h.productId === p.id) ? 'abertura' : null,
          s.looks.some((l) => l.hotspots.some((h) => h.productId === p.id)) ? 'look' : null,
        ].filter(Boolean),
      })),
    ),
  );

  return (
    <>
      <h1 className="h1">Biblioteca</h1>
      <p className="notice">{DEMO_MEDIA_NOTICE}</p>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Arquivo</th>
              <th>Produto</th>
              <th>Texto alternativo</th>
              <th>Uso</th>
              <th>Alerta</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.src || 'ausente'}</td>
                <td>{r.produto}</td>
                <td>{r.alt || 'sem descrição'}</td>
                <td>{r.usedIn.join(', ') || '—'}</td>
                <td>
                  {!r.src ? 'Arquivo ausente. ' : ''}
                  {r.placeholder ? 'Recorte de demonstração. ' : ''}
                  {!r.autorizada ? 'Autorização de uso pendente. ' : ''}
                  {!r.alt ? 'Sem texto alternativo.' : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
