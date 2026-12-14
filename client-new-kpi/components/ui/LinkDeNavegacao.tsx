import Link from "next/link";
import type { ReactNode } from "react";

/**
 * O caminho entre duas telas de uma rotina, no cabeçalho (14/12/2026): o simulador e a lista de
 * pré-pedidos. É navegação, não aparência: botão secundário no azul da casa (contorno e fundo leve,
 * para não competir com o botão primário cheio da tela), da mesma altura dos interruptores do tema
 * e da leitura. A seta diz o sentido: à esquerda volta, à direita vai.
 */
export function LinkDeNavegacao({
  href,
  sentido,
  children,
}: {
  href: string;
  sentido: "voltar" | "ir";
  children: ReactNode;
}) {
  const seta = (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[1.1em]"
    >
      <path d={sentido === "voltar" ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"} />
    </svg>
  );
  return (
    <Link
      href={href}
      className={
        "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] border border-[var(--primary)] bg-[var(--primary-dim)] py-2 font-semibold text-[var(--primary)] transition-colors duration-[var(--dur-fast)] hover:bg-[var(--primary)] hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--primary-ring)] motion-reduce:transition-none " +
        (sentido === "voltar" ? "pr-3.5 pl-2.5" : "pr-2.5 pl-3.5")
      }
    >
      {sentido === "voltar" && seta}
      {children}
      {sentido === "ir" && seta}
    </Link>
  );
}

/** O divisor entre a navegação da rotina e os interruptores de aparência, como o do menu do usuário. */
export function DivisorDoCabecalho() {
  return <span aria-hidden className="mx-1 h-6 w-px bg-[var(--border-strong)]" />;
}
