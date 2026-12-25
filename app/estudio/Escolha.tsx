// Campo de escolha dos filtros do estúdio. A primeira opção, vazia, é sem filtro.
import { SelectField } from '@/components/store/Field';

export function Escolha({ nome, rotulo, todas, valor, opcoes }: { nome: string; rotulo: string; todas: string; valor: string; opcoes: Record<string, string> }) {
  return (
    <SelectField id={`filtro-${nome}`} name={nome} label={rotulo} defaultValue={valor}>
      <option value="">{todas}</option>
      {Object.entries(opcoes).map(([chave, texto]) => (
        <option key={chave} value={chave}>
          {texto}
        </option>
      ))}
    </SelectField>
  );
}
