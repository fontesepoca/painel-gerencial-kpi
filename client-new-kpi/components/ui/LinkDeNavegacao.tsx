import Link from "next/link";
import type { MouseEventHandler, ReactNode } from "react";

/**
 * O caminho entre duas telas de uma rotina, no cartão dos filtros: o simulador e a lista de pré-pedidos.
 * Até 22/12/2026 ficava na barra do topo, que passou a ter só o que vale para o app inteiro (Gabriel).
 * É navegação, não ação: botão secundário no azul da casa (contorno e fundo leve, para não competir
 * com o botão primário cheio da tela). A seta diz o sentido: à esquerda volta, à direita vai.
 *
 * Em uma linha, tem a altura dos campos. `emDuasLinhas` (o texto vem com `<br />`): letra de apoio e a
 * altura do Consultar do simulador (rótulo + espaço + controle).
 */
export function LinkDeNavegacao({
  href,
  sentido,
  emDuasLinhas = false,
  onClick,
  children,
}: {
  href: string;
  sentido: "voltar" | "ir";
  emDuasLinhas?: boolean;
  /** Para quem precisa fazer algo antes de ir (o Voltar das telas de impressão fecha a aba). */
  onClick?: MouseEventHandler<HTMLAnchorElement>;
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
      onClick={onClick}
      className={
        "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] border border-[var(--primary)] bg-[var(--primary-dim)] font-semibold text-[var(--primary)] transition-colors duration-[var(--dur-fast)] hover:bg-[var(--primary)] hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--primary-ring)] motion-reduce:transition-none " +
        (emDuasLinhas
          ? "h-[var(--altura-controle)] text-[length:var(--fs-apoio)] leading-[1.3] sm:h-[calc(var(--altura-controle)+1.75rem)] "
          : "h-[var(--altura-controle)] text-[length:var(--fs-base)] ") +
        // Do lado da seta, menos folga: ela já traz um vazio. Em duas linhas, a folga dos campos do simulador.
        (emDuasLinhas
          ? sentido === "voltar" ? "pr-2 pl-1" : "pr-1 pl-2"
          : sentido === "voltar" ? "pr-3.5 pl-2.5" : "pr-2.5 pl-3.5")
      }
    >
      {sentido === "voltar" && seta}
      {children}
      {sentido === "ir" && seta}
    </Link>
  );
}
