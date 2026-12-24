// Gráfico de linha em SVG, no traço do guia, sem biblioteca. Os textos são HTML, para manterem o tamanho em qualquer tela.
// Traz também uma tabela para leitores de tela.
import type { PontoSerie } from '@/lib/services/admin-catalog';
import cls from './admin.module.css';
import { reais } from './format';

const semana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
const inteiro = new Intl.NumberFormat('pt-BR');

/** Escala com marcas redondas, em reais. Começa em zero, ou abaixo dele quando um dia teve mais devoluções que vendas. */
function marcas(minCents: number, maxCents: number): number[] {
  const max = Math.max(maxCents / 100, 100);
  const min = Math.min(minCents / 100, 0);
  const bruto = (max - min) / 6;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p >= bruto) ?? bruto;
  const primeira = Math.floor(min / passo);
  return Array.from({ length: Math.ceil(max / passo) - primeira + 1 }, (_, i) => Math.round((primeira + i) * passo));
}

export function SalesChart({ pontos, titulo, anterior }: { pontos: PontoSerie[]; titulo: string; anterior?: PontoSerie[] }) {
  const n = Math.max(1, pontos.length);
  const valores = [...pontos, ...(anterior ?? [])].map((p) => p.vendasCents);
  const eixo = marcas(Math.min(0, ...valores), Math.max(0, ...valores));
  const topo = eixo[eixo.length - 1] * 100;
  const piso = eixo[0] * 100;
  const x = (i: number) => ((i + 0.5) / n) * 100;
  const y = (cents: number) => ((cents - piso) / (topo - piso)) * 100;
  const linha = (serie: PontoSerie[]) => serie.map((p, i) => `${x(i).toFixed(2)},${(100 - y(p.vendasCents)).toFixed(2)}`).join(' ');
  const cada = n <= 7 ? 1 : Math.ceil(n / 5);
  const rotulo = (p: PontoSerie, i: number) =>
    i === n - 1 ? 'hoje' : n <= 7 ? semana.format(new Date(`${p.dia}T12:00:00Z`)).replace('.', '') : p.rotulo;
  return (
    <figure className={cls.grafico}>
      <div className={cls.graficoCorpo} role="img" aria-label={`${titulo}: ${pontos.map((p) => `${p.rotulo} ${reais(p.vendasCents)}`).join('; ')}`}>
        <div className={cls.eixoY}>
          <span>R$ {inteiro.format(eixo[eixo.length - 1])}</span>
          {eixo.map((v) => <i key={v} style={{ bottom: `${y(v * 100)}%` }}>{v < 0 ? '-' : ''}R$ {inteiro.format(Math.abs(v))}</i>)}
        </div>
        <div className={cls.area2}>
          {eixo.map((v) => <hr key={v} style={{ bottom: `${y(v * 100)}%` }} />)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {anterior ? <polyline points={linha(anterior)} data-serie="anterior" /> : null}
            <polyline points={linha(pontos)} />
          </svg>
          {pontos.map((p, i) => (
            <span key={p.dia} className={cls.coluna} data-fim={i >= n / 2} data-denso={n > 14} style={{ left: `${(i / n) * 100}%`, width: `${100 / n}%` }}>
              <b style={{ bottom: `${y(p.vendasCents)}%` }} />
              <em style={{ bottom: `${Math.min(y(p.vendasCents), 78)}%` }}>
                {p.rotulo}: {reais(p.vendasCents)}{anterior?.[i] ? ` (antes, ${reais(anterior[i].vendasCents)})` : ''}
              </em>
            </span>
          ))}
        </div>
        <div className={cls.eixoX}>
          {pontos.map((p, i) => ((n - 1 - i) % cada === 0 ? <span key={p.dia} style={{ left: `${x(i)}%` }}>{rotulo(p, i)}</span> : null))}
        </div>
      </div>
      {anterior ? <p className={cls.legenda} aria-hidden="true"><span>Últimos {n} dias</span><span>{n} dias anteriores</span></p> : null}
      <div className="sr-only">
        <table>
          <caption>{titulo}</caption>
          <thead>
            <tr><th scope="col">Dia</th><th scope="col">Pedidos</th><th scope="col">Vendas</th>{anterior ? <th scope="col">Vendas no período anterior</th> : null}</tr>
          </thead>
          <tbody>
            {pontos.map((p, i) => (
              <tr key={p.dia}>
                <td>{p.rotulo}</td>
                <td>{p.pedidos}</td>
                <td>{reais(p.vendasCents)}</td>
                {anterior ? <td>{reais(anterior[i]?.vendasCents ?? 0)}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
