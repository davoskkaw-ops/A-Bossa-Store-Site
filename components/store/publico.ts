// Rótulos do filtro de público (apresentação). A regra de quem entra em cada público fica em lib/domain/catalog.ts.
import type { Publico } from '@/lib/domain/catalog';

export const PUBLICO_LABEL: Record<Publico, string> = {
  feminino: 'Feminino',
  masculino: 'Masculino',
  unissex: 'Unissex',
};
