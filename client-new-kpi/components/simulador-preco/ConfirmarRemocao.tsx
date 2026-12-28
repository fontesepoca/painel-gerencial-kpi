"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { ItemDoCarrinho, TermoAgrupado } from "@/lib/carrinho";

const BOTAO =
  "inline-flex h-[var(--altura-controle)] items-center rounded-[var(--radius-md)] px-4 font-semibold whitespace-nowrap focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none";
const QTD = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });

/** O que sai do carrinho: um item (o ✕), um termo inteiro ou tudo (o "Esvaziar"). */
export type AlvoDaRemocao =
  /** O último item leva junto as condições escritas no termo (`removerItem`, lib/carrinho.ts). */
  | { tipo: "item"; item: ItemDoCarrinho; ultimoDoTermo: boolean }
  | { tipo: "termo"; termo: TermoAgrupado }
  | { tipo: "tudo"; itens: number; termos: number };

const quantos = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

/**
 * A pergunta antes de tirar algo do carrinho (Gabriel, 22/12/2026), a mesma para o ✕, o "Remover termo" e o
 * "Esvaziar". `<dialog>` com `showModal`, como o cancelamento do pré-pedido: o navegador prende o foco, e o Esc
 * vale "Voltar". O foco começa no Voltar, porque remover não tem desfazer: um Enter sem querer não apaga.
 */
export function ConfirmarRemocao({
  alvo,
  onRemover,
  onVoltar,
}: {
  alvo: AlvoDaRemocao;
  onRemover: () => void;
  onVoltar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const voltar = useRef<HTMLButtonElement>(null);
  const idTitulo = useId();
  const idTexto = useId();
  const { titulo, corpo, aviso, acao } = textos(alvo);

  useEffect(() => {
    dialogo.current?.showModal();
    voltar.current?.focus();
  }, []);

  // O `close` devolve o foco ao botão que abriu a pergunta; só desmontar o quadro o perderia.
  const sair = () => {
    dialogo.current?.close();
    onVoltar();
  };

  return (
    <dialog
      ref={dialogo}
      role="alertdialog"
      aria-labelledby={idTitulo}
      aria-describedby={idTexto}
      onCancel={(e) => {
        e.preventDefault();
        sair();
      }}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50"
    >
      <div className="px-5 py-4">
        <h2 id={idTitulo} className="text-[length:var(--fs-base)] font-semibold">
          {titulo}
        </h2>
        <div id={idTexto}>
          {corpo}
          {aviso && <p className="mt-3 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">{aviso}</p>}
        </div>
      </div>
      <footer className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
        <button
          ref={voltar}
          type="button"
          onClick={sair}
          className={cn(BOTAO, "border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--surface-2)]")}
        >
          Voltar
        </button>
        <button type="button" onClick={onRemover} className={cn(BOTAO, "bg-[var(--negative)] text-white hover:brightness-110")}>
          {acao}
        </button>
      </footer>
    </dialog>
  );
}

/** O botão repete o nome de quem abriu a pergunta: "Remover", "Remover termo" ou "Esvaziar". */
function textos(alvo: AlvoDaRemocao): { titulo: string; corpo: ReactNode; aviso: string | null; acao: string } {
  switch (alvo.tipo) {
    case "item": {
      const { item, ultimoDoTermo } = alvo;
      return {
        titulo: "Remover este item do carrinho?",
        corpo: (
          <Corpo
            nome={
              <>
                <span className="tabular">{item.codProd}</span> · {item.descricao}
              </>
            }
            codFilial={item.codFilial}
          >
            {QTD.format(item.qtdComprada)} un.
            {item.qtdBonificada > 0 && ` + ${QTD.format(item.qtdBonificada)} bonificadas`}
          </Corpo>
        ),
        aviso: ultimoDoTermo ? "É o último item deste termo: as condições escritas nele também são apagadas." : null,
        acao: "Remover",
      };
    }
    case "termo": {
      const i0 = alvo.termo.itens[0]!;
      return {
        titulo: "Remover este termo do carrinho?",
        corpo: (
          <Corpo nome={`${i0.fornecedor || "Fornecedor sem nome"} (${i0.codFornec ?? "—"})`} codFilial={i0.codFilial}>
            {quantos(alvo.termo.itens.length, "item", "itens")}
          </Corpo>
        ),
        aviso: "As condições escritas nele também são apagadas.",
        acao: "Remover termo",
      };
    }
    case "tudo":
      return {
        titulo: "Esvaziar o carrinho?",
        corpo: (
          <p className="mt-3 leading-relaxed">
            {alvo.itens === 1 ? "Sai" : "Saem"} <strong>{quantos(alvo.itens, "item", "itens")}</strong> de{" "}
            {quantos(alvo.termos, "termo", "termos")}.
          </p>
        ),
        aviso: "As condições escritas nos termos também são apagadas. Não dá para desfazer.",
        acao: "Esvaziar",
      };
  }
}

/** O nome do que sai e, embaixo, a filial no selo amarelo (o mesmo do carrinho) com a quantidade. */
function Corpo({ nome, codFilial, children }: { nome: ReactNode; codFilial: string; children: ReactNode }) {
  return (
    <>
      <p className="mt-3 leading-relaxed">{nome}</p>
      <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[var(--text-secondary)]">
        <span className="tabular rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-1.5 font-bold whitespace-nowrap text-[var(--warning)]">
          Filial {codFilial.trim()}
        </span>
        <span className="tabular">{children}</span>
      </p>
    </>
  );
}
