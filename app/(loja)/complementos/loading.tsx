// Enquanto as peças de Complementos carregam: o título fica no lugar e a grade dá lugar a um aviso em texto.
import { CatalogoCarregando } from '@/components/store/CatalogoEstados';

export default function ComplementosCarregando() {
  return <CatalogoCarregando titulo="Complementos" />;
}
