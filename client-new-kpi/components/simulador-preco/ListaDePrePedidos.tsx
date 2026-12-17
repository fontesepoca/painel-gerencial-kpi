"use client";

import { cn } from "@/lib/cn";
import { formatarValor } from "@/lib/formato";
import { nomeDaPosicao, prazosDaLinha } from "@/lib/prePedido";
import type { FuncionarioEData, LinhaDaLista } from "@/types/pre-pedido";

/**
 * A lista de pré-pedidos (etapa 3, spec 6): as colunas da 9815, na ordem dela. Clicar numa linha a
 * seleciona e mostra os itens embaixo (no lugar da aba "Itens" da 9815). Uma linha por vez (D6).
 */

const TH =
  "px-[var(--celula-x)] py-2 text-left text-[length:var(--fs-rotulo)] font-semibold text-[var(--text-secondary)] whitespace-nowrap";
const TD = "px-[var(--celula-x)] py-[var(--celula-y)] align-top whitespace-nowrap";
const TD_NUM = cn(TD, "tabular text-right");

/** O ícone e a cor da posição: o texto sempre junto, a cor nunca sozinha. */
const ICONE: Record<string, { icone: string; cor: string }> = {
  L: { icone: "●", cor: "var(--primary)" },
  E: { icone: "✓", cor: "var(--positive)" },
  C: { icone: "✕", cor: "var(--negative)" },
  D: { icone: "✎", cor: "var(--text-secondary)" },
  A: { icone: "◐", cor: "var(--warning)" },
};

/** `2026-12-11T10:32:00` → `11/12/2026`, sem fuso: a data é a do banco. */
export function dataDoBanco(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

function Evento({ evento }: { evento: FuncionarioEData | null }) {
  if (!evento) return <span className="text-[var(--text-muted)]">—</span>;
  return (
    <span title={evento.matricula === null ? undefined : `Matrícula ${evento.matricula}`}>
      {evento.nome ?? evento.matricula ?? "?"} <span className="tabular text-[var(--text-secondary)]">{dataDoBanco(evento.data)}</span>
    </span>
  );
}

export function ListaDePrePedidos({
  linhas,
  selecionado,
  onSelecionar,
}: {
  linhas: LinhaDaLista[];
  selecionado: number | null;
  onSelecionar: (numero: number) => void;
}) {
  return (
    <table className="w-full border-collapse text-[length:var(--fs-base)]">
      <thead className="sticky top-0 z-[1] bg-[var(--surface-2)]">
        <tr className="border-b border-[var(--border-strong)]">
          <th className={cn(TH, "text-right")}>Nº</th>
          <th className={TH}>Posição</th>
          <th className={TH}>Motivo</th>
          <th className={TH}>Comprador</th>
          <th className={TH}>Fornecedor</th>
          <th className={cn(TH, "text-right")}>Plano</th>
          <th className={TH}>Prazo</th>
          <th className={cn(TH, "text-right")}>Total</th>
          <th className={TH}>Lançado</th>
          <th className={TH}>Exportado</th>
          <th className={TH}>Cancelado</th>
          <th className={TH}>Liberado</th>
        </tr>
      </thead>
      <tbody>
        {linhas.map((l) => {
          const marcada = l.codPrePedido === selecionado;
          const icone = ICONE[l.posicao] ?? { icone: "?", cor: "var(--text-secondary)" };
          return (
            <tr
              key={l.codPrePedido}
              aria-selected={marcada}
              tabIndex={0}
              onClick={() => onSelecionar(l.codPrePedido)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelecionar(l.codPrePedido);
                }
              }}
              className={cn(
                "cursor-pointer border-b border-[var(--border)] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary-ring)]",
                marcada && "bg-[var(--primary-dim)] hover:bg-[var(--primary-dim)]",
              )}
            >
              <td className={cn(TD_NUM, "font-semibold")}>{l.codPrePedido}</td>
              <td className={TD}>
                <span aria-hidden style={{ color: icone.cor }}>
                  {icone.icone}
                </span>{" "}
                {nomeDaPosicao(l.posicao)}
              </td>
              <td className={cn(TD, "max-w-[14rem] truncate")} title={l.motivo ?? undefined}>
                {l.motivo ?? ""}
              </td>
              <td className={TD}>
                <span className="tabular">{l.codComprador}</span> {l.comprador}
              </td>
              <td className={cn(TD, "max-w-[22rem] truncate")} title={l.obs.length > 0 ? l.obs.join("\n") : undefined}>
                <span className="tabular">{l.codFornec}</span> {l.fornecedor}
              </td>
              {(() => {
                // Prazo por filial (spec 2026-12-16): com 2 filiais ou mais, "7: 156 · 27: 91" e o detalhe no hover.
                const p = prazosDaLinha(l);
                return (
                  <>
                    <td className={TD_NUM}>{p.plano}</td>
                    <td className={TD} title={p.titulo ?? undefined}>
                      {p.prazo}
                    </td>
                  </>
                );
              })()}
              <td className={TD_NUM}>{formatarValor(l.total)}</td>
              <td className={TD}>
                <Evento evento={l.lancado} />
              </td>
              <td className={TD}>
                <Evento evento={l.exportado} />
              </td>
              <td className={TD}>
                <Evento evento={l.cancelado} />
              </td>
              <td className={TD}>
                <Evento evento={l.liberado} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
