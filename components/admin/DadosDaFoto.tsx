// Medida e autorização de uma foto da peça. O estúdio lê os dois: avisa sobre foto pequena e sobre foto sem autorização.
import { MIN_LADO_FOTO_PX } from '@/lib/domain/content';
import { Marcar } from './campos';

export function DadosDaFoto({ id, foto, onAutorizar }: {
  id: string;
  foto: { width?: number; height?: number; autorizada?: boolean };
  onAutorizar: (autorizada: boolean) => void;
}) {
  const { width, height } = foto;
  const pequena = !!width && !!height && Math.min(width, height) < MIN_LADO_FOTO_PX;
  return (
    <>
      <Marcar id={`${id}-autorizada`} checked={!!foto.autorizada} aria-describedby={`${id}-dica`} onChange={(e) => onAutorizar(e.target.checked)}>Uso autorizado em conteúdo</Marcar>
      <p id={`${id}-dica`} className="hint" style={{ margin: '0 0 12px' }}>
        Marque quando a loja tem o direito de usar esta foto em publicações e anúncios.
        {width && height ? ` Medida: ${width} x ${height} pixels.` : ''}
        {pequena ? ` Para publicações, prefira uma foto com pelo menos ${MIN_LADO_FOTO_PX} pixels no lado menor.` : ''}
      </p>
    </>
  );
}
