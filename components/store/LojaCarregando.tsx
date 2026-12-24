// Estado de carregamento da vitrine (diferente de "sem resultados" e de falha de rede). Cada seção da loja tem o seu
// loading.tsx: um único na raiz da loja também cobriria a página inicial, que precisa chegar pronta no HTML.
export function LojaCarregando() {
  return (
    <div className="loja-espera" role="status" aria-live="polite" aria-busy="true">
      <span className="loja-espera__linha" aria-hidden="true" />
      <p>Carregando…</p>
    </div>
  );
}
