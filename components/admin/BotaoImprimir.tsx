'use client';

export function BotaoImprimir() {
  return <button type="button" className="btn btn--primary" onClick={() => window.print()}>Imprimir</button>;
}
