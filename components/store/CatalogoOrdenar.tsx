'use client';

// Ordenação na linha do título do catálogo (telas a partir de 700 px). Trocar a opção já reordena a grade,
// mantendo os filtros, o foco no campo e a posição na página. Sem JavaScript continua sendo um formulário GET.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from './catalogo.module.css';

export interface CatalogoOrdenarProps {
  /** Endereço do catálogo (ex.: "/feminino"). */
  action: string;
  /** Filtros ativos, repetidos como campos ocultos para o envio sem JavaScript. */
  ocultos: [string, string][];
  valor: string;
  opcoes: { id: string; label: string; href: string }[];
}

export function CatalogoOrdenar({ action, ocultos, valor, opcoes }: CatalogoOrdenarProps) {
  const router = useRouter();
  const [atual, setAtual] = useState(valor);

  // A ordem também muda por outros caminhos (voltar do navegador, painel de filtros): o campo acompanha.
  useEffect(() => {
    setAtual(valor);
  }, [valor]);

  return (
    <form method="get" action={action} className={styles.ordenar}>
      {ocultos.map(([nome, v]) => (
        <input key={`${nome}:${v}`} type="hidden" name={nome} value={v} />
      ))}
      <label htmlFor="ordem-rapida" className={styles.ordenarRotulo}>
        Ordenar por
      </label>
      <span className={styles.ordenarCampo}>
        <select
          id="ordem-rapida"
          name="ordem"
          value={atual}
          className={styles.ordenarSelect}
          onChange={(e) => {
            const escolhida = e.currentTarget.value;
            setAtual(escolhida);
            const destino = opcoes.find((o) => o.id === escolhida);
            if (destino) router.push(destino.href, { scroll: false });
          }}
        >
          {opcoes.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 9l7 7 7-7" />
        </svg>
      </span>
      <noscript>
        <button type="submit" className="btn btn--small">
          Ordenar
        </button>
      </noscript>
    </form>
  );
}
