// Gráfico simples em SVG, sem biblioteca. Traz também uma tabela oculta para leitores de tela.
import styles from '@/app/admin/admin.module.css';
import type { PontoSerie } from '@/lib/services/admin-catalog';
import { reais } from './format';

export function SalesChart({ pontos, titulo }: { pontos: PontoSerie[]; titulo: string }) {
  const largura = 640;
  const altura = 240;
  const base = 200;
  const topo = 20;
  const max = Math.max(1, ...pontos.map((p) => p.vendasCents));
  const n = Math.max(1, pontos.length);
  const passo = (largura - 40) / n;
  const barra = Math.max(6, Math.min(56, passo * 0.6));
  const cada = Math.max(1, Math.ceil(n / 14));
  return (
    <figure className="panel" style={{ margin: 0 }}>
      <figcaption style={{ marginBottom: 8 }}>
        <strong>{titulo}</strong>
        <span className="muted" style={{ display: 'block', fontSize: 13 }}>Pedidos com pagamento aprovado, pela data de criação.</span>
      </figcaption>
      <svg viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label={`${titulo}: ${pontos.map((p) => `${p.rotulo} ${reais(p.vendasCents)}`).join('; ')}`} className={styles.chart}>
        <line x1="20" x2={largura - 20} y1={base} y2={base} stroke="#564036" strokeOpacity="0.35" />
        {pontos.map((p, i) => {
          const h = Math.round(((base - topo) * p.vendasCents) / max);
          const x = 20 + i * passo + (passo - barra) / 2;
          return (
            <g key={p.dia}>
              <rect x={x} y={base - h} width={barra} height={Math.max(h, 1)} fill={p.vendasCents > 0 ? '#564036' : '#EFE7D9'} stroke="#564036" strokeOpacity="0.25" />
              {i % cada === 0 ? <text x={x + barra / 2} y={base + 18} textAnchor="middle">{p.rotulo}</text> : null}
              {n <= 10 && p.vendasCents > 0 ? <text x={x + barra / 2} y={base - h - 6} textAnchor="middle">{reais(p.vendasCents)}</text> : null}
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{titulo}</caption>
        <thead>
          <tr><th scope="col">Dia</th><th scope="col">Pedidos</th><th scope="col">Vendas</th></tr>
        </thead>
        <tbody>
          {pontos.map((p) => (
            <tr key={p.dia}><td>{p.rotulo}</td><td>{p.pedidos}</td><td>{reais(p.vendasCents)}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
