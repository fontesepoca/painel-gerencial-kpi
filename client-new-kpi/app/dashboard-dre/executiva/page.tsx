"use client";

import { useState } from "react";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import { ModalDoEquilibrio } from "@/components/dashboard-dre/ModalDoEquilibrio";
import { useExecutiva } from "@/hooks/useDashboardDre";
import { EstadoDaApuracao } from "@/components/dashboard-dre/EstadoDaApuracao";
import { CartaoDeKpi } from "@/components/dashboard-dre/CartaoDeKpi";
import { MatrizDoDre } from "@/components/dashboard-dre/MatrizDoDre";
import { LinhaDoTempo, LegendaDasSeries } from "@/components/dashboard-dre/graficos/LinhaDoTempo";
import { BarrasHorizontais } from "@/components/dashboard-dre/graficos/BarrasHorizontais";
import { formatarPercentual } from "@/lib/dashboardDre/formatar";

const dataBr = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");

const SERIES_DE_RESULTADO = [
  { nome: "Receita líquida", cor: "var(--primary)" },
  { nome: "Resultado operacional", cor: "var(--warning)" },
  { nome: "Lucro líquido", cor: "var(--positive)" },
];
const SERIES_DE_MARGEM = [
  { nome: "Margem bruta", cor: "var(--primary)" },
  { nome: "Margem operacional", cor: "var(--warning)" },
  { nome: "Margem líquida", cor: "var(--positive)" },
];

export default function VisaoExecutiva() {
  const { filtros, pronto, query } = useFiltrosDoDashboard();
  const { data: dados, isFetching, error } = useExecutiva(filtros, pronto);
  const [contasAbertas, setContasAbertas] = useState(false);

  return (
    <EstadoDaApuracao pronto={pronto} carregando={isFetching && !dados} erro={error}>
      {dados && (
        <div className="flex flex-col gap-6">
          <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
            Principal: {dataBr(dados.inicio)} a {dataBr(dados.fim)} · base:{" "}
            {dados.baseInicio ? `${dataBr(dados.baseInicio)} a ${dataBr(dados.baseFim)}` : "—"}
          </p>

          <section aria-label="Indicadores" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {dados.kpis.map((k) => (
              <CartaoDeKpi
                key={k.codigo}
                kpi={k}
                acao={
                  k.codigo === "ponto-de-equilibrio" && dados.pontoDeEquilibrio?.disponivel ? (
                    <button
                      type="button"
                      onClick={() => setContasAbertas(true)}
                      aria-haspopup="dialog"
                      title="Ver as contas do cálculo e como cada uma foi considerada"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-2 py-0.5 text-[length:var(--fs-apoio)] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--primary)]"
                    >
                      <svg
                        aria-hidden
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.8}
                        strokeLinecap="round"
                        className="size-3.5 shrink-0"
                      >
                        <path d="M3.5 5h13M3.5 10h13M3.5 15h8" />
                      </svg>
                      Ver contas
                    </button>
                  ) : undefined
                }
              />
            ))}
          </section>

          {dados.pontoDeEquilibrio?.disponivel && (
            <ModalDoEquilibrio
              pe={dados.pontoDeEquilibrio}
              aberto={contasAbertas}
              periodo={dados}
              onFechar={() => setContasAbertas(false)}
            />
          )}

          <section aria-label="Tendência" className="grid gap-4 lg:grid-cols-2">
            <Painel titulo="Tendência de resultado">
              <LinhaDoTempo
                titulo="Receita líquida, resultado operacional e lucro líquido por mês"
                rotulos={dados.serie.map((p) => p.rotulo)}
                series={[
                  { ...SERIES_DE_RESULTADO[0]!, valores: dados.serie.map((p) => p.receitaLiquida) },
                  { ...SERIES_DE_RESULTADO[1]!, valores: dados.serie.map((p) => p.resultadoOperacional) },
                  { ...SERIES_DE_RESULTADO[2]!, valores: dados.serie.map((p) => p.lucroLiquido) },
                ]}
              />
              <LegendaDasSeries series={SERIES_DE_RESULTADO} />
            </Painel>

            <Painel titulo="Margens ao longo do tempo">
              <LinhaDoTempo
                titulo="Margens bruta, operacional e líquida por mês"
                formato={(v) => formatarPercentual(v)}
                rotulos={dados.serie.map((p) => p.rotulo)}
                series={[
                  { ...SERIES_DE_MARGEM[0]!, valores: dados.serie.map((p) => p.margemBruta) },
                  { ...SERIES_DE_MARGEM[1]!, valores: dados.serie.map((p) => p.margemOperacional) },
                  { ...SERIES_DE_MARGEM[2]!, valores: dados.serie.map((p) => p.margemLiquida) },
                ]}
              />
              <LegendaDasSeries series={SERIES_DE_MARGEM} />
            </Painel>
          </section>

          <Painel titulo="Composição de custos e despesas">
            <BarrasHorizontais
              cor="var(--negative)"
              itens={dados.composicao.map((f) => ({
                rotulo: f.descricao,
                valor: f.valor,
                percentual: f.percentualDoTotal,
              }))}
            />
          </Painel>

          <section aria-label="DRE">
            <h2 className="mb-2 text-[length:var(--fs-rotulo)] font-medium tracking-[0.14em] text-[var(--text-muted)] uppercase">
              DRE Gerencial
            </h2>
            <MatrizDoDre
              linhas={dados.matriz}
              query={query}
              rotuloBase="Base"
            />
          </section>

          {dados.avisos.length > 0 && (
            <ul className="text-[length:var(--fs-apoio)] text-[var(--warning)]">
              {dados.avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </EstadoDaApuracao>
  );
}

function Painel({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4">
      <h2 className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
        {titulo}
      </h2>
      {children}
    </div>
  );
}
