'use client';

import { useState } from 'react';

export function RedesForm({ produtos }: { produtos: { id: string; name: string }[] }) {
  const [produto, setProduto] = useState(produtos[0]?.id ?? '');
  const [formato, setFormato] = useState<'9:16' | '4:5'>('9:16');
  return (
    <form className="panel" onSubmit={(e) => e.preventDefault()}>
      <div className="field">
        <label className="label" htmlFor="rede-produto">
          Produto
        </label>
        <select id="rede-produto" className="select" value={produto} onChange={(e) => setProduto(e.target.value)}>
          {produtos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label className="label" htmlFor="rede-formato">
          Formato
        </label>
        <select id="rede-formato" className="select" value={formato} onChange={(e) => setFormato(e.target.value as '9:16' | '4:5')}>
          <option value="9:16">Vertical 9:16</option>
          <option value="4:5">Feed 4:5</option>
        </select>
      </div>
      <p className="hint">A geração usa fotos de demonstração. O arquivo final aparece na fila quando o processamento termina.</p>
    </form>
  );
}
