"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { PRODUTOS_POR_FOLHA } from "@/lib/relatorioPreCompra";

/**
 * O quadro do Relatório Pré-Compra (spec 2026-12-15, "O fluxo"): Exportar ▸ Imprimir abre este
 * quadro com o que vai sair — produtos, folhas e o cenário. Ao abrir, a página já pede o relatório à
 * API e monta as folhas (Gabriel, 21/12/2026: o número tem de ser o do papel), e Imprimir só depois. A falha volta aqui, com a mensagem.
 *
 * A ESPERA (Gabriel, 21/12/2026) fala a língua do `ConsultandoProdutos`: os 3 pontos (`pulsa`) no
 * lugar do número de folhas — numa vaga de largura fixa, para a linha não pular quando ele chega —,
 * a barra (`cometa`) e uma linha só, "Montando as folhas" com o relógio. O relógio é a informação
 * verdadeira: a API não diz o andamento. `<dialog>` com `showModal`, como os outros
 * quadros: o navegador prende o foco e cuida do Esc. Pequeno, sem rolagem, nos dois temas.
 */

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";
const BOTAO_NEUTRO =
  "h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]";

export function QuadroDoRelatorio({
  produtos,
  folhas,
  cenario,
  gerando,
  erro,
  onImprimir,
  onCancelar,
}: {
  produtos: number;
  /** As folhas montadas; `null` enquanto o relatório é gerado. */
  folhas: number | null;
  cenario: string;
  gerando: boolean;
  erro: string | null;
  onImprimir: () => void;
  onCancelar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  const textoProdutos = produtos === 1 ? "1 produto" : `${produtos.toLocaleString("pt-BR")} produtos`;

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        onCancelar();
      }}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50"
    >
      <header className="border-b border-[var(--border)] px-5 py-4">
        <h2 id={idTitulo} className="text-[length:var(--fs-base)] font-semibold">
          Relatório Pré-Compra
        </h2>
      </header>

      <div className="flex flex-col gap-2 px-5 py-4 text-[length:var(--fs-base)]">
        <p>
          {/* As folhas montadas, o mesmo número do diálogo de impressão. Enquanto conta, os pontos. */}
          <span className="font-medium">{textoProdutos}</span>
          <span className="text-[var(--text-muted)]"> · </span>
          <span className="tabular font-medium">
            {folhas === null ? (gerando ? <PontosDaEspera /> : "—") : folhas.toLocaleString("pt-BR")}
          </span>{" "}
          <span className="font-medium">{folhas === 1 ? "folha" : "folhas"}</span>
        </p>
        {gerando && (
          <div role="status" aria-live="polite" className="flex flex-col gap-1.5">
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
              <div className="cometa h-full w-1/3 rounded-full bg-[var(--primary)]" />
            </div>
            <p className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
              Montando as folhas · <RelogioDaEspera />
            </p>
          </div>
        )}
        <p className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
          Cenário da reforma: <span className="font-medium text-[var(--text-primary)]">{cenario}</span>. Saem todos os
          produtos da consulta, de todas as páginas, com os filtros e o que foi digitado na tela. A4 deitada, até{" "}
          {PRODUTOS_POR_FOLHA} produtos por folha.
        </p>
        {erro && !gerando && (
          <p role="alert" className="rounded-[var(--radius-md)] border border-[var(--negative)] bg-[var(--negative-glow)] px-3 py-2">
            {erro}
          </p>
        )}
      </div>

      <footer className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
        {/* Livre também enquanto conta: cancela a geração, e nada fica guardado (revisão final). */}
        <button type="button" onClick={onCancelar} className={cn(FOCO, BOTAO_NEUTRO)}>
          Cancelar
        </button>
        <button
          type="button"
          onClick={onImprimir}
          disabled={folhas === null || produtos === 0}
          className={cn(
            FOCO,
            "h-[var(--altura-controle)] rounded-[var(--radius-md)] bg-[var(--primary)] px-5 font-medium text-white hover:brightness-110 disabled:cursor-wait disabled:opacity-60",
          )}
        >
          Imprimir
        </button>
      </footer>
    </dialog>
  );
}

/**
 * Os 3 pontos do `ConsultandoProdutos`, no tamanho da letra: a vaga do número enquanto ele não chega,
 * da largura de um número de dois dígitos (2ch), para a palavra "folhas" quase não andar.
 */
function PontosDaEspera() {
  return (
    <span className="inline-flex w-[2ch] items-center justify-between align-middle" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className="pulsa size-1.5 rounded-full bg-[var(--primary)]" style={{ animationDelay: `${i * 0.16}s` }} />
      ))}
    </span>
  );
}

/** O relógio da espera, como o do `ConsultandoProdutos`: nasce em 0:00 a cada geração e conta os segundos. */
function RelogioDaEspera() {
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    const relogio = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(relogio);
  }, []);
  const mm = Math.floor(segundos / 60);
  const ss = `${segundos % 60}`.padStart(2, "0");
  return (
    <span className="tabular">
      {mm}:{ss}
    </span>
  );
}
