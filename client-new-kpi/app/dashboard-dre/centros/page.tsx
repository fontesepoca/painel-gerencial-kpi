"use client";

import { useState } from "react";
import Link from "next/link";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import { useCentros } from "@/hooks/useDashboardDre";
import { EstadoDaApuracao } from "@/components/dashboard-dre/EstadoDaApuracao";
import {
  ModalDoCentro,
  type CentroAberto,
} from "@/components/dashboard-dre/ModalDoCentro";
import { BarrasHorizontais } from "@/components/dashboard-dre/graficos/BarrasHorizontais";
import { paraFoco } from "@/lib/dashboardDre/foco";
import { corDoSentido, sentido } from "@/lib/dashboardDre/sentido";
import {
  formatarCompacto,
  formatarPercentual,
  formatarVariacao,
} from "@/lib/dashboardDre/formatar";

/**
 * Centros de custo (C. Custo Principal): o gasto de cada um, a parte dele no total e a variação.
 * Ranking de **gasto** — só quem tem despesa. Usa a mesma análise do DRE, então a regra de ordem
 * e de totais é a vigente (inclusive a 8101, divergência §24). Clicar num centro abre a
 * Investigação com os mesmos filtros.
 *
 * O olho de cada linha (08/12/2026) abre num modal os subcentros e as contas do centro, principal contra
 * base — ver `ModalDoCentro`. De lá, "Abrir em nova aba" leva à tela própria do centro.
 */
export default function CentrosDeCusto() {
  const { filtros, pronto, query } = useFiltrosDoDashboard();
  const { data, isFetching, error } = useCentros(filtros, pronto);
  const [aberto, setAberto] = useState<CentroAberto | null>(null);

  return (
    <EstadoDaApuracao
      pronto={pronto}
      carregando={isFetching && !data}
      erro={error}
    >
      {data && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <p className="font-[family-name:var(--font-data)] text-2xl font-semibold text-[var(--text-primary)]">
              {formatarCompacto(data.totalAtual)}
            </p>
            <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
              de gasto no período
              {data.totalBase !== null && (
                <> · base: {formatarCompacto(data.totalBase)}</>
              )}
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
                  {/* `relative` é o que segura o `sr-only` (que é `absolute`) aqui dentro: sem
                      ancestral posicionado ele se ancora na página, escapa do recorte do
                      `main` e cria uma segunda barra de rolagem, com header e tudo. */}
                  <th className="relative px-3 py-2">
                    <span className="sr-only">Comparação</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.centros.map((c) => (
                  <tr
                    key={c.chaveOrdem}
                    className="group hover:bg-[var(--surface-hover)]"
                  >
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
                      style={{
                        color: corDoSentido[sentido(c.variacaoAbsoluta, false)],
                      }}
                    >
                      {formatarVariacao(
                        c.variacaoAbsoluta,
                        c.variacaoPercentual,
                      )}
                    </td>
                    <td className="px-3 py-1 text-right">
                      {/* Um olho, "ver por dentro" (pedido do Gabriel, 08/12/2026: o texto "O que
                          mudou" pesava na coluna). Sempre visível e com moldura: o público inclui
                          gente idosa, e ícone solto ou só no hover não se lê como clicável. O
                          nome do botão fica no `aria-label` e na dica do `title`. */}
                      {c.detalhe && (
                        <button
                          type="button"
                          onClick={() =>
                            setAberto({
                              chave: c.chaveOrdem,
                              descricao: c.descricao,
                              detalhe: c.detalhe!,
                            })
                          }
                          aria-haspopup="dialog"
                          aria-label={`Ver o que mudou em ${c.descricao}`}
                          title="Ver o que mudou neste centro: subcentros e contas, principal contra base"
                          className="inline-grid size-8 place-items-center rounded-[var(--radius-md)] border border-[var(--border)] text-[var(--text-muted)] transition-colors group-hover:border-[var(--border-strong)] group-hover:text-[var(--primary)] hover:bg-[var(--primary-glow)] hover:text-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--primary)]"
                        >
                          <svg
                            aria-hidden
                            viewBox="0 0 20 20"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={1.6}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="size-[18px]"
                          >
                            <path d="M1.8 10s3-5.6 8.2-5.6 8.2 5.6 8.2 5.6-3 5.6-8.2 5.6S1.8 10 1.8 10Z" />
                            <circle cx="10" cy="10" r="2.6" />
                          </svg>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ModalDoCentro
            centro={aberto}
            filtros={filtros}
            query={query}
            onFechar={() => setAberto(null)}
          />
        </div>
      )}
    </EstadoDaApuracao>
  );
}
