"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { CLASSES } from "@/lib/filtroSimulador";
import { COLUNAS_OPCIONAIS, foraDoPadrao, type ColunaOpcional } from "@/lib/gruposRecolhiveis";
import type { Classe } from "@/types/simulador-preco";

/**
 * O menu "Filtros" (spec 2026-12-02-simulador-menu-de-filtros; Gabriel, 02/12/2026: "compactar um
 * pouco os filtros"). Junta o que saiu da linha — o Giro e o "Incluir fora de linha", que refazem a
 * consulta — e as colunas opcionais da grade (Classe Trib, CST e NCM), que só escondem ou mostram.
 *
 * O botão fica AZUL e mostra quantas opções estão fora do padrão: com o menu fechado, é o que lembra
 * o comprador de que filtrou. Abre para a direita, como o "⋯"; fecha com clique fora ou Esc.
 */
export function MenuDeFiltros({
  classes,
  onClasses,
  foraDeLinha,
  onForaDeLinha,
  ocultas,
  onOcultas,
}: {
  classes: readonly Classe[];
  onClasses: (novas: Classe[]) => void;
  foraDeLinha: boolean;
  onForaDeLinha: (incluir: boolean) => void;
  ocultas: ReadonlySet<ColunaOpcional>;
  onOcultas: (novas: ReadonlySet<ColunaOpcional>) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const id = useId();
  const fora = foraDoPadrao(classes, foraDeLinha, ocultas);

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
  const alternarColuna = (c: ColunaOpcional) => {
    const novas = new Set(ocultas);
    if (novas.has(c)) novas.delete(c);
    else novas.add(c);
    onOcultas(novas);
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
            ? `Filtros: ${fora} ${fora === 1 ? "opção fora do padrão" : "opções fora do padrão"} (giro, fora de linha, colunas)`
            : "Filtros: giro, fora de linha e colunas da grade"
        }
        className={cn(
          "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] border px-3 font-medium whitespace-nowrap",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]",
          fora > 0
            ? "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--primary)] hover:bg-[var(--primary-glow)]"
            : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]",
          aberto && fora === 0 && "border-[var(--primary)] text-[var(--text-primary)]",
        )}
      >
        <IconeFiltros className="size-4" />
        Filtros
        {fora > 0 && (
          <span className="tabular rounded-full bg-[var(--primary)] px-1.5 text-[length:var(--fs-apoio)] text-white">{fora}</span>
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
              title="Classe de giro de estoque (CLASSEVENDA). Ao menos uma fica marcada."
            >
              Giro
            </span>
            <div role="group" aria-label="Classes de giro" className="flex gap-1">
              {CLASSES.map((c) => {
                const marcada = classes.includes(c);
                const ultima = marcada && classes.length === 1;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={marcada}
                    disabled={ultima}
                    onClick={() => alternarClasse(c)}
                    title={ultima ? "Ao menos uma classe fica marcada" : marcada ? `Tirar a classe ${c}` : `Incluir a classe ${c}`}
                    className={cn(
                      "grid size-8 place-items-center rounded-[var(--radius-md)] border font-semibold",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] disabled:cursor-not-allowed",
                      marcada
                        ? "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--primary)]"
                        : "border-[var(--border-strong)] text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    {c}
                  </button>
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

          <div className="my-3 border-t border-[var(--border)]" />

          <p className={TITULO}>Colunas da grade</p>
          <div className="mt-1 flex flex-col">
            {COLUNAS_OPCIONAIS.map((c) => (
              <label
                key={c.id}
                className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-md)] px-1 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]"
              >
                <input
                  type="checkbox"
                  checked={!ocultas.has(c.id)}
                  onChange={() => alternarColuna(c.id)}
                  className="size-4 accent-[var(--primary)]"
                />
                Exibir {c.rotulo}
                {c.id === "ncm" && <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">· e a tributação</span>}
              </label>
            ))}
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
