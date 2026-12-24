// Enquanto as peças de Feminino carregam: o título fica no lugar e a grade dá lugar a um aviso em texto.
import { CatalogoCarregando } from '@/components/store/CatalogoEstados';

export default function FemininoCarregando() {
  return <CatalogoCarregando titulo="Feminino" />;
}
