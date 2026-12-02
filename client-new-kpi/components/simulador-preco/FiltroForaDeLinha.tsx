"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";
import { ROTULO, SelectComSeta } from "@/components/simulador-preco/FiltrosSimulador";

/**
 * O filtro "Fora de linha" (spec 2026-12-02-simulador-fora-de-linha; Gabriel, 02/12/2026), logo
 * depois do Giro e no mesmo desenho: rótulo em cima, campo de lista embaixo. "Não" (padrão) mostra
 * só os produtos em linha; "Sim" traz também os fora de linha — no cadastro (OBS2 = FL) ou na
 * filial (PCPRODFILIAL). Vale na hora, como o Giro: vai ao Oracle no mesmo pedido da página.
 */
export function FiltroForaDeLinha({ incluir, onMudar }: { incluir: boolean; onMudar: (incluir: boolean) => void }) {
  const id = useId();
  const dica = "Produtos fora de linha no cadastro (OBS2 = FL) ou na filial. Não: só os em linha. Sim: todos.";
  return (
    // A largura acompanha o rótulo: "INCL. FORA LINHA" (Gabriel, 02/12/2026) não cabe nos 8rem do Giro.
    <div className="flex w-max min-w-[8rem] flex-col gap-2">
      <label htmlFor={id} title={dica} className={cn(ROTULO, "cursor-help")}>
        Incl. fora linha
        <span className="sr-only">. {dica}</span>
      </label>
      <SelectComSeta id={id} value={incluir ? "S" : "N"} title={dica} onChange={(e) => onMudar(e.target.value === "S")}>
        <option value="N">Não</option>
        <option value="S">Sim</option>
      </SelectComSeta>
    </div>
  );
}
