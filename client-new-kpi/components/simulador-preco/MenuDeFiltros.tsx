"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { CLASSES } from "@/lib/filtroSimulador";
import { foraDoPadrao } from "@/lib/gruposRecolhiveis";
import type { Classe } from "@/types/simulador-preco";

/**
 * O menu "Filtros" (spec 2026-12-02-simulador-menu-de-filtros; Gabriel, 02/12/2026: "compactar um
 * pouco os filtros"). Junta o que decide QUAIS produtos vêm: a Curva ABC e o "Incluir fora de linha",
 * que refazem a consulta. As colunas à vista saíram daqui em 03/12/2026: são do botão do canto da
 * grade (SeletorDeColunas).
 *
 * O botão fica AZUL e mostra quantas opções estão fora do padrão: com o menu fechado, é o que lembra
 * o comprador de que filtrou. Abre para a direita, como o "⋯"; fecha com clique fora ou Esc.
 */
export function MenuDeFiltros({
  classes,
  onClasses,
  foraDeLinha,
  onForaDeLinha,
}: {
  classes: readonly Classe[];
  onClasses: (novas: Classe[]) => void;
  foraDeLinha: boolean;
  onForaDeLinha: (incluir: boolean) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const id = useId();
  const fora = foraDoPadrao(classes, foraDeLinha);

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

  const alternarClasse = (c: Classe) => {
    const marcada = classes.includes(c);
    // Ao menos uma fica marcada: sem nenhuma não haveria o que mostrar, e a API recusaria.
    if (marcada && classes.length === 1) return;
    onClasses(marcada ? classes.filter((x) => x !== c) : CLASSES.filter((x) => x === c || classes.includes(x)));
  };

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-controls={id}
        title={
          fora > 0
            ? `Filtros: ${fora} ${fora === 1 ? "opção fora do padrão" : "opções fora do padrão"} (Curva ABC, fora de linha)`
            : "Filtros: Curva ABC e fora de linha"
        }
        // O "EXIBIÇÃO" DO DRE (MenuDeExibicao.tsx; Gabriel, 04/12/2026: o cabeçalho no padrão do DRE):
        // o mesmo botão pequeno, a borda azul só com o menu aberto, e o que está fora do padrão contado
        // no selo redondo — sem pintar o botão inteiro de azul, como era.
        className={cn(
          "flex shrink-0 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5 whitespace-nowrap",
          "text-[length:var(--fs-apoio)] font-medium",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
          aberto
            ? "border-[var(--primary)] text-[var(--text-primary)]"
            : "border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
        )}
      >
        <IconeFiltros className="size-4" />
        Filtros
        {fora > 0 && (
          <span className="tabular grid min-w-[1.4em] place-items-center rounded-full bg-[var(--primary)] px-1 text-[length:var(--fs-rotulo)] font-semibold text-[var(--surface-1)]">
            {fora}
          </span>
        )}
      </button>
      {aberto && (
        <div
          id={id}
          role="group"
          aria-label="Filtros"
          className="absolute top-full left-0 z-30 mt-1 w-72 max-w-[90vw] rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-3 shadow-[var(--shadow-float)]"
        >
          <p className={TITULO}>Filtrar a consulta</p>
          <div className="mt-2 flex items-center justify-between gap-3">
            <span
              className="text-[var(--text-secondary)]"
              title="Curva ABC de giro de estoque (CLASSEVENDA). Ao menos uma fica marcada."
            >
              Curva ABC
            </span>
            {/* CAIXAS DE MARCAR, no padrão das do painel de colunas (Gabriel, 03/12/2026: "padronizado
                como os filtros de checkbox"): antes eram botões A/B/C que acendiam. A última marcada
                fica desligada — ao menos uma classe fica. */}
            <div role="group" aria-label="Curva ABC" className="flex gap-1">
              {CLASSES.map((c) => {
                const marcada = classes.includes(c);
                const ultima = marcada && classes.length === 1;
                return (
                  <label
                    key={c}
                    title={ultima ? "Ao menos uma classe fica marcada" : marcada ? `Tirar a classe ${c}` : `Incluir a classe ${c}`}
                    className={cn(
                      "flex items-center gap-1.5 rounded-[var(--radius-sm)] px-1.5 py-0.5 font-medium text-[var(--text-secondary)]",
                      ultima ? "cursor-not-allowed" : "cursor-pointer hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={marcada}
                      disabled={ultima}
                      onChange={() => alternarClasse(c)}
                      className="size-4 shrink-0 accent-[var(--primary)] disabled:cursor-not-allowed"
                    />
                    {c}
                  </label>
                );
              })}
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-[var(--text-secondary)]" title="Produtos fora de linha: PCPRODUT.OBS2 = 'FL' ou PCPRODFILIAL.FORALINHA diferente de 'N'.">
              Incluir fora de linha
            </span>
            <Interruptor ligado={foraDeLinha} rotulo="Incluir fora de linha" onAlternar={() => onForaDeLinha(!foraDeLinha)} />
          </div>

        </div>
      )}
    </div>
  );
}

const TITULO = "text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]";

/** O switch do "Incluir fora de linha": o mesmo desenho do "Modo auditoria" do quadro. */
function Interruptor({ ligado, rotulo, onAlternar }: { ligado: boolean; rotulo: string; onAlternar: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      aria-label={rotulo}
      onClick={onAlternar}
      className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]"
    >
      <span
        aria-hidden
        className="relative block h-5 w-9 rounded-full transition-colors duration-[var(--dur-fast)]"
        style={{ background: ligado ? "var(--primary)" : "var(--surface-4)" }}
      >
        <span
          className="absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.35)] transition-transform duration-[var(--dur-fast)] motion-reduce:transition-none"
          style={{ transform: ligado ? "translateX(1rem)" : "translateX(0)" }}
        />
      </span>
    </button>
  );
}

/** Três linhas da maior para a menor (traço de 1,6 na grade de 20, como os ícones da barra). */
const IconeFiltros = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden className={className}>
    <path d="M3 5.5h14M5.5 10h9M8 14.5h4" />
  </svg>
);
