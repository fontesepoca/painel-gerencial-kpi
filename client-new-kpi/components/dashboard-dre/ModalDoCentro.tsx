"use client";

import { useEffect, useRef } from "react";
import { ComparacaoDoCentro } from "./ComparacaoDoCentro";
import { caminhoDoCentro } from "@/lib/dashboardDre/foco";
import { paraBr } from "@/lib/periodos";
import type { FiltrosDoDashboard } from "@/lib/dashboardDre/filtros";
import type { DetalheDisponivel } from "@/types/dre-gerencial";

/** O centro aberto no modal: o que a linha da tabela de Centros sabe dele. */
export interface CentroAberto {
  chave: string;
  descricao: string;
  detalhe: DetalheDisponivel;
}

/**
 * O que mudou dentro de um centro, num diálogo (08/12/2026 — antes abria sob a linha, e uma lista
 * de 80 contas empurrava o resto da tabela para longe).
 *
 * **O mesmo modal do detalhamento do DRE**, de propósito: `<dialog>` nativo com a classe
 * `dialogo-detalhe` (foco preso, `Esc`, top layer), título e período no cabeçalho, e os botões
 * com a mesma moldura — "Abrir em nova aba" e "Fechar". `Esc` fecha; clique no fundo NÃO, pelo
 * mesmo motivo de lá: é fácil de dar sem querer percorrendo a lista.
 *
 * "Abrir em nova aba" leva à tela do centro (`/dashboard-dre/centros/<chave>`). A aba nova tem
 * memória própria e pede de novo os dois detalhamentos — segundos, não a apuração inteira.
 */
export function ModalDoCentro({
  centro,
  filtros,
  query,
  onFechar,
}: {
  centro: CentroAberto | null;
  filtros: FiltrosDoDashboard;
  /** A query atual do dashboard, que a tela nova herda. */
  query: string;
  onFechar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const aberto = centro !== null;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="titulo-centro"
      onCancel={(e) => {
        e.preventDefault();
        onFechar();
      }}
      className="dialogo-detalhe"
    >
      {centro && (
        <div className="flex min-h-0 flex-1 flex-col">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
            <div className="min-w-0">
              <p className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
                O que mudou no centro de custo
              </p>
              <h2
                id="titulo-centro"
                className="truncate text-[length:var(--fs-titulo)] font-semibold text-[var(--text-primary)]"
              >
                {centro.descricao}
              </h2>
              <p className="mt-1 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                {paraBr(filtros.inicio)} a {paraBr(filtros.fim)} contra{" "}
                {paraBr(filtros.baseInicio)} a {paraBr(filtros.baseFim)}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <a
                href={caminhoDoCentro(query, centro)}
                target="_blank"
                rel="noopener"
                title="Abre esta comparação numa tela própria, numa aba nova. Esta aba continua como está."
                className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 py-2 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
              >
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-[1.15em] shrink-0"
                >
                  <path d="M14 4h6v6" />
                  <path d="M20 4 12 12" />
                  <path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
                </svg>
                Abrir em nova aba
              </a>
              <button
                type="button"
                onClick={onFechar}
                aria-label="Fechar a comparação do centro"
                className="rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 py-2 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
              >
                Fechar
              </button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
            <ComparacaoDoCentro
              filtros={filtros}
              chave={centro.chave}
              detalhe={centro.detalhe}
            />
          </div>
        </div>
      )}
    </dialog>
  );
}
