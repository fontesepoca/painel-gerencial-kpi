"use client";

import Link from "next/link";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import { useCentros } from "@/hooks/useDashboardDre";
import { EstadoDaApuracao } from "@/components/dashboard-dre/EstadoDaApuracao";
import { BarrasHorizontais } from "@/components/dashboard-dre/graficos/BarrasHorizontais";
import { paraFoco } from "@/lib/dashboardDre/foco";
import { corDoSentido, sentido } from "@/lib/dashboardDre/sentido";
import { formatarCompacto, formatarPercentual, formatarVariacao } from "@/lib/dashboardDre/formatar";

/**
 * Centros de custo (C. Custo Principal): o gasto de cada um, a parte dele no total e a variação.
 * Ranking de **gasto** — só quem tem despesa. Usa a mesma análise do DRE, então a regra de ordem
 * e de totais é a vigente (inclusive a 8101, divergência §24). Clicar num centro abre a
 * Investigação com os mesmos filtros.
 */
export default function CentrosDeCusto() {
  const { filtros, pronto, query } = useFiltrosDoDashboard();
  const { data, isFetching, error } = useCentros(filtros, pronto);

  return (
    <EstadoDaApuracao pronto={pronto} carregando={isFetching && !data} erro={error}>
      {data && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <p className="font-[family-name:var(--font-data)] text-2xl font-semibold text-[var(--text-primary)]">
              {formatarCompacto(data.totalAtual)}
            </p>
            <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
              de gasto no período
              {data.totalBase !== null && <> · base: {formatarCompacto(data.totalBase)}</>}
            </p>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4">
            <h2 className="mb-3 text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
              Gasto por centro
            </h2>
            <BarrasHorizontais
              cor="var(--negative)"
              itens={data.centros.slice(0, 15).map((c) => ({
                rotulo: c.descricao,
                valor: c.atual,
                percentual: c.percentualDoTotal,
              }))}
            />
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)]">
            <table className="w-full border-collapse text-[length:var(--fs-base)]">
              <thead>
                <tr className="text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
                  <th className="px-3 py-2 text-left">Centro</th>
                  <th className="px-3 py-2 text-right">Gasto</th>
                  <th className="px-3 py-2 text-right">% do total</th>
                  <th className="px-3 py-2 text-right">Base</th>
                  <th className="px-3 py-2 text-right">Variação</th>
                </tr>
              </thead>
              <tbody>
                {data.centros.map((c) => (
                  <tr key={c.chaveOrdem} className="hover:bg-[var(--surface-hover)]">
                    <td className="px-3 py-1">
                      <Link
                        className="hover:underline"
                        href={`/dashboard-dre/investigacao?${query}&${paraFoco({ chave: c.chaveOrdem, descricao: c.descricao, detalhe: c.detalhe })}`}
                      >
                        {c.descricao}
                      </Link>
                    </td>
                    <td className="px-3 py-1 text-right font-[family-name:var(--font-data)]">
                      {formatarCompacto(c.atual)}
                    </td>
                    <td className="px-3 py-1 text-right text-[var(--text-muted)]">
                      {formatarPercentual(c.percentualDoTotal)}
                    </td>
                    <td className="px-3 py-1 text-right font-[family-name:var(--font-data)]">
                      {c.base === null ? "—" : formatarCompacto(c.base)}
                    </td>
                    {/* Despesa: gasto MAIOR é desfavorável. `atual` e `base` já estão em módulo. */}
                    <td
                      className="px-3 py-1 text-right font-[family-name:var(--font-data)]"
                      style={{ color: corDoSentido[sentido(c.variacaoAbsoluta, false)] }}
                    >
                      {formatarVariacao(c.variacaoAbsoluta, c.variacaoPercentual)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </EstadoDaApuracao>
  );
}
