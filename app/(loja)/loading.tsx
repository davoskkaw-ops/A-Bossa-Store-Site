// Estado de carregamento da vitrine (diferente de "sem resultados" e de falha de rede).
export default function LojaLoading() {
  return (
    <section className="section container" role="status" aria-live="polite" aria-busy="true">
      <p className="muted">Carregando…</p>
    </section>
  );
}
