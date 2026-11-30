import { cn } from "@/lib/cn";
import type { NaturezaDoCenario } from "@/lib/cenariosReforma";

/**
 * O selo do cenário da Reforma (D17, spec 2026-11-27-simulador-calculadora-rtc, seção 3). Um só
 * componente para o topo, o quadro do produto e o quadro de parâmetros:
 * - "oficial" (2026): verde, "Oficial RFB" — alíquotas da calculadora da Receita;
 * - "referencia" (2027): azul, "Referência TCU — aguarda resolução do Senado" — o TCU calculou
 *   11,3% (Acórdão 2933/2026) e a CBS de 2027 fica em 11,2%; falta o Senado fixar (Gabriel,
 *   30/11/2026);
 * - "estimativa" (os outros): âmbar, "Estimativa — não usar para tributação".
 */

export const TEXTO_DO_SELO: Readonly<Record<NaturezaDoCenario, string>> = {
  oficial: "Oficial RFB",
  referencia: "Referência TCU — aguarda resolução do Senado",
  estimativa: "Estimativa — não usar para tributação",
};

const DICA: Readonly<Record<NaturezaDoCenario, string>> = {
  oficial: "Alíquotas e reduções da calculadora oficial da Receita Federal (CBS e IBS de 2026).",
  referencia:
    "CBS de referência de 2027 calculada pelo TCU (11,3%, Acórdão 2933/2026); em 2027 é cobrada com 0,1 ponto a menos (11,2%). O Senado ainda precisa fixá-la por resolução. As reduções vêm da calculadora.",
  estimativa: "As alíquotas nominais deste cenário são nossas (planilha v3), não da Receita. As reduções vêm da calculadora.",
};

const COR: Readonly<Record<NaturezaDoCenario, string>> = {
  oficial: "border-[var(--positive)] bg-[var(--positive-glow)] text-[var(--positive)]",
  referencia: "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--primary)]",
  estimativa: "border-[var(--warning)] bg-[var(--warning-glow)] text-[var(--warning)]",
};

/** O texto curto, para a tabela de parâmetros (o completo fica na dica): não alarga a tabela. */
const TEXTO_CURTO: Readonly<Record<NaturezaDoCenario, string>> = {
  oficial: "Oficial RFB",
  referencia: "Aguardando Senado",
  estimativa: "Estimativa",
};

export function SeloDoCenario({
  natureza,
  compacto = false,
  curto = false,
  className,
}: {
  natureza: NaturezaDoCenario;
  compacto?: boolean;
  /** Para quem precisa encaixar o selo num lugar (ex.: a coluna do botão "Parâmetros"). */
  className?: string;
  /** Texto curto: na tabela de parâmetros, que não pode ganhar barra de rolagem. */
  curto?: boolean;
}) {
  return (
    <span
      role={natureza === "oficial" ? undefined : "note"}
      title={curto ? `${TEXTO_DO_SELO[natureza]}. ${DICA[natureza]}` : DICA[natureza]}
      className={cn(
        "rounded-[var(--radius-sm)] border py-0.5 text-[length:var(--fs-apoio)] font-semibold",
        compacto || curto ? "px-1.5" : "px-2",
        COR[natureza],
        className,
      )}
    >
      {curto ? TEXTO_CURTO[natureza] : TEXTO_DO_SELO[natureza]}
    </span>
  );
}
