"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { Escolha } from "@/lib/rentabilidade/colunasDoComparativo";
import { alternarMetrica, metricasForaDoPadrao, metricasVisiveis } from "@/lib/rentabilidade/tabelaDaGrade";
import { ContagemDeAlteracoes } from "@/components/ui/ContagemDeAlteracoes";
import type { ColunaRentabilidade } from "@/types/rentabilidade";

/**
 * O botão Colunas da comparação de períodos (ESPECIFICACAO_COMPARATIVO §5.2), no desenho e no
 * comportamento do menu Exibição da DRE: clique fora e `Esc` fecham, e marcar não fecha — quem abre
 * para trocar uma coluna costuma trocar duas, e a grade atrás já mostra o efeito.
 *
 * Lista todas as métricas que a API mandou. Marcar não consulta o banco. Ao menos uma fica: a
 * última marcada não se desmarca, e o `title` diz por quê. `espera` é o motivo de ele estar desligado,
 * enquanto as linhas chegam.
 */
export function MenuDeColunas({
  metricas,
  escolha,
  onMudar,
  espera,
}: {
  metricas: readonly ColunaRentabilidade[];
  /** As chaves marcadas; `null` = as do padrão. */
  escolha: Escolha;
  onMudar: (escolha: Escolha) => void;
  espera: string | null;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    // Na captura, e parando ali: com a grade em tela cheia, o mesmo `Esc` sairia dela também.
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setAberto(false);
    };
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc, true);
    };
  }, [aberto]);

  const visiveis = metricasVisiveis(metricas, escolha);
  const fora = metricasForaDoPadrao(metricas, escolha);

  return (
    <div ref={caixa} className="relative shrink-0">
      <button
        type="button"
        onClick={espera ? undefined : () => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-haspopup="true"
        aria-disabled={espera !== null}
        title={espera ?? "Escolher as colunas da comparação"}
        className={cn(
          "flex items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5",
          "text-[length:var(--fs-apoio)] font-medium",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
          espera
            ? "cursor-not-allowed border-[var(--border)] text-[var(--text-muted)]"
            : aberto
              ? "cursor-pointer border-[var(--primary)] text-[var(--text-primary)]"
              : "cursor-pointer border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
        )}
      >
        <IconeColunas />
        Colunas
        <ContagemDeAlteracoes numero={fora} singular="coluna alterada" plural="colunas alteradas" />
      </button>

      {aberto && (
        <div
          role="group"
          aria-label="Colunas da comparação"
          className={cn(
            "absolute top-full right-0 z-30 mt-1 flex max-h-[min(26rem,60vh)] w-max max-w-[90vw] min-w-[13rem] flex-col",
            "rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] shadow-[var(--shadow-float)]",
            // Na tela estreita a barra quebra em linhas e o botão vai para a esquerda: preso a ele, o
            // menu abriria para fora da tela. Ali ele fica no canto de baixo.
            "max-lg:fixed max-lg:top-auto max-lg:right-3 max-lg:bottom-3 max-lg:mt-0",
          )}
        >
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {metricas.map((m) => {
              const marcada = visiveis.includes(m.chave);
              const unica = marcada && visiveis.length === 1;
              return (
                <label
                  key={m.chave}
                  title={unica ? "Ao menos uma coluna fica na grade." : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-1 whitespace-nowrap",
                    unica ? "cursor-not-allowed" : "cursor-pointer hover:bg-[var(--surface-3)]",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={marcada}
                    disabled={unica}
                    onChange={(e) => onMudar(alternarMetrica(metricas, escolha, m.chave, e.target.checked))}
                    className="size-4 shrink-0 accent-[var(--primary)] disabled:opacity-50"
                  />
                  <span className="text-[length:var(--fs-apoio)] text-[var(--text-primary)]">{m.rotulo}</span>
                </label>
              );
            })}
          </div>
          <div className="shrink-0 border-t border-[var(--border)] p-1.5">
            {/* `aria-disabled`: ele se apaga no próprio clique, e um botão `disabled` perderia o foco. */}
            <button
              type="button"
              aria-disabled={fora === 0}
              onClick={fora === 0 ? undefined : () => onMudar(null)}
              className={cn(
                "w-full rounded-[var(--radius-sm)] px-2.5 py-1 text-left text-[length:var(--fs-apoio)] font-medium",
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]",
                fora === 0
                  ? "cursor-not-allowed text-[var(--text-muted)]"
                  : "cursor-pointer text-[var(--primary)] hover:bg-[var(--surface-3)]",
              )}
            >
              Restaurar padrão
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Três colunas de uma tabela, em traço. */
function IconeColunas() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 shrink-0"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16M15 4v16" />
    </svg>
  );
}
