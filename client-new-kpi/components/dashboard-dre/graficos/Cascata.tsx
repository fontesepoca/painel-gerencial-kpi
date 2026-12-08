import { escalaLinear } from "@/lib/dashboardDre/escalas";
import { formatarCompacto } from "@/lib/dashboardDre/formatar";

export interface BarraDaCascata {
  rotulo: string;
  delta: number;
  chave?: string | null;
}

const L = 720;
const A = 280;
const M = { e: 56, d: 12, c: 16, b: 76 };

type Passo = {
  rotulo: string;
  de: number;
  ate: number;
  tipo: "total" | "sobe" | "cai";
  chave?: string | null;
};

/**
 * A ponte: a barra de partida (valor base), uma barra flutuante por variação e a de chegada (valor
 * atual). Verde sobe, vermelho cai — o sentido é o do VALOR (lucro), não o da conta: uma despesa
 * que encolheu aumenta o lucro e aparece verde. O clique numa barra devolve a chave dela.
 */
export function Cascata({
  rotuloBase,
  valorBase,
  rotuloAtual,
  valorAtual,
  barras,
  aoClicar,
  selecionada,
}: {
  rotuloBase: string;
  valorBase: number;
  rotuloAtual: string;
  valorAtual: number;
  barras: BarraDaCascata[];
  aoClicar?: (chave: string) => void;
  selecionada?: string | null;
}) {
  const passos: Passo[] = [{ rotulo: rotuloBase, de: 0, ate: valorBase, tipo: "total" }];
  let acumulado = valorBase;
  for (const b of barras) {
    passos.push({
      rotulo: b.rotulo,
      de: acumulado,
      ate: acumulado + b.delta,
      tipo: b.delta >= 0 ? "sobe" : "cai",
      chave: b.chave,
    });
    acumulado += b.delta;
  }
  passos.push({ rotulo: rotuloAtual, de: 0, ate: valorAtual, tipo: "total" });

  const todos = passos.flatMap((p) => [p.de, p.ate]);
  const y = escalaLinear(Math.min(...todos), Math.max(...todos), A - M.c - M.b);
  const passo = (L - M.e - M.d) / passos.length;
  const largura = Math.max(8, passo * 0.62);
  const py = (v: number) => M.c + y.para(v);

  return (
    <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Ponte de variação" className="h-auto w-full">
      {y.marcas(4).map((m) => (
        <g key={m}>
          <line x1={M.e} x2={L - M.d} y1={py(m)} y2={py(m)}
            stroke={m === 0 ? "var(--border-strong)" : "var(--border)"} />
          <text x={M.e - 6} y={py(m) + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">
            {formatarCompacto(m)}
          </text>
        </g>
      ))}

      {passos.map((p, i) => {
        const x = M.e + i * passo + (passo - largura) / 2;
        const topo = Math.min(py(p.de), py(p.ate));
        const altura = Math.max(1, Math.abs(py(p.de) - py(p.ate)));
        const cor =
          p.tipo === "total" ? "var(--primary)" : p.tipo === "sobe" ? "var(--positive)" : "var(--negative)";
        const chave = p.chave;
        const clicavel = chave && aoClicar ? () => aoClicar(chave) : undefined;
        const valor = p.tipo === "total" ? p.ate : p.ate - p.de;

        return (
          <g
            key={i}
            onClick={clicavel}
            style={clicavel ? { cursor: "pointer" } : undefined}
            opacity={selecionada && chave && selecionada !== chave ? 0.45 : 1}
          >
            <rect x={x} y={topo} width={largura} height={altura} rx={2} fill={cor}>
              <title>{`${p.rotulo}: ${formatarCompacto(valor)}`}</title>
            </rect>
            <text x={x + largura / 2} y={topo - 4} textAnchor="middle" fontSize="10" fill="var(--text-secondary)">
              {formatarCompacto(valor)}
            </text>
            <text
              transform={`translate(${x + largura / 2} ${A - M.b + 10}) rotate(35)`}
              fontSize="10"
              fill="var(--text-muted)"
            >
              {p.rotulo.length > 18 ? `${p.rotulo.slice(0, 17)}…` : p.rotulo}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
