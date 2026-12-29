"use client";

import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";

/**
 * Um modal que edita um RASCUNHO e só grava no Aplicar — nasceu para os filtros da
 * Rentabilidade (tarefa 20c, 22/12/2026: "Vamos trabalhar com modais no lugar de expandir
 * filtros"). Quem chama guarda o rascunho; aqui ficam a moldura e as saídas.
 *
 * `<dialog>` nativo com `showModal()`, como os modais da DRE: foco preso, `Esc` e leitura como
 * diálogo vêm do navegador. **Cabeçalho e rodapé fixos, só o corpo rola** — numa lista de 37
 * dimensões, o Aplicar não pode sumir para o fim dela.
 *
 * - **Aplicar** grava (`onAplicar`); **Cancelar**, o × e o `Esc` descartam (`onCancelar`).
 * - **Com `rodape` próprio não há rascunho a aplicar**: o rodapé é o de quem chama, e o × e o `Esc` só fecham.
 * - **Clique no fundo não fecha**, como no detalhamento da DRE: um clique fora dado sem querer
 *   jogaria fora o que a pessoa marcou. Restam as saídas deliberadas.
 * - Ao abrir, o foco vai a `focoInicial` (senão o navegador o dá ao primeiro controle, que é o
 *   ×); ao fechar, volta a `devolverFocoA` — o campo que abriu o modal. O navegador já faria isso
 *   quando o clique deu foco ao campo, mas no Safari o clique não dá.
 */
export function ModalDeEdicao({
  aberto,
  titulo,
  icone,
  largura,
  barra,
  focoInicial,
  devolverFocoA,
  onCancelar,
  onAplicar,
  rodape,
  altura,
  children,
}: {
  aberto: boolean;
  titulo: string;
  /** Um desenho antes do título, só para a vista. */
  icone?: React.ReactNode;
  /** A largura do modal, em CSS (ele nunca passa de 95% da janela). Em função de `--fs-base`, ela acompanha a leitura ampliada. */
  largura: string;
  /** O que fica fixo entre o cabeçalho e o corpo (a busca, por exemplo). */
  barra?: React.ReactNode;
  focoInicial?: React.RefObject<HTMLElement | null>;
  devolverFocoA: React.RefObject<HTMLElement | null>;
  onCancelar: () => void;
  onAplicar?: () => void;
  /** No lugar do Cancelar e do Aplicar. */
  rodape?: React.ReactNode;
  /**
   * Para aproveitar quase a janela toda, com cabeçalho e rodapé mais baixos. `fixa`: o conteúdo muda de tamanho a cada passo, e a altura não
   * pula. `justa`: a altura do conteúdo, para a lista comprida rolar o menos possível.
   */
  altura?: "fixa" | "justa";
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberto && !dialogo.open) {
      dialogo.showModal();
      focoInicial?.current?.focus();
    }
    if (!aberto && dialogo.open) {
      dialogo.close();
      devolverFocoA.current?.focus();
    }
  }, [aberto, focoInicial, devolverFocoA]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        onCancelar();
      }}
      className={cn("dialogo-de-edicao", altura && `altura-${altura}`)}
      style={{ "--largura-do-modal": largura } as React.CSSProperties}
    >
      {aberto && (
        <>
          <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
            <div className="flex min-w-0 items-center gap-3">
              {icone}
              <h2 id={idTitulo} className="text-[length:var(--fs-titulo)] font-semibold text-[var(--text-primary)]">
                {titulo}
              </h2>
            </div>
            <button
              type="button"
              onClick={onCancelar}
              aria-label={rodape ? "Fechar" : "Fechar sem aplicar"}
              title={rodape ? "Fechar" : "Fechar sem aplicar"}
              className="grid size-[var(--altura-controle)] shrink-0 place-items-center rounded-[var(--radius-md)] border border-[var(--border-strong)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="size-[1.25em]"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </header>

          {barra && <div className="border-b border-[var(--border)] px-5 py-3">{barra}</div>}

          <div className="min-h-0 flex-1 overflow-auto px-5 py-4">{children}</div>

          <footer className="flex flex-wrap justify-end gap-3 border-t border-[var(--border)] px-5 py-4">
            {rodape ?? (
              <>
                <button
                  type="button"
                  onClick={onCancelar}
                  className="h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] px-5 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={onAplicar}
                  className="h-[var(--altura-controle)] rounded-[var(--radius-md)] bg-[var(--primary)] px-5 text-[length:var(--fs-base)] font-semibold text-white transition-opacity hover:opacity-90"
                >
                  Aplicar
                </button>
              </>
            )}
          </footer>
        </>
      )}
    </dialog>
  );
}
