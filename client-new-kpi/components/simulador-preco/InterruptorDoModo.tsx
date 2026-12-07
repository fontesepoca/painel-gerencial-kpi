"use client";

import type { ModoDoSimulador } from "@/lib/modoCompra";

/**
 * O interruptor SIMULAÇÃO × COMPRA (spec 2026-12-03-simulador-modo-compra-design; Gabriel,
 * 03/12/2026), à esquerda do interruptor de tema. O MESMO desenho do tema (`ControlesDeExibicao`):
 * botão com trilho e bolinha, `role="switch"`. O olho é a Simulação (o padrão: só olhar e simular);
 * o carrinho é a Compra. Ligado = Compra.
 */
export function InterruptorDoModo({ modo, onMudar }: { modo: ModoDoSimulador; onMudar: (modo: ModoDoSimulador) => void }) {
  const compra = modo === "compra";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={compra}
      aria-label="Modo compra"
      onClick={() => onMudar(compra ? "simulacao" : "compra")}
      title={
        compra
          ? "Modo compra: as mesmas edições da simulação, com o carrinho. Clique para voltar ao modo simulação"
          : "Modo simulação: simular e salvar. Clique para ir ao modo compra (carrinho)"
      }
      className="nao-imprime flex shrink-0 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--text-secondary)] transition-colors duration-[var(--dur-fast)] hover:text-[var(--text-primary)]"
    >
      <span aria-hidden className={compra ? "text-[var(--primary)]" : "text-[var(--text-primary)]"}>
        {compra ? <Carrinho /> : <Olho />}
      </span>
      <span
        aria-hidden
        className="relative h-5 w-9 shrink-0 rounded-full transition-colors duration-[var(--dur-fast)]"
        style={{ background: compra ? "var(--primary)" : "var(--surface-4)" }}
      >
        <span
          className="absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.35)] transition-transform duration-[var(--dur-fast)] motion-reduce:transition-none"
          style={{ transform: compra ? "translateX(1rem)" : "translateX(0)" }}
        />
      </span>
      <span className={compra ? "font-semibold whitespace-nowrap text-[var(--primary)]" : "whitespace-nowrap"}>
        {compra ? "Modo compra" : "Modo simulação"}
      </span>
    </button>
  );
}

function Olho() {
  return (
    <svg viewBox="0 0 24 24" className="size-[1.15em]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function Carrinho() {
  return (
    <svg viewBox="0 0 24 24" className="size-[1.15em]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="20" r="1.5" />
      <circle cx="18" cy="20" r="1.5" />
      <path d="M2 3h3l2.6 11.4a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L22 7H6.2" />
    </svg>
  );
}
