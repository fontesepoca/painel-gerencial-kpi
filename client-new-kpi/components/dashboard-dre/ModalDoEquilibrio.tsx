"use client";

import { useEffect, useRef, useState } from "react";
import {
  ariaSort,
  ordenarLinhas,
  proximaOrdem,
  type ColunaOrdenavel,
  type Ordem,
} from "@/lib/ordenacaoDoDetalhe";
import {
  colunasDasContas,
  filtrarContas,
  resumoDasContas,
  rotuloDaClassificacao,
  type FiltroDeClassificacao,
} from "@/lib/dashboardDre/equilibrio";
import { formatarMoeda, formatarPercentual } from "@/lib/dashboardDre/formatar";
import { GraficoDoEquilibrio } from "@/components/dashboard-dre/graficos/GraficoDoEquilibrio";
import { MenuExportar } from "@/components/dre-gerencial/MenuExportar";
import { htmlDaImpressao, planilhasDoEquilibrio } from "@/lib/dashboardDre/exportarEquilibrio";
import { baixar, gerarPlanilha, nomeSeguro } from "@/lib/excel";
import type { ContaDoEquilibrio, LadoDoEquilibrio, PontoDeEquilibrio } from "@/types/dashboard-dre";

const dataBr = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");

/**
 * Como o Ponto de Equilíbrio foi calculado (08/12/2026): a conta passo a passo e a lista de contas
 * que entraram, com o que foi considerado fixo e variável.
 *
 * **A classificação é a do cadastro do Winthor (`PCCONTA.FIXAVARIAVEL`), usada como está** —
 * decisão do Gabriel, sabendo que o cadastro tem marcações contraditórias. O modal existe para
 * isso ficar visível: conta em branco contou como fixa e aparece marcada "sem marcação".
 *
 * Mesmo `<dialog>` dos outros modais do dashboard (`dialogo-detalhe`): `Esc` fecha, clique no fundo
 * não.
 */
