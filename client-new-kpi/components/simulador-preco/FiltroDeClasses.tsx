"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { CLASSES } from "@/lib/filtroSimulador";
import { CAMPO, ROTULO, Seta } from "@/components/simulador-preco/FiltrosSimulador";
import type { Classe } from "@/types/simulador-preco";

/**
 * O filtro por classe de giro de estoque (Gabriel, 24/11/2026): A, B e C, que podem ser marcadas
 * juntas. Vai ao Oracle no mesmo pedido da página. As três marcadas = sem filtro.
 *
 * <b>Uma lista suspensa, como o seletor "Filial" do DRE (Gabriel, 30/11/2026: tudo numa linha à
 * esquerda)</b>: o campo de 8rem mostra o resumo ("Todas" ou as letras, "A, C") e abre um painel
 * com a ação rápida "Todas" e uma linha por classe. Fecha com clique fora ou Esc — a cópia do
 * `SeletorFiliais` de `components/dre-gerencial/FiltrosDre.tsx`.
 *
 * <b>Ao menos uma fica marcada</b>: desmarcar a última não deixaria nada para mostrar, e a API
 * recusaria. Por isso a última marcada fica desabilitada, e não há a ação rápida "Nenhuma".
 * Só aparece com uma consulta na tela (a página decide).
 */
export function FiltroDeClasses({
  marcadas,
  onMudar,
}: {
  marcadas: readonly Classe[];
  onMudar: (novas: Classe[]) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const id = useId();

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

  // A ordem é sempre A, B, C — não a dos cliques —, como o resumo das filiais no DRE.
  const ordenadas = CLASSES.filter((c) => marcadas.includes(c));
  const todas = ordenadas.length === CLASSES.length;
  const resumo = todas ? "Todas" : ordenadas.join(", ");
  const dicaDoCampo = todas
    ? "Classe de giro de estoque: todas (A, B e C)"
    : `Classe de giro de estoque: só ${ordenadas.join(", ")}`;

  return (
    <div ref={caixa} className="relative flex w-[8rem] flex-col gap-2">
      {/* "Giro", e não "CLASSE GIRO EST." (Gabriel, 30/11/2026: compactar); o nome inteiro, na dica. */}
      <label htmlFor={id} title="Classe de giro de estoque (A, B e C)" className={cn(ROTULO, "cursor-help")}>
        Giro
        <span className="sr-only">. Classe de giro de estoque (A, B e C)</span>
      </label>
      <button
        id={id}
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        title={dicaDoCampo}
        className={cn(CAMPO, "flex items-center justify-between text-left")}
      >
        <span className="truncate">{resumo}</span>
        <Seta className={cn("ml-2", aberto && "rotate-180")} />
      </button>

      {aberto && (
        <div className="absolute top-full left-0 z-30 mt-1 w-56 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2 shadow-[var(--shadow-float)]">
          <div className="mb-2 flex gap-2 border-b border-[var(--border)] pb-2">
            <button
              type="button"
              onClick={() => onMudar([...CLASSES])}
              title="Mostra os produtos das três classes de giro"
              className="rounded-[var(--radius-sm)] px-2 py-1.5 text-[length:var(--fs-apoio)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]"
            >
              Todas
            </button>
          </div>

          {CLASSES.map((classe) => {
            const marcada = marcadas.includes(classe);
            const ultima = marcada && marcadas.length === 1;
            // A dica no padrão do DRE: `title` na linha e a mesma frase em `sr-only`.
            const dica = ultima
              ? "Ao menos uma classe fica marcada"
              : marcada
                ? `Esconde os produtos da classe ${classe} de giro de estoque`
                : `Mostra também os produtos da classe ${classe} de giro de estoque`;
            return (
              <label
                key={classe}
                title={dica}
                className={cn(
                  "flex items-center gap-3 rounded-[var(--radius-sm)] px-2 py-[var(--celula-y)] text-[length:var(--fs-base)] hover:bg-[var(--surface-3)]",
                  ultima ? "cursor-not-allowed" : "cursor-pointer",
                )}
              >
                <input
                  type="checkbox"
                  checked={marcada}
                  disabled={ultima}
                  onChange={(e) =>
                    onMudar(
                      e.target.checked
                        ? CLASSES.filter((c) => c === classe || marcadas.includes(c))
                        : marcadas.filter((c) => c !== classe),
                    )
                  }
                  className="size-4 accent-[var(--primary)]"
                />
                <span className="flex-1">Classe {classe}</span>
                <span className="sr-only">. {dica}</span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
