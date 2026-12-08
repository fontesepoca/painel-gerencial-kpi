import { escalaLinear } from "@/lib/dashboardDre/escalas";
import { formatarCompacto, formatarMoeda } from "@/lib/dashboardDre/formatar";
import { geometriaDoEquilibrio } from "@/lib/dashboardDre/graficoDoEquilibrio";
import type { LadoDoEquilibrio } from "@/types/dashboard-dre";

const L = 640;
const A = 300;
const M = { e: 60, d: 16, c: 34, b: 52 };

const COR = {
  receita: "var(--primary)",
  custo: "var(--warning)",
  lucro: "var(--positive)",
  prejuizo: "var(--negative)",
};

/** Texto sobre as áreas: o contorno na cor do fundo o mantém legível nos dois temas. */
const HALO = { stroke: "var(--surface-1)", strokeWidth: 4, paintOrder: "stroke" as const };

/**
 * O ponto de equilíbrio desenhado (08/12/2026): a reta da receita, a do custo total, o
 * cruzamento e as faixas de prejuízo e lucro entre elas. O traço na receita do período mede
 * Lucro Bruto − Despesas Operacionais. A base aparece só como marcas no eixo, sem segundo par de retas.
 * SVG escrito à mão, como os outros gráficos do dashboard.
 */