export function ModalDoEquilibrio({
  pe,
  aberto,
  periodo,
  onFechar,
}: {
  pe: PontoDeEquilibrio;
  aberto: boolean;
  periodo: { inicio: string; fim: string; baseInicio: string | null; baseFim: string | null };
  onFechar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [filtro, setFiltro] = useState<FiltroDeClassificacao>("todas");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);

  const temBase = pe.base !== null;
  const resumo = resumoDasContas(pe.contas);
  const [ordem, setOrdem] = useState<Ordem>(null);
  const colunas = colunasDasContas(temBase);
  const visiveis = ordenarLinhas(filtrarContas(pe.contas, filtro), colunas, ordem);
  const ordenar = (c: ColunaOrdenavel<ContaDoEquilibrio>) => setOrdem((o) => proximaOrdem(o, c.rotulo, c.tipo));

  // Imprimir e Excel levam o que a tabela mostra: o filtro e a ordem escolhidos.
  const [gerandoExcel, setGerandoExcel] = useState(false);
  const [avisoDaExportacao, setAvisoDaExportacao] = useState<string | null>(null);
  const exportacao = () => ({ pe, contas: visiveis, periodo, filtro, ordem });

  const imprimir = () => {
    setAvisoDaExportacao(null);
    // Aba própria: o `<dialog>` vive na top layer, que não se divide entre folhas.
    const aba = window.open("", "_blank");
    if (!aba) {
      setAvisoDaExportacao("O navegador bloqueou a nova aba. Permita pop-ups para este endereço e tente de novo.");
      return;
    }
    aba.document.open();
    aba.document.write(htmlDaImpressao(exportacao()));
    aba.document.close();
    aba.focus();
    aba.print();
  };

  const exportarExcel = async () => {
    setAvisoDaExportacao(null);
    setGerandoExcel(true);
    try {
      const blob = await gerarPlanilha(planilhasDoEquilibrio(exportacao()));
      baixar(blob, nomeSeguro(`Ponto de equilibrio - contas ${dataBr(periodo.inicio)} a ${dataBr(periodo.fim)}`.replace(/\//g, "-")) + ".xlsx");
    } catch {
      setAvisoDaExportacao("Não foi possível gerar a planilha. Tente de novo.");
    } finally {
      setGerandoExcel(false);
    }
  };

  const OPCOES: { valor: FiltroDeClassificacao; rotulo: string; qtd: number }[] = [
    { valor: "todas", rotulo: "Todas", qtd: pe.contas.length },
    { valor: "variavel", rotulo: "Variáveis", qtd: resumo.variavel.quantidade },
    { valor: "fixa", rotulo: "Fixas", qtd: resumo.fixa.quantidade },
    { valor: "sem-marcacao", rotulo: "Sem marcação", qtd: resumo.semMarcacao.quantidade },
  ];

  return (
    <dialog
      ref={ref}
      aria-labelledby="titulo-equilibrio"
      onCancel={(e) => {
        e.preventDefault();
        onFechar();
      }}
      className="dialogo-detalhe"
    >
      {aberto && (
        <div className="flex min-h-0 flex-1 flex-col">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
            <div className="min-w-0">
              <p className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
                Como foi calculado
              </p>
              <h2
                id="titulo-equilibrio"
                className="text-[length:var(--fs-titulo)] font-semibold text-[var(--text-primary)]"
              >
                Ponto de Equilíbrio
              </h2>
              <p className="mt-1 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                {dataBr(periodo.inicio)} a {dataBr(periodo.fim)}
                {temBase && (
                  <>
                    {" "}contra {dataBr(periodo.baseInicio)} a {dataBr(periodo.baseFim)}
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onFechar}
              aria-label="Fechar o cálculo do ponto de equilíbrio"
              className="rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 py-2 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
            >
              Fechar
            </button>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto px-5 py-4">
            {pe.atual && <AConta atual={pe.atual} base={pe.base} />}

            {pe.atual && (
              <section
                aria-labelledby="titulo-grafico-equilibrio"
                className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4"
              >
                <h3
                  id="titulo-grafico-equilibrio"
                  className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase"
                >
                  Receita contra custo total
                </h3>
                <GraficoDoEquilibrio atual={pe.atual} base={pe.base} />
              </section>
            )}

            <p className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-[length:var(--fs-apoio)] leading-relaxed text-[var(--text-secondary)]">
              A separação em fixas e variáveis vem do cadastro de contas do Winthor
              (campo <span className="font-[family-name:var(--font-data)]">PCCONTA.FIXAVARIAVEL</span>)
              e é usada como está. Conta <strong className="text-[var(--text-primary)]">sem marcação</strong>{" "}
              conta como fixa — {resumo.semMarcacao.quantidade === 0
                ? "nenhuma conta está assim"
                : resumo.semMarcacao.quantidade === 1
                  ? "1 conta está assim"
                  : `${resumo.semMarcacao.quantidade} contas estão assim`}{" "}
              neste período. Entram só as despesas operacionais (antes do Resultado Operacional).
            </p>

            <section aria-labelledby="titulo-contas" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3
                  id="titulo-contas"
                  className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase"
                >
                  Contas do cálculo
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <div role="radiogroup" aria-label="Mostrar contas" className="flex flex-wrap gap-1">
                    {OPCOES.map((o) => (
                      <button
                        key={o.valor}
                        type="button"
                        role="radio"
                        aria-checked={filtro === o.valor}
                        onClick={() => setFiltro(o.valor)}
                        className={`rounded-[var(--radius-md)] border px-3 py-1.5 text-[length:var(--fs-apoio)] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--primary)] ${
                          filtro === o.valor
                            ? "border-[var(--primary)] bg-[var(--primary-glow)] text-[var(--text-primary)]"
                            : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
                        }`}
                      >
                        {o.rotulo} <span className="text-[var(--text-muted)]">{o.qtd}</span>
                      </button>
                    ))}
                  </div>
                  <MenuExportar
                    onImprimir={imprimir}
                    onExcel={visiveis.length === 0 ? null : () => void exportarExcel()}
                    excelOcupado={gerandoExcel}
                    avisoDaImpressao="Abre a lista numa nova aba"
                  />
                </div>
              </div>
              {avisoDaExportacao && (
                <p role="alert" className="text-[length:var(--fs-apoio)] text-[var(--negative)]">
                  {avisoDaExportacao}
                </p>
              )}

              <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border)]">
                <table className="w-full border-collapse text-[length:var(--fs-base)]">
                  <thead>
                    <tr className="text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
                      {colunas.map((c) => (
                        <CabecalhoOrdenavel key={c.rotulo} coluna={c} ordem={ordem} onOrdenar={ordenar} />
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visiveis.map((c) => (
                      <tr key={c.codConta} className="border-t border-[var(--border)] hover:bg-[var(--surface-hover)]">
                        <td className="px-3 py-1.5">
                          <span className="text-[var(--text-primary)]">{c.conta}</span>{" "}
                          <span className="font-[family-name:var(--font-data)] text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                            {c.codConta}
                          </span>
                        </td>
                        <td className="px-3 py-1.5">
                          <Classificacao c={c} />
                        </td>
                        <td className="px-3 py-1.5 text-right font-[family-name:var(--font-data)] tabular-nums">
                          {formatarMoeda(c.atual)}
                        </td>
                        {temBase && (
                          <td className="px-3 py-1.5 text-right font-[family-name:var(--font-data)] tabular-nums text-[var(--text-secondary)]">
                            {formatarMoeda(c.base ?? 0)}
                          </td>
                        )}
                      </tr>
                    ))}
                    {visiveis.length === 0 && (
                      <tr>
                        <td colSpan={temBase ? 4 : 3} className="px-3 py-6 text-center text-[var(--text-muted)]">
                          Nenhuma conta nesta classificação.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {(filtro === "todas" || filtro === "fixa") && pe.atual && (
                    <Conciliacao
                      atual={pe.atual.conciliacao}
                      base={pe.base?.conciliacao ?? null}
                      temBase={temBase}
                    />
                  )}
                </table>
              </div>
            </section>
          </div>
        </div>
      )}
    </dialog>
  );
}

/** A conta montada, de cima para baixo, principal e base lado a lado. */
function AConta({ atual, base }: { atual: LadoDoEquilibrio; base: LadoDoEquilibrio | null }) {
  const linhas: { rotulo: string; v: (l: LadoDoEquilibrio) => string; destaque?: boolean; apoio?: string }[] = [
    { rotulo: "Receita líquida", v: (l) => formatarMoeda(l.receitaLiquida) },
    { rotulo: "(−) CMV", v: (l) => formatarMoeda(l.cmv) },
    { rotulo: "(−) Despesas variáveis", v: (l) => formatarMoeda(l.variaveis) },
    {
      rotulo: "(=) Margem de contribuição",
      v: (l) => `${formatarMoeda(l.margemDeContribuicao)} · ${formatarPercentual(l.indiceDeContribuicao)}`,
      apoio: "o percentual é sobre a receita líquida",
    },
    {
      rotulo: "Despesas fixas",
      v: (l) => formatarMoeda(l.fixas),
      apoio: "despesas operacionais do DRE − variáveis",
    },
    {
      rotulo: "(=) Ponto de equilíbrio",
      v: (l) => (l.pontoDeEquilibrio === null ? "não existe" : formatarMoeda(l.pontoDeEquilibrio)),
      destaque: true,
      apoio: "despesas fixas ÷ margem de contribuição %",
    },
    {
      rotulo: "Margem de segurança",
      v: (l) => formatarPercentual(l.margemDeSeguranca),
      apoio: "quanto a receita pode cair antes do prejuízo",
    },
  ];

  return (
    <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)]">
      <table className="w-full border-collapse text-[length:var(--fs-base)]">
        <thead>
          <tr className="text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
            <th className="px-3 py-2 text-left">A conta</th>
            <th className="px-3 py-2 text-right">Principal</th>
            {base && <th className="px-3 py-2 text-right">Base</th>}
          </tr>
        </thead>
        <tbody>
          {linhas.map((x) => (
            <tr
              key={x.rotulo}
              className={`border-t border-[var(--border)] ${x.destaque ? "bg-[var(--primary-dim)]" : ""}`}
            >
              <th scope="row" className="px-3 py-1.5 text-left font-normal">
                <span className={x.destaque ? "font-semibold text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}>
                  {x.rotulo}
                </span>
                {x.apoio && (
                  <span className="block text-[length:var(--fs-apoio)] text-[var(--text-muted)]">{x.apoio}</span>
                )}
              </th>
              <td
                className={`px-3 py-1.5 text-right font-[family-name:var(--font-data)] tabular-nums ${
                  x.destaque ? "font-semibold text-[var(--text-primary)]" : "text-[var(--text-primary)]"
                }`}
              >
                {x.v(atual)}
              </td>
              {base && (
                <td className="px-3 py-1.5 text-right font-[family-name:var(--font-data)] tabular-nums text-[var(--text-secondary)]">
                  {x.v(base)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Cabeçalho que ordena ao clicar: o botão ocupa a célula inteira, a seta é texto, e o
 * `aria-sort` anuncia a direção. Terceiro clique volta à ordem da API.
 */
function CabecalhoOrdenavel({
  coluna,
  ordem,
  onOrdenar,
}: {
  coluna: ColunaOrdenavel<ContaDoEquilibrio>;
  ordem: Ordem;
  onOrdenar: (c: ColunaOrdenavel<ContaDoEquilibrio>) => void;
}) {
  const numerica = coluna.tipo === "numero";
  const ativa = ordem !== null && ordem.rotulo === coluna.rotulo;
  return (
    <th aria-sort={ariaSort(ordem, coluna.rotulo)} className={`px-3 py-2 ${numerica ? "text-right" : "text-left"}`}>
      <button
        type="button"
        onClick={() => onOrdenar(coluna)}
        title={
          ativa && ordem.direcao !== (numerica ? "desc" : "asc")
            ? `Ordenar por ${coluna.rotulo} — clique de novo para voltar à ordem original`
            : `Ordenar por ${coluna.rotulo}`
        }
        className={`inline-flex w-full cursor-pointer items-center gap-1 rounded-[var(--radius-sm)] uppercase transition-colors hover:text-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
          numerica ? "justify-end" : "justify-start"
        } ${ativa ? "text-[var(--text-primary)]" : ""}`}
      >
        {coluna.rotulo}
        <span aria-hidden className={ativa ? "" : "opacity-30"}>
          {ativa ? (ordem.direcao === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}

/**
 * A marca da classificação. Forma E texto, não só cor: variável tem fundo âmbar; fixa, o azul do
 * acento; sem marcação, borda tracejada e o texto "Fixa · sem marcação".
 */
function Classificacao({ c }: { c: ContaDoEquilibrio }) {
  const estilo =
    c.classificacao === "variavel"
      ? "border-transparent bg-[var(--warning-glow)] text-[var(--warning)]"
      : c.semMarcacao
        ? "border-dashed border-[var(--border-strong)] text-[var(--text-secondary)]"
        : "border-transparent bg-[var(--primary-dim)] text-[var(--primary)]";

  return (
    <span
      className={`inline-block rounded-[var(--radius-sm)] border px-2 py-0.5 text-[length:var(--fs-apoio)] font-medium whitespace-nowrap ${estilo}`}
      title={c.semMarcacao ? "PCCONTA.FIXAVARIAVEL em branco: contou como fixa por padrão" : undefined}
    >
      {rotuloDaClassificacao(c)}
    </span>
  );
}

/**
 * O que as Despesas Operacionais do DRE têm e a lista de fixas não explica. Só aparece quando há
 * diferença — e entra nas fixas, porque elas são o Sub-Total menos as variáveis.
 */
function Conciliacao({ atual, base, temBase }: { atual: number; base: number | null; temBase: boolean }) {
  const relevante = (v: number | null) => v !== null && Math.abs(v) >= 0.005;
  if (!relevante(atual) && !relevante(base)) return null;

  return (
    <tfoot>
      <tr className="border-t border-[var(--border-strong)]">
        <th scope="row" colSpan={2} className="px-3 py-1.5 text-left font-normal">
          <span className="text-[var(--text-secondary)]">Diferença para as Despesas Operacionais do DRE</span>
          <span className="block text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
            lançamentos que o DRE soma fora desta lista (contas subidas, centros sem linha); entra nas fixas
          </span>
        </th>
        <td className="px-3 py-1.5 text-right font-[family-name:var(--font-data)] tabular-nums">
          {formatarMoeda(atual)}
        </td>
        {temBase && (
          <td className="px-3 py-1.5 text-right font-[family-name:var(--font-data)] tabular-nums text-[var(--text-secondary)]">
            {formatarMoeda(base ?? 0)}
          </td>
        )}
      </tr>
    </tfoot>
  );
}
