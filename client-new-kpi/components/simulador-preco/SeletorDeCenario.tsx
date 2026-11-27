"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";
import { CENARIOS, type IdCenario } from "@/lib/cenariosReforma";
import { MENSAGEM_INDISPONIVEL } from "@/lib/reformaDaLinha";

/**
 * O topo da Reforma, junto dos filtros (spec 2026-11-27-simulador-calculadora-rtc, seção 3, D10
 * e D17): o seletor dos 5 cenários, o selo "Oficial RFB" no 2026 ou a faixa
 * "Estimativa — não usar para tributação" nos outros, o botão "Parâmetros", e a faixa de
 * calculadora indisponível.
 *
 * Trocar de cenário não chama a rede: a grade recalcula na hora com as alíquotas que já vieram.
 */

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";

export function SeletorDeCenario({
  cenario,
  onEscolher,
  onParametros,
  indisponivel,
  mensagem,
  validacao,
}: {
  cenario: IdCenario;
  onEscolher: (id: IdCenario) => void;
  onParametros: () => void;
  /** A calculadora não respondeu (já sem carregar): mostra a faixa. */
  indisponivel: boolean;
  /** A mensagem da API, quando diz mais que a frase padrão. */
  mensagem: string | null;
  /**
   * A falha é da NOSSA validação (HTTP 400 da nossa rota, ex.: filial sem código IBGE): a faixa
   * mostra só a mensagem da API, sem a frase de "calculadora indisponível" — ela não caiu.
   */
  validacao: boolean;
}) {
  const id = useId();
  const oficial = CENARIOS.find((c) => c.id === cenario)?.oficial ?? false;
  const detalhe = mensagem && mensagem.trim() !== "" && mensagem.trim() !== MENSAGEM_INDISPONIVEL ? mensagem.trim() : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label
          htmlFor={id}
          className="text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]"
        >
          Cenário da Reforma
        </label>
        <select
          id={id}
          value={cenario}
          onChange={(e) => onEscolher(e.target.value as IdCenario)}
          className="h-8 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 text-[length:var(--fs-base)] text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]"
        >
          {CENARIOS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.rotulo}
            </option>
          ))}
        </select>

        {/* D17: o oficial tem selo; qualquer outro, a faixa fixa enquanto estiver escolhido. */}
        {oficial ? (
          <span
            className="rounded-[var(--radius-sm)] border border-[var(--positive)] bg-[var(--positive-glow)] px-2 py-0.5 text-[length:var(--fs-apoio)] font-semibold text-[var(--positive)]"
            title="Alíquotas e reduções da calculadora oficial da Receita Federal (CBS e IBS de 2026)."
          >
            Oficial RFB
          </span>
        ) : (
          <span
            role="note"
            className="rounded-[var(--radius-sm)] border border-[var(--warning)] bg-[var(--warning-glow)] px-2 py-0.5 text-[length:var(--fs-apoio)] font-semibold text-[var(--warning)]"
            title="As alíquotas nominais deste cenário são nossas (planilha v3), não da Receita. As reduções vêm da calculadora."
          >
            Estimativa — não usar para tributação
          </span>
        )}

        <button
          type="button"
          onClick={onParametros}
          className={cn(
            "h-8 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3 text-[length:var(--fs-base)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]",
            FOCO,
          )}
        >
          Parâmetros
        </button>
      </div>

      {indisponivel && (
        <p
          role="alert"
          className="rounded-[var(--radius-md)] border border-[var(--negative)] bg-[var(--negative-glow)] px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--negative)]"
        >
          {validacao && detalhe ? (
            detalhe
          ) : (
            <>
              {MENSAGEM_INDISPONIVEL}
              {detalhe && <span className="ml-1 text-[var(--text-secondary)]">({detalhe})</span>}
            </>
          )}
        </p>
      )}
    </div>
  );
}