export function GraficoDoEquilibrio({ atual, base }: { atual: LadoDoEquilibrio; base: LadoDoEquilibrio | null }) {
  const g = geometriaDoEquilibrio(atual, base);
  if (!g) {
    return (
      <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
        Sem receita líquida no período, não há reta de custo para desenhar.
      </p>
    );
  }

  const largura = L - M.e - M.d;
  const altura = A - M.c - M.b;
  const ex = escalaLinear(0, g.xMax, 1);
  const ey = escalaLinear(g.yMin, g.yMax, altura);
  const px = (v: number) => M.e + (v / g.xMax) * largura;
  const py = (v: number) => M.c + ey.para(v);
  const ponto = (x: number, y: number) => `${px(x)},${py(y)}`;
  const ancora = (x: number) => (px(x) > M.e + largura * 0.7 ? "end" : "start");
  const desvio = (x: number) => (ancora(x) === "end" ? -8 : 8);

  const pe = atual.pontoDeEquilibrio;
  const rl = atual.receitaLiquida;
  const resultado = g.resultadoNaReceita;
  const corDoResultado = resultado >= 0 ? COR.lucro : COR.prejuizo;
  const eixoY = A - M.b;

  const descricao =
    pe === null
      ? `A reta de custo fica sempre acima da receita: não há ponto de equilíbrio. Na receita do período, ${formatarMoeda(rl)}, a receita menos o custo total é ${formatarMoeda(resultado)}.`
      : `Receita e custo total se cruzam em ${formatarMoeda(pe)}. Na receita do período, ${formatarMoeda(rl)}, a receita menos o custo total é ${formatarMoeda(resultado)}.`;

  return (
    // Largura limitada: num modal largo o SVG escalava junto e as retas ocupavam a tela inteira.
    // O viewBox tem a largura máxima em px (40rem = 640), então o texto do SVG sai em 1:1.
    <figure className="mx-auto flex w-full max-w-[40rem] flex-col gap-2">
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={descricao} className="h-auto w-full">
        {/* grade */}
        {ey.marcas(4).map((m) => (
          <g key={`y${m}`}>
            <line x1={M.e} x2={L - M.d} y1={py(m)} y2={py(m)}
              stroke={m === 0 ? "var(--border-strong)" : "var(--border)"} />
            <text x={M.e - 6} y={py(m) + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">
              {formatarCompacto(m)}
            </text>
          </g>
        ))}
        {ex.marcas(4).map((m) => (
          <g key={`x${m}`}>
            <line x1={px(m)} x2={px(m)} y1={M.c} y2={eixoY} stroke="var(--border)" />
            <text x={px(m)} y={eixoY + 14} textAnchor="middle" fontSize="10" fill="var(--text-muted)">
              {formatarCompacto(m)}
            </text>
          </g>
        ))}
        <text x={M.e + largura / 2} y={A - 4} textAnchor="middle" fontSize="10" fill="var(--text-muted)">
          Receita líquida →
        </text>

        {/* faixas de prejuízo e lucro */}
        {g.trechos.map((t) => (
          <polygon
            key={t.de}
            points={[ponto(t.de, t.de), ponto(t.ate, t.ate), ponto(t.ate, g.custo(t.ate)), ponto(t.de, g.custo(t.de))].join(" ")}
            fill={t.tipo === "lucro" ? COR.lucro : COR.prejuizo}
            fillOpacity={0.22}
          />
        ))}

        {/* retas */}
        <line x1={px(0)} y1={py(0)} x2={px(g.xMax)} y2={py(g.xMax)} stroke={COR.receita} strokeWidth={2.5} />
        <line x1={px(0)} y1={py(g.custo(0))} x2={px(g.xMax)} y2={py(g.custo(g.xMax))} stroke={COR.custo} strokeWidth={2.5} />

        {/* o ponto de equilíbrio */}
        {pe !== null && pe <= g.xMax && (
          <g>
            <line x1={px(pe)} x2={px(pe)} y1={M.c - 4} y2={eixoY} stroke="var(--text-primary)"
              strokeDasharray="5 4" strokeWidth={1.25} />
            <circle cx={px(pe)} cy={py(pe)} r={4.5} fill="var(--surface-1)" stroke="var(--text-primary)" strokeWidth={2} />
            <text x={px(pe) + desvio(pe)} y={M.c - 18} textAnchor={ancora(pe)} fontSize="11" fontWeight={600}
              fill="var(--text-primary)">
              Ponto de equilíbrio
            </text>
            <text x={px(pe) + desvio(pe)} y={M.c - 4} textAnchor={ancora(pe)} fontSize="11"
              fill="var(--text-secondary)" style={{ fontFamily: "var(--font-data)" }}>
              {formatarMoeda(pe)}
            </text>
          </g>
        )}

        {/* a receita do período: a distância entre as retas é o Resultado Operacional */}
        <g>
          <line x1={px(rl)} x2={px(rl)} y1={py(rl)} y2={py(g.custo(rl))} stroke={corDoResultado} strokeWidth={3} />
          <circle cx={px(rl)} cy={py(rl)} r={3.5} fill={COR.receita} />
          <circle cx={px(rl)} cy={py(g.custo(rl))} r={3.5} fill={COR.custo} />
          <text x={px(rl) + desvio(rl)} y={(py(rl) + py(g.custo(rl))) / 2 - 3} textAnchor={ancora(rl)}
            fontSize="11" fontWeight={600} fill="var(--text-primary)" {...HALO}>
            Receita do período
          </text>
          <text x={px(rl) + desvio(rl)} y={(py(rl) + py(g.custo(rl))) / 2 + 12} textAnchor={ancora(rl)}
            fontSize="11" fill={corDoResultado} style={{ fontFamily: "var(--font-data)" }} {...HALO}>
            {resultado >= 0 ? "sobra" : "falta"} {formatarMoeda(Math.abs(resultado))}
          </text>
          <line x1={px(rl)} x2={px(rl)} y1={eixoY} y2={eixoY + 4} stroke="var(--text-primary)" strokeWidth={1.5} />
        </g>

        {/* a base, só como marcas no eixo */}
        {base && (
          <MarcasDaBase
            marcas={[
              { valor: base.receitaLiquida, rotulo: "receita base" },
              ...(base.pontoDeEquilibrio !== null ? [{ valor: base.pontoDeEquilibrio, rotulo: "PE base" }] : []),
            ].filter((m) => m.valor >= 0 && m.valor <= g.xMax)}
            px={px}
            y={eixoY + 22}
          />
        )}
      </svg>

      <figcaption className="flex flex-col gap-1.5">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
          <ItemDaLegenda cor={COR.receita} rotulo="Receita" tipo="linha" />
          <ItemDaLegenda cor={COR.custo} rotulo="Custo total (CMV + despesas)" tipo="linha" />
          <ItemDaLegenda cor={COR.prejuizo} rotulo="Prejuízo" tipo="area" />
          <ItemDaLegenda cor={COR.lucro} rotulo="Lucro" tipo="area" />
          {base && (
            <li className="flex items-center gap-1.5">
              <span aria-hidden className="text-[var(--text-muted)]">▲</span>
              Base, no eixo
            </li>
          )}
        </ul>
        {pe === null && (
          <p className="text-[length:var(--fs-apoio)] text-[var(--negative)]">
            As retas não se cruzam: a margem de contribuição não é positiva, e nenhuma receita cobre as
            despesas fixas.
          </p>
        )}
        <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          O gráfico supõe custo variável proporcional à receita e o mesmo mix de vendas em qualquer
          volume — a premissa do próprio ponto de equilíbrio.
        </p>
      </figcaption>
    </figure>
  );
}

function MarcasDaBase({
  marcas,
  px,
  y,
}: {
  marcas: { valor: number; rotulo: string }[];
  px: (v: number) => number;
  y: number;
}) {
  // Duas marcas a menos de 70 px uma da outra: a segunda rótulo vai para o outro lado.
  const ordenadas = [...marcas].sort((a, b) => a.valor - b.valor);
  return (
    <g>
      {ordenadas.map((m, i) => {
        const x = px(m.valor);
        const perto = i > 0 && x - px(ordenadas[i - 1]!.valor) < 70;
        const anchor = perto ? "start" : i === 0 && ordenadas.length > 1 && px(ordenadas[1]!.valor) - x < 70 ? "end" : "middle";
        return (
          <g key={m.rotulo}>
            <path d={`M${x},${y - 7} l4,7 h-8 z`} fill="var(--text-muted)">
              <title>{`${m.rotulo}: ${formatarMoeda(m.valor)}`}</title>
            </path>
            <text x={x + (anchor === "start" ? 6 : anchor === "end" ? -6 : 0)} y={y + 10} textAnchor={anchor}
              fontSize="10" fill="var(--text-muted)">
              {m.rotulo}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function ItemDaLegenda({ cor, rotulo, tipo }: { cor: string; rotulo: string; tipo: "linha" | "area" }) {
  return (
    <li className="flex items-center gap-1.5">
      <span
        aria-hidden
        className={tipo === "linha" ? "inline-block h-0.5 w-4" : "inline-block size-3 rounded-[2px] opacity-40"}
        style={{ background: cor }}
      />
      {rotulo}
    </li>
  );
}
