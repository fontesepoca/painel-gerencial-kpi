"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

const FOCO = "focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none";
const ITEM = cn(
  "flex w-full flex-col items-start rounded-[var(--radius-md)] px-2.5 py-2 text-left",
  "hover:bg-[var(--surface-3)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
  FOCO,
);

/**
 * O "Imprimir ▾" do pré-pedido selecionado na consulta (spec 2026-12-17-simulador-imprimir-pre-pedido).
 * "Pré-pedido" abre a folha da 9815 numa aba nova, que imprime sozinha. "Termo de negociação" fica
 * desligado até a spec do termo gravado com o pré-pedido. Fecha com clique fora e com Esc, como o "⋯"
 * da barra do simulador. Abre PARA CIMA: o cartão dos itens fica no pé da tela, e com 1 item não sobra
 * espaço embaixo (revisão final, 17/12/2026); em cima está a lista, que sempre tem altura.
 */
export function MenuImprimirPrePedido({ numero }: { numero: number }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        title={`Imprimir o pré-pedido ${numero}`}
        className={cn(
          "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 font-semibold whitespace-nowrap text-[var(--text-primary)]",
          aberto ? "bg-[var(--surface-3)]" : "hover:bg-[var(--surface-2)]",
          FOCO,
        )}
      >
        Imprimir
        <span aria-hidden="true" className="text-[length:var(--fs-apoio)]">
          ▾
        </span>
      </button>
      {aberto && (
        <div
          role="menu"
          className="absolute bottom-full right-0 z-30 mb-1 w-72 max-w-[90vw] rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-1.5 shadow-[var(--shadow-float)]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              window.open(`/simulador-preco/pre-pedidos/imprimir?numero=${numero}`, "_blank", "noopener");
            }}
            className={ITEM}
          >
            <span className="font-medium">Pré-pedido</span>
            <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">A folha da 9815, numa aba nova</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled
            title="Em breve: o termo será gravado junto com o pré-pedido (spec própria, ainda a escrever)"
            className={ITEM}
          >
            <span className="font-medium">Termo de negociação</span>
            <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">Em breve</span>
          </button>
        </div>
      )}
    </div>
  );
}
