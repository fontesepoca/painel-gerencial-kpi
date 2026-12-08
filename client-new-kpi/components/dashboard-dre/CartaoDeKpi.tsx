import { corDoSentido, sentido } from "@/lib/dashboardDre/sentido";
import { formatarCompacto, formatarMoeda, formatarPercentual, formatarVariacao } from "@/lib/dashboardDre/formatar";
import type { Kpi, Variacao } from "@/types/dashboard-dre";

/**
 * Um cartão: o valor grande, a margem e a seta contra a base escolhida na barra. A cor segue o SENTIDO (receita subir é bom; despesa subir é ruim), e a seta é texto
 * (▲ ▼), então a informação não depende só da cor. O EBITDA é o cartão pendente: o DRE não
 * calcula, e inventar a lista de contas daria um número que a 9815 não tem.
 */
export function CartaoDeKpi({ kpi }: { kpi: Kpi }) {
  return (
    <article className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4 shadow-[var(--shadow-card)]">
      <h3 className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
        {kpi.rotulo}
      </h3>

      {kpi.pendente ? (
        <p className="text-[length:var(--fs-base)] text-[var(--text-muted)]">
          Definição pendente — depende de o negócio indicar quais contas são depreciação,
          amortização e financeiras.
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
              {kpi.codigo === "despesas-operacionais" ? "% da receita líquida" : "Margem"}:{" "}
              {formatarPercentual(kpi.margemPercentual)}
            </p>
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
