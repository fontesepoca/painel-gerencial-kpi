"use client";

import { Fragment, useState } from "react";
import { cn } from "@/lib/cn";
import { cascataDoPreco, type EtapaDaCascata, type LinhaDaCascata } from "@/lib/cascataDoPreco";
import type { NaturezaDoCenario } from "@/lib/cenariosReforma";
import type { ReformaDaLinha } from "@/lib/reformaDaLinha";
import { AvisoDaReforma, COR_DA_CATEGORIA, NumeroQueCabe, pctTabela, valorTabela } from "@/components/simulador-preco/MemoriaReforma";
import { SeloDoCenario } from "@/components/simulador-preco/SeloDoCenario";

/**
 * A visão SIMPLIFICADA do quadro do produto (spec 2026-12-02-simulador-quadro-simplificado; Gabriel,
 * 02/12/2026): do custo de compra ao preço de venda numa tabela só, na ordem da planilha dele —
 * 1. Custo, 2. Formação, 3. Por fora e Resultado. As linhas vêm de `cascataDoPreco` (nenhuma conta
 * nova; o "Modo auditoria" mostra o passo a passo). Créditos, bonificação e CBS + IBS abrem o
 * detalhe ao clicar. Cada um abre e fecha sozinho (Gabriel, 03/12/2026: abrir o de "Por fora" fechava
 * o de Custo; era "um de cada vez" desde 02/12/2026).
 */
export function CascataDoPreco({
  reforma,
  natureza,
}: {
  reforma: ReformaDaLinha | null;
  natureza: NaturezaDoCenario;
}) {
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(() => new Set());
  if (reforma === null || reforma.caso !== "calculado") return <AvisoDaReforma reforma={reforma} />;

  const { linhas, precoVenda, motivoSemPreco } = cascataDoPreco(reforma);
  const peso = (v: number | null) =>
    precoVenda === null || precoVenda === 0 || v === null ? "" : `${pctTabela((v / precoVenda) * 100, 2)}%`;
  const etapas = ETAPAS.filter((e) => e.id !== "resultado");

  return (
    <table
      aria-label="Do custo de compra ao preço de venda"
      className="w-full min-w-0 table-fixed border-collapse overflow-hidden rounded-[var(--radius-md)] text-[length:var(--fs-base)] leading-snug"
    >
      <colgroup>
        <col />
        <col className="w-[7rem]" />
        <col className="w-[8.5rem]" />
        <col className="w-[7rem]" />
      </colgroup>
      <thead>
        <tr className="border-b border-[var(--border-strong)] text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
          <th className="px-2 py-0.5 text-center align-middle">Item</th>
          <th className="border-l border-[var(--border)] px-1 py-0.5 text-center align-middle">Alíquota</th>
          <th className="border-l border-[var(--border)] px-1 py-0.5 text-center align-middle">Valor (R$)</th>
          <th className="border-l border-[var(--border)] px-2 py-0.5 text-center align-middle" title="Quanto o item representa do preço de venda">
            % do Preço
          </th>
        </tr>
      </thead>
      <tbody>
        {etapas.map((etapa) => (
          <Fragment key={etapa.id}>
            <tr style={{ backgroundColor: COR_DA_CATEGORIA[etapa.cor].forte }}>
              <th
                colSpan={4}
                scope="colgroup"
                className="px-2 py-0.5 text-center text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]"
              >
                {etapa.titulo}
              </th>
            </tr>
            {linhas
              .filter((l) => l.etapa === etapa.id)
              .map((l) => (
                <Fragment key={l.id}>
                  <LinhaDaTabela
                    linha={l}
                    peso={peso(l.valor)}
                    fundo={COR_DA_CATEGORIA[etapa.cor].leve}
                    aberta={abertas.has(l.id)}
                    onAlternar={() =>
                      setAbertas((a) => {
                        const novo = new Set(a);
                        if (!novo.delete(l.id)) novo.add(l.id);
                        return novo;
                      })
                    }
                  />
                  {abertas.has(l.id) &&
                    l.detalhes?.map((d) => (
                      <tr key={d.id} className="border-b border-[var(--border)] text-[var(--text-secondary)]">
                        <td className="py-0.5 pr-1 pl-7 break-words">
                          {d.sinal && `(${d.sinal}) `}
                          {d.rotulo}
                        </td>
                        <td className="tabular border-l border-[var(--border)] px-1 py-0.5 text-right">
                          <NumeroQueCabe texto={d.aliquota === null ? "" : `${pctTabela(d.aliquota)}%`} cabe={9} />
                        </td>
                        <td className="tabular border-l border-[var(--border)] px-1 py-0.5 text-right whitespace-nowrap">
                          <NumeroQueCabe texto={d.valor === null ? "" : valorTabela(d.valor, 4)} cabe={11} />
                        </td>
                        <td className="tabular border-l border-[var(--border)] py-0.5 pr-2 pl-1 text-right whitespace-nowrap">
                          <NumeroQueCabe texto={peso(d.valor)} cabe={9} />
                        </td>
                      </tr>
                    ))}
                </Fragment>
              ))}
          </Fragment>
        ))}
        {/* O resultado, em destaque, com o selo do cenário escolhido (Gabriel, 02/12/2026). */}
        <tr style={{ backgroundColor: COR_DA_CATEGORIA.preco.forte }} className="font-semibold">
          <td className="px-2 py-0.5">
            <span className="flex flex-wrap items-center gap-2">
              <span>(=) Preço de Venda</span>
              <SeloDoCenario natureza={natureza} compacto />
            </span>
          </td>
          {precoVenda === null ? (
            <td colSpan={3} className="px-2 py-0.5 text-right text-[var(--warning)]">
              — {motivoSemPreco}
            </td>
          ) : (
            <>
              <td className="border-l border-[var(--border)] px-1 py-0.5" />
              <td className="tabular border-l border-[var(--border)] px-1 py-0.5 text-right text-[length:var(--fs-titulo)] leading-tight whitespace-nowrap">
                <NumeroQueCabe texto={valorTabela(precoVenda, 4)} cabe={7} />
              </td>
              <td className="tabular border-l border-[var(--border)] py-0.5 pr-2 pl-1 text-right">100%</td>
            </>
          )}
        </tr>
      </tbody>
    </table>
  );
}

