"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { paraFoco } from "@/lib/dashboardDre/foco";
import { corDoSentido, sentido } from "@/lib/dashboardDre/sentido";
import { formatarCompacto, formatarPercentual, formatarVariacao } from "@/lib/dashboardDre/formatar";
import type { LinhaDaMatriz } from "@/types/dashboard-dre";

/**
 * A matriz do DRE, agrupada em BLOCOS: cada totalizador fecha o bloco de contas que o precede, e o
 * bloco abre e fecha por clique. As contas ficam recolhidas por padrão — a diretoria lê os
 * totalizadores e abre o que quiser. Clicar no nome de uma conta leva à Investigação com os mesmos
 * filtros.
 *
 * Despesa aparece com o sinal do DRE (negativa). A cor segue o efeito sobre o resultado: gasto
 * menor que o da base é favorável.
 */
export function MatrizDoDre({
  linhas,
  rotuloBase,
  query,
}: {
  linhas: LinhaDaMatriz[];
  rotuloBase: string;
  query: string;
}) {
  const blocos = agrupar(linhas);
  const [abertos, setAbertos] = useState<ReadonlySet<number>>(new Set());

  const alternar = (i: number) =>
    setAbertos((a) => {
      const novo = new Set(a);
      if (novo.has(i)) novo.delete(i);
      else novo.add(i);
      return novo;
    });

  return (
    <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)]">
      <table className="w-full border-collapse text-[length:var(--fs-base)]">
        <thead>
          <tr className="text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
            <th className="px-3 py-2 text-left">Linha</th>
            <th className="px-3 py-2 text-right">Realizado</th>
            <th className="px-3 py-2 text-right">{rotuloBase}</th>
            <th className="px-3 py-2 text-right">Variação</th>
            <th className="px-3 py-2 text-right">%AV</th>
          </tr>
        </thead>
        <tbody>
          {blocos.map((b, i) => (
            <Fragment key={i}>
              {b.contas.length > 0 && (
                <tr className="cursor-pointer hover:bg-[var(--surface-hover)]" onClick={() => alternar(i)}>
                  <td colSpan={5} className="px-3 py-1 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                    {abertos.has(i) ? "▾" : "▸"} {b.contas.length} contas
                  </td>
                </tr>
              )}
              {abertos.has(i) && b.contas.map((l) => <Linha key={l.chaveOrdem} l={l} query={query} />)}
              {b.total && <Linha l={b.total} query={query} destaque />}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function agrupar(linhas: LinhaDaMatriz[]): { contas: LinhaDaMatriz[]; total: LinhaDaMatriz | null }[] {
  const blocos: { contas: LinhaDaMatriz[]; total: LinhaDaMatriz | null }[] = [];
  let contas: LinhaDaMatriz[] = [];
  for (const l of linhas) {
    if (l.calculada) {
      blocos.push({ contas, total: l });
      contas = [];
    } else {
      contas.push(l);
    }
  }
  if (contas.length > 0) blocos.push({ contas, total: null });
  return blocos;
}

function Linha({ l, query, destaque }: { l: LinhaDaMatriz; query: string; destaque?: boolean }) {
  // Despesa aparece negativa; "maior é melhor" vale para a linha inteira com o sinal do DRE:
  // um gasto que ficou menos negativo é variação positiva e é favorável.
  const sA = sentido(l.variacaoAbsoluta, true);

  return (
    <tr className={destaque ? "bg-[var(--surface-2)] font-semibold" : undefined}>
      <td className="px-3 py-1">
        {l.calculada ? (
          l.descricao
        ) : (
          <Link
            className="hover:underline"
            href={`/dashboard-dre/investigacao?${query}&${paraFoco({ chave: l.chaveOrdem, descricao: l.descricao, detalhe: l.detalhe })}`}
          >
            {l.descricao}
          </Link>
        )}
      </td>
      <Num v={l.atual} />
      <Num v={l.base} />
      <td className="px-3 py-1 text-right font-[family-name:var(--font-data)]" style={{ color: corDoSentido[sA] }}>
        {formatarVariacao(l.variacaoAbsoluta, l.variacaoPercentual)}
      </td>
      <td className="px-3 py-1 text-right font-[family-name:var(--font-data)] text-[var(--text-muted)]">
        {formatarPercentual(l.percentualAv)}
      </td>
    </tr>
  );
}

function Num({ v }: { v: number | null }) {
  return (
    <td className="px-3 py-1 text-right font-[family-name:var(--font-data)] text-[var(--text-primary)]">
      {v === null ? "—" : formatarCompacto(v)}
    </td>
  );
}
