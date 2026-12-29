"use client";

import { cn } from "@/lib/cn";
import { formatarValor } from "@/lib/formato";
import { percentualDoSt, totaisPorFilial } from "@/lib/prePedido";
import type { ItemDaLista } from "@/types/pre-pedido";

/**
 * Os itens do pré-pedido selecionado (etapa 3, D19): as colunas da grade do simulador que o pré-pedido
 * GRAVA, com os mesmos rótulos e os mesmos grupos (Identificação, Compra, Entrada). As outras ficam de
 * fora: recalcular com os preços de hoje mostraria um número que não é o do pedido.
 */

const TH_GRUPO =
  "px-[var(--celula-x)] pt-2 pb-1 text-center text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)] whitespace-nowrap";
const TH = "px-[var(--celula-x)] pb-2 text-[length:var(--fs-rotulo)] font-semibold text-[var(--text-secondary)] whitespace-nowrap";
const TD = "px-[var(--celula-x)] py-[var(--celula-y)] align-top whitespace-nowrap";
const TD_NUM = cn(TD, "tabular text-right");
/** A divisória forte entre grupos, como a grade (`--divisor-bloco`). */
const BLOCO = "border-l border-l-[var(--divisor-bloco)]";

const SEIS = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 6, maximumFractionDigits: 6 });
const QTD = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

export function ItensDoPrePedido({ itens }: { itens: ItemDaLista[] }) {
  const totais = totaisPorFilial(itens);
  const variasFiliais = totais.length > 1;

  return (
    <table className="w-full border-collapse text-[length:var(--fs-base)]">
      <thead className="bg-[var(--surface-2)]">
        <tr>
          <th colSpan={2} className={TH_GRUPO}>
            Identificação
          </th>
          <th colSpan={4} className={cn(TH_GRUPO, BLOCO)}>
            Compra
          </th>
          <th className={cn(TH_GRUPO, BLOCO)}>Entrada</th>
          <th className={cn(TH_GRUPO, BLOCO)} aria-hidden />
        </tr>
        <tr className="border-b border-[var(--border-strong)]">
          <th className={cn(TH, "text-left")}>Filial</th>
          <th className={cn(TH, "text-left")}>Produto</th>
          <th className={cn(TH, "text-right", BLOCO)}>Custo de compra</th>
          <th className={cn(TH, "text-right")}>NET (sem ST)</th>
          <th className={cn(TH, "text-right")}>ST entrada</th>
          <th className={cn(TH, "text-right")}>
            Qtd. negociada
            <span className="block font-normal normal-case tracking-normal">un epc</span>
          </th>
          <th className={cn(TH, "text-right", BLOCO)}>IPI</th>
          <th className={cn(TH, "text-right", BLOCO)}>Total</th>
        </tr>
      </thead>
      <tbody>
        {itens.map((i, n) => (
          <tr key={`${i.codFilial}-${i.codProd}-${n}`} className="border-b border-[var(--border)]">
            <td className={TD_NUM}>{i.codFilial}</td>
            <td className={cn(TD, "max-w-[28rem] truncate")} title={i.descricao ?? "Produto sem cadastro na PCPRODUT"}>
              <span className="tabular">{i.codProd}</span>{" "}
              {i.descricao ?? <span className="text-[var(--warning)]">sem cadastro</span>}
            </td>
            <td className={cn(TD_NUM, BLOCO)}>{SEIS.format(i.prCompra)}</td>
            <td className={TD_NUM}>{SEIS.format(i.prNet)}</td>
            <td className={TD_NUM}>
              {SEIS.format(i.vlSt)}{" "}
              <span className="text-[var(--text-secondary)]">
                ({SEIS.format(percentualDoSt(i.percIva, i.percAliqInt, i.percAliqExt)).replace(/,?0+$/, "")}%)
              </span>
            </td>
            <td className={TD_NUM}>{QTD.format(i.qtPedida)}</td>
            <td className={cn(TD_NUM, BLOCO)}>{formatarValor(i.vlIpi)}</td>
            <td className={cn(TD_NUM, BLOCO)}>{formatarValor(i.qtPedida * i.prFinal)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        {variasFiliais &&
          totais.map((t) => (
            <tr key={t.codFilial} className="text-[var(--text-secondary)]">
              <td colSpan={7} className={cn(TD, "text-right")}>
                Filial {t.codFilial}
              </td>
              <td className={cn(TD_NUM, BLOCO)}>{formatarValor(t.total)}</td>
            </tr>
          ))}
        <tr className="border-t border-[var(--border-strong)] font-semibold">
          <td colSpan={7} className={cn(TD, "text-right")}>
            Total do pré-pedido
          </td>
          <td className={cn(TD_NUM, BLOCO)}>{formatarValor(totais.reduce((s, t) => s + t.total, 0))}</td>
        </tr>
      </tfoot>
    </table>
  );
}
