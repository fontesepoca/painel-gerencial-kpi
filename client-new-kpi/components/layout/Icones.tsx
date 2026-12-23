import type { ReactNode } from "react";
import type { IconeDeModulo, IconeDeTela } from "@/lib/navegacao";

/**
 * Os ícones da navegação — dos módulos e das telas —, desenhados aqui: são poucos, e uma
 * biblioteca de ícones seria dependência nova para meia dúzia de traços.
 *
 * Grade de 20, traço de 1,6, cor do texto (`currentColor`): quem usa decide a cor e o tamanho.
 * Sem `"use client"` de propósito — a tela inicial é componente de servidor e usa os mesmos.
 */

function Traco({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className={className ?? "size-5"}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export function IconeDoModulo({
  icone,
  className,
}: {
  icone: IconeDeModulo;
  className?: string;
}) {
  switch (icone) {
    case "gerencial":
      // Colunas crescentes sobre a linha de base: resultado ao longo do tempo.
      return (
        <Traco className={className}>
          <path d="M3 16.5h14" />
          <rect x="4.5" y="10" width="2.6" height="6.5" rx="0.6" />
          <rect x="8.7" y="7" width="2.6" height="9.5" rx="0.6" />
          <rect x="12.9" y="3.5" width="2.6" height="13" rx="0.6" />
        </Traco>
      );
    case "vendas":
      // Uma etiqueta de preço: a venda, vista de lado.
      return (
        <Traco className={className}>
          <path d="M3.5 3.5h6.2l7 7a1.4 1.4 0 0 1 0 2l-4.2 4.2a1.4 1.4 0 0 1-2 0l-7-7z" />
          <circle cx="7" cy="7" r="1.1" />
        </Traco>
      );
  }
}

export function IconeDaTela({
  icone,
  className,
}: {
  icone: IconeDeTela;
  className?: string;
}) {
  switch (icone) {
    case "dre":
      // Um demonstrativo: a folha, as linhas de conta com o valor à direita e, embaixo, o
      // traço duplo do contador — o resultado.
      return (
        <Traco className={className}>
          <rect x="3.5" y="2.5" width="13" height="15" rx="1.8" />
          <path d="M6.5 6.5h4.5M13 6.5h0.5" />
          <path d="M6.5 9.5h4.5M13 9.5h0.5" />
          <path d="M6.5 12.6h7" />
          <path d="M6.5 14.6h7" />
        </Traco>
      );
    case "preco":
      // Uma etiqueta de preço com o furo do barbante: o que o simulador entrega é o preço.
      return (
        <Traco className={className}>
          <path d="M10.6 2.8h5.1a1.5 1.5 0 0 1 1.5 1.5v5.1a1.5 1.5 0 0 1-.44 1.06l-6.6 6.6a1.5 1.5 0 0 1-2.12 0l-4.6-4.6a1.5 1.5 0 0 1 0-2.12l6.6-6.6a1.5 1.5 0 0 1 1.06-.44Z" />
          <circle cx="13.6" cy="6.4" r="1.2" />
        </Traco>
      );
    case "dashboard":
      // Um painel, e não uma folha: quatro quadros de tamanhos diferentes, como a tela tem.
      // No maior, o mostrador com o ponteiro (o KPI contra a base); no largo de baixo, a linha
      // de tendência subindo. Colunas ficaram de fora de propósito — são o ícone do módulo, e o
      // dashboard tem de se distinguir dele também.
      return (
        <Traco className={className}>
          <rect x="2.5" y="2.5" width="8" height="8" rx="1.6" />
          <rect x="12.5" y="2.5" width="5" height="3.2" rx="1.1" />
          <rect x="12.5" y="7.3" width="5" height="3.2" rx="1.1" />
          <rect x="2.5" y="12.5" width="15" height="5" rx="1.6" />
          <path d="M4.1 8.3a2.4 2.4 0 0 1 4.8 0" />
          <path d="M6.5 8.3 7.9 6.2" />
          <path d="M4.8 15.9l2.6-1.8 2.4 1 2.8-2.1 2.6.9" />
        </Traco>
      );
    case "rentabilidade":
      // Uma linha de tendência subindo sobre a base, com o ponto da margem na ponta.
      return (
        <Traco className={className}>
          <path d="M3 16.5h14" />
          <path d="M3.5 13l4-4 3 2.5 5.5-6" />
          <circle cx="16" cy="5.5" r="1.1" />
        </Traco>
      );
  }
}