const ETAPAS: ReadonlyArray<{ id: EtapaDaCascata; titulo: string; cor: keyof typeof COR_DA_CATEGORIA }> = [
  { id: "custo", titulo: "Custo", cor: "verde" },
  { id: "formacao", titulo: "Formação", cor: "vermelha" },
  { id: "porFora", titulo: "Por fora", cor: "azul" },
  { id: "resultado", titulo: "Resultado", cor: "preco" },
];

function LinhaDaTabela({
  linha: l,
  peso,
  fundo,
  aberta,
  onAlternar,
}: {
  linha: LinhaDaCascata;
  peso: string;
  fundo: string;
  aberta: boolean;
  onAlternar: () => void;
}) {
  const subtotal = l.sinal === "=";
  const texto = `${l.sinal ? `(${l.sinal}) ` : ""}${l.rotulo}`;
  return (
    <tr
      title={l.dica}
      style={{ backgroundColor: fundo }}
      className={cn("border-b border-[var(--border)]", subtotal && "border-t font-semibold text-[var(--text-primary)]")}
    >
      <td className="py-0.5 pr-1 pl-2 break-words">
        {l.detalhes ? (
          // O detalhe abre no clique ou por teclado (Enter/Espaço, é um botão); cada um sozinho.
          <button
            type="button"
            aria-expanded={aberta}
            onClick={onAlternar}
            className="flex w-full items-start gap-1 text-left hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]"
          >
            <span aria-hidden className={cn("inline-block w-3 shrink-0 transition-transform motion-reduce:transition-none", aberta && "rotate-90")}>
              ›
            </span>
            <span>{texto}</span>
          </button>
        ) : (
          <span className={cn(!subtotal && "pl-4")}>{texto}</span>
        )}
      </td>
      <td className="tabular border-l border-[var(--border)] px-1 py-0.5 text-right">
        <NumeroQueCabe texto={l.aliquota === null ? "" : `${pctTabela(l.aliquota)}%`} cabe={9} />
      </td>
      <td className="tabular border-l border-[var(--border)] px-1 py-0.5 text-right whitespace-nowrap">
        <NumeroQueCabe texto={l.valor === null ? "" : valorTabela(l.valor, 4)} cabe={11} />
      </td>
      <td className="tabular border-l border-[var(--border)] py-0.5 pr-2 pl-1 text-right whitespace-nowrap"><NumeroQueCabe texto={peso} cabe={9} /></td>
    </tr>
  );
}
