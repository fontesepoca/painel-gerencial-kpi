"use client";

import { IconeAviso } from "@/components/simulador-preco/CelulasReforma";
import { AVISO_VERBA_PASSA_DO_CUSTO } from "@/lib/precoReforma";
import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";
import type { ItemDoCarrinho } from "@/lib/carrinho";

/** Foco de teclado visível, o mesmo anel do quadro do produto. */
const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";
const QTD = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const TH = "px-2 py-1.5 text-center font-medium text-[var(--text-secondary)]";
const TD = "px-2 py-1.5";

/**
 * A pergunta do "Adicionar selecionados" (spec 2026-12-04-carrinho-por-selecao-design): a lista do que
 * vai entrar — produto, filial e quantidades — e quantos substituem itens que já estão no carrinho.
 * [Voltar à simulação] [Adicionar]. Substitui a pergunta de um item só do 🛒 (03/12/2026).
 *
 * É um `<dialog>` com `showModal`, como o quadro do produto: o navegador prende o foco e o Esc vale
 * "Voltar à simulação". O foco começa no Adicionar, então o Enter confirma. Com muitos itens, a LISTA
 * rola por dentro (a exceção ao quadro sem rolagem: ela não tem tamanho fixo); a pergunta e os
 * botões ficam sempre à vista.
 */
export function ConfirmacaoDoCarrinho({
  itens,
  noCarrinho,
  onAdicionar,
  onVoltar,
}: {
  itens: readonly ItemDoCarrinho[];
  /** As chaves que já estão no carrinho: o item novo substitui o de lá. */
  noCarrinho: ReadonlySet<string>;
  onAdicionar: () => void;
  onVoltar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const adicionar = useRef<HTMLButtonElement>(null);
  const idTexto = useId();

  useEffect(() => {
    dialogo.current?.showModal();
    adicionar.current?.focus();
  }, []);

  const n = itens.length;
  const substituem = itens.filter((i) => noCarrinho.has(i.chave)).length;
  // A verba que passa do custo (04/12/2026): o comprador vê antes de confirmar.
  const comVerbaAcima = itens.filter((i) => i.verbaPassaDoCusto).length;

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTexto}
      onCancel={(e) => {
        e.preventDefault();
        onVoltar();
      }}
      className="m-auto w-[min(48rem,calc(100vw-2rem))] rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50"
    >
      <div className="flex flex-col gap-4 px-5 py-4">
        <p id={idTexto} className="leading-relaxed">
          Deseja adicionar <strong className="tabular">{n === 1 ? "1 produto" : `${n} produtos`}</strong> ao carrinho?
        </p>
        <div className="max-h-[min(24rem,55dvh)] overflow-y-auto overscroll-contain rounded-[var(--radius-md)] border border-[var(--border)]">
          <table className="w-full border-collapse text-[length:var(--fs-base)]">
            <thead className="sticky top-0 bg-[var(--surface-2)]">
              <tr className="border-b border-[var(--border-strong)]">
                <th className={TH}>Cód.</th>
                <th className={cn(TH, "text-left")}>Produto</th>
                <th className={TH}>Filial</th>
                <th className={TH}>Qtd.</th>
                <th className={TH}>Bonif.</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.chave} className="border-b border-[var(--border)] last:border-b-0">
                  <td className={cn(TD, "tabular text-center")}>{i.codProd}</td>
                  <td className={TD}>
                    {i.descricao}
                    {i.verbaPassaDoCusto && (
                      <span
                        className="ml-2 inline-flex items-center gap-1 text-[length:var(--fs-apoio)] font-medium whitespace-nowrap text-[var(--warning)]"
                        title={AVISO_VERBA_PASSA_DO_CUSTO}
                      >
                        <IconeAviso titulo={AVISO_VERBA_PASSA_DO_CUSTO} />
                        Verba &gt; custo
                      </span>
                    )}
                    {noCarrinho.has(i.chave) && (
                      <span className="ml-2 text-[length:var(--fs-apoio)] whitespace-nowrap text-[var(--text-secondary)]">
                        (substitui o do carrinho)
                      </span>
                    )}
                  </td>
                  <td className={cn(TD, "text-center")}>
                    {/* A filial no selo amarelo, o mesmo do quadro do produto e do carrinho. */}
                    <span className="tabular inline-block rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-1.5 font-bold whitespace-nowrap text-[var(--warning)]">
                      Filial {i.codFilial.trim()}
                    </span>
                  </td>
                  <td className={cn(TD, "tabular text-right")}>{QTD.format(i.qtdComprada)}</td>
                  <td className={cn(TD, "tabular text-right")}>{i.qtdBonificada > 0 ? QTD.format(i.qtdBonificada) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {comVerbaAcima > 0 && (
          <p className="flex items-start gap-1.5 text-[length:var(--fs-apoio)] font-medium text-[var(--warning)]">
            <IconeAviso titulo="Verba maior que o custo" className="mt-0.5" />
            {comVerbaAcima === 1 ? "1 item tem" : `${comVerbaAcima} itens têm`} a verba chegando ao custo ou passando dele: o preço
            novo saiu do custo líquido mínimo de R$ 0,01. Confira a verba antes de adicionar.
          </p>
        )}
        {substituem > 0 && (
          <p className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
            {substituem === 1
              ? "1 deles já está no carrinho: o novo substitui o anterior."
              : `${substituem} deles já estão no carrinho: os novos substituem os anteriores.`}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onVoltar}
            className={cn(FOCO, "h-10 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 font-medium whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]")}
          >
            Voltar à simulação
          </button>
          <button
            ref={adicionar}
            type="button"
            onClick={onAdicionar}
            className={cn(FOCO, "h-10 rounded-[var(--radius-md)] bg-[var(--primary)] px-5 font-semibold whitespace-nowrap text-white shadow-[var(--shadow-card)] hover:brightness-110")}
          >
            <span aria-hidden>🛒</span> Adicionar
          </button>
        </div>
      </div>
    </dialog>
  );
}
