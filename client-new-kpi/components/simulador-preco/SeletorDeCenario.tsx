"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";
import { CENARIOS, type IdCenario } from "@/lib/cenariosReforma";
import { MENSAGEM_INDISPONIVEL } from "@/lib/reformaDaLinha";
import { SeloDoCenario } from "@/components/simulador-preco/SeloDoCenario";

/**
 * O topo da Reforma, junto dos filtros (spec 2026-11-27-simulador-calculadora-rtc, seção 3, D10
 * e D17): o seletor dos 5 cenários, o selo do cenário ("Oficial RFB" no 2026, "Referência TCU"
 * no 2027, "Estimativa" nos outros — `SeloDoCenario`), o botão "Parâmetros", e a faixa de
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
  const natureza = CENARIOS.find((c) => c.id === cenario)?.natureza ?? "estimativa";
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

        {/* D17: o selo do cenário escolhido, sempre visível enquanto ele estiver escolhido. */}
        <SeloDoCenario natureza={natureza} />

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
