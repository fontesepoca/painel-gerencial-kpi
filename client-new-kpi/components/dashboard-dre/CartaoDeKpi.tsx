import { corDoSentido, sentido } from "@/lib/dashboardDre/sentido";
import { formatarCompacto, formatarMoeda, formatarPercentual, formatarVariacao } from "@/lib/dashboardDre/formatar";
import type { Kpi, Variacao } from "@/types/dashboard-dre";

/** O que a "margem" de cada cartão quer dizer. */
function rotuloDaMargem(codigo: string): string {
  if (codigo === "despesas-operacionais") return "% da receita líquida";
  if (codigo === "ponto-de-equilibrio") return "Margem de segurança";
  return "Margem";
}

/**
 * Um cartão: o valor grande, a margem e a seta contra a base escolhida na barra. A cor segue o
 * SENTIDO (receita subir é bom; despesa subir é ruim), e a seta é texto (▲ ▼), então a informação
 * não depende só da cor. Cartão sem número (`pendente`) mostra a `nota` da API — por que não há.
 * `acao` é um botão compacto no canto superior direito (o "Ver contas" do Ponto de Equilíbrio).
 */
export function CartaoDeKpi({ kpi, acao }: { kpi: Kpi; acao?: React.ReactNode }) {
  return (
    <article className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4 shadow-[var(--shadow-card)]">
      {/* A ação divide a linha do rótulo: no pé, ela somava uma linha e o cartão ficava mais
          alto que os vizinhos. A altura do botão cabe na do rótulo (`-my`). */}
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
          {kpi.rotulo}
        </h3>
        {acao && <div className="-my-1.5 shrink-0">{acao}</div>}
      </div>

      {kpi.pendente ? (
        <p className="text-[length:var(--fs-base)] text-[var(--text-muted)]">
          {kpi.nota ?? "Não calculado nesta apuração."}
        </p>
      ) : (
        <>
          <p
            className="font-[family-name:var(--font-data)] text-2xl font-semibold text-[var(--text-primary)]"
            title={kpi.valor === null ? undefined : formatarMoeda(kpi.valor)}
          >
            {kpi.valor === null ? "—" : formatarCompacto(kpi.valor)}
          </p>
          {kpi.margemPercentual !== null && (
            <p className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
              {rotuloDaMargem(kpi.codigo)}: {formatarPercentual(kpi.margemPercentual)}
            </p>
          )}
          {kpi.nota && (
            <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">{kpi.nota}</p>
          )}
          <Seta rotulo="vs base" v={kpi.variacao} maiorEMelhor={kpi.maiorEMelhor} />
        </>
      )}
    </article>
  );
}

function Seta({
  rotulo,
  v,
  maiorEMelhor,
}: {
  rotulo: string;
  v: Variacao | null;
  maiorEMelhor: boolean;
}) {
  const s = sentido(v?.absoluta ?? null, maiorEMelhor);
  const seta = v === null || v.absoluta === 0 ? "•" : v.absoluta > 0 ? "▲" : "▼";

  return (
    <p className="flex items-baseline justify-between gap-2 text-[length:var(--fs-apoio)]">
      <span className="text-[var(--text-muted)]">{rotulo}</span>
      <span className="font-[family-name:var(--font-data)]" style={{ color: corDoSentido[s] }}>
        {v === null ? "—" : `${seta} ${formatarVariacao(v.absoluta, v.percentual)}`}
      </span>
    </p>
  );
}
