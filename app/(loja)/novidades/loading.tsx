// Enquanto as peças de Novidades carregam: o título fica no lugar e a grade dá lugar a um aviso em texto.
import { CatalogoCarregando } from '@/components/store/CatalogoEstados';

export default function NovidadesCarregando() {
  return <CatalogoCarregando titulo="Novidades" />;
}
