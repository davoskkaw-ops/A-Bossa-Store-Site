'use client';

// Ordenação dentro do painel de filtros (celular). Escolher a ordem já vale: leva junto o que estava marcado no
// painel, fecha o painel e mostra a grade reordenada. Sem JavaScript, segue no envio do formulário.
import { useRouter } from 'next/navigation';
import type { ChangeEvent } from 'react';
import { SelectField } from './Field';
import { catalogHref, readCatalogQuery } from './catalog-params';
import { SORT_OPTIONS } from './labels';

export function OrdemNoPainel({ base, valor }: { base: string; valor: string }) {
  const router = useRouter();

  function ordenar(e: ChangeEvent<HTMLSelectElement>) {
    const formulario = e.currentTarget.form;
    if (!formulario) return;
    const dados = new FormData(formulario);
    const campos = Object.fromEntries(Array.from(new Set(dados.keys()), (nome) => [nome, dados.getAll(nome).map(String)]));
    const painel = formulario.closest('details');
    if (painel) {
      painel.open = false;
      painel.querySelector('summary')?.focus({ preventScroll: true });
    }
    router.push(catalogHref(base, readCatalogQuery(campos)), { scroll: false });
  }

  return (
    <SelectField id="ordem" name="ordem" label="Ordenar por" defaultValue={valor} onChange={ordenar}>
      {SORT_OPTIONS.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </SelectField>
  );
}
