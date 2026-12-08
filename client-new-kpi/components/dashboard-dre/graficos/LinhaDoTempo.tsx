import { escalaLinear } from "@/lib/dashboardDre/escalas";
import { formatarCompacto } from "@/lib/dashboardDre/formatar";

export interface SerieDeLinha {
  nome: string;
  /** Token de cor do tema, ex.: `var(--primary)`. Nunca um hex solto: o gráfico vive nos dois temas. */
  cor: string;
  valores: (number | null)[];
}

const L = 640;
const A = 220;
const M = { e: 56, d: 12, c: 12, b: 28 };

/**
 * Linhas ao longo dos meses, em SVG puro. `role="img"` com título; valor nulo interrompe a
 * linha — não vira zero.
 */
export function LinhaDoTempo({
  rotulos,
  series,
  formato = formatarCompacto,
  titulo,
}: {
  rotulos: string[];
  series: SerieDeLinha[];
  formato?: (v: number) => string;
  titulo: string;
}) {
  const todos = series.flatMap((s) => s.valores).filter((v): v is number => v !== null);
  if (rotulos.length === 0 || todos.length === 0) {
    return <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">Sem dados no período.</p>;
  }

  const y = escalaLinear(Math.min(...todos), Math.max(...todos), A - M.c - M.b);
  const largura = L - M.e - M.d;
  const x = (i: number) => M.e + (rotulos.length === 1 ? largura / 2 : (i / (rotulos.length - 1)) * largura);
  const py = (v: number) => M.c + y.para(v);

  return (
    <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={titulo} className="h-auto w-full">
      {y.marcas(4).map((m) => (
        <g key={m}>
          <line x1={M.e} x2={L - M.d} y1={py(m)} y2={py(m)}
            stroke={m === 0 ? "var(--border-strong)" : "var(--border)"} />
          <text x={M.e - 6} y={py(m) + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">
            {formato(m)}
          </text>
        </g>
      ))}

      {rotulos.map((r, i) => (
        <text key={r + i} x={x(i)} y={A - 8} textAnchor="middle" fontSize="10" fill="var(--text-muted)">{r}</text>
      ))}

      {series.map((s) => {
        let d = "";
        let aberto = false;
        s.valores.forEach((v, i) => {
          if (v === null) {
            aberto = false;
            return;
          }
          d += `${aberto ? "L" : "M"}${x(i)},${py(v)} `;
          aberto = true;
        });
        return (
          <g key={s.nome}>
            <path d={d} fill="none" stroke={s.cor} strokeWidth={2} strokeLinejoin="round" />
            {s.valores.map((v, i) =>
              v === null ? null : (
                <circle key={i} cx={x(i)} cy={py(v)} r={3} fill={s.cor}>
                  <title>{`${s.nome} · ${rotulos[i]}: ${formato(v)}`}</title>
                </circle>
              ),
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function LegendaDasSeries({ series }: { series: Pick<SerieDeLinha, "nome" | "cor">[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
      {series.map((s) => (
        <li key={s.nome} className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-0.5 w-4" style={{ background: s.cor }} />
          {s.nome}
        </li>
      ))}
    </ul>
  );
}
