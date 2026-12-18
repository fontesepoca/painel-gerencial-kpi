"use client";

import { useEffect, useState } from "react";
import { ControlesDeExibicao } from "@/components/layout/ControlesDeExibicao";
import { cn } from "@/lib/cn";
import {
  ABAS_DO_GABARITO,
  CAMPOS_DO_GABARITO,
  CONTAS_DO_GABARITO,
  CORES_DO_GABARITO,
  buscarCampos,
  type AbaDoGabarito,
  type CampoDoGabarito,
} from "@/lib/gabaritoDoRelatorio";

/**
 * A TABELA GABARITO (spec 2026-12-17-simulador-tabela-gabarito): o que é cada campo do Relatório
 * Pré-Compra e como se calcula, para o comprador. Abre pelo "⋯" da grade, no mesmo painel lateral do
 * carrinho: véu sobre a grade, fecha no clique fora, no Esc e no "Voltar à simulação"; em tela estreita
 * ocupa a largura toda; só a tabela rola. Nada fica no navegador: abre sempre em "Colunas", sem busca.
 * O texto mora em lib/gabaritoDoRelatorio.ts; a sp78 confere que toda coluna do papel está lá.
 */

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";
const TH = "sticky top-0 bg-[var(--surface-2)] px-3 py-2 text-left font-medium text-[var(--text-secondary)]";
const TD = "border-t border-[var(--border)] px-3 py-2 align-top";

const ROTULO_DA_ABA: Record<CampoDoGabarito["aba"], string> = {
  cabecalho: "Cabeçalho e produto",
  colunas: "Colunas",
  resumo: "Resumo do fornecedor",
};

export function PainelDoGabarito({ onFechar }: { onFechar: () => void }) {
  const [aba, setAba] = useState<AbaDoGabarito>("colunas");
  const [busca, setBusca] = useState("");
  const buscando = busca.trim() !== "";
  const achados = buscarCampos(busca);

  // Esc fecha — menos com outro diálogo ou menu aberto por cima (a mesma guarda do carrinho).
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('dialog[open], [role="dialog"]:not([data-gabarito]), [aria-haspopup][aria-expanded="true"]')) return;
      onFechar();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* O véu: escurece a grade e, clicado, fecha. Para o teclado, o Esc e o "Voltar à simulação". */}
      <div aria-hidden className="carrinho-veu absolute inset-0 bg-black/50" onClick={onFechar} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-gabarito"
        data-gabarito
        className="carrinho-lateral relative flex h-full w-full flex-col border-l border-[var(--border-strong)] bg-[var(--bg)] text-[var(--text-primary)] shadow-[var(--shadow-modal)] md:w-1/2"
      >
        <header className="flex flex-col gap-3 border-b border-[var(--border)] bg-[var(--surface-1)] px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="titulo-gabarito" className="text-[length:var(--fs-titulo,1.125rem)] font-semibold">
              Tabela gabarito
            </h2>
            <button
              type="button"
              onClick={onFechar}
              title="Volta à simulação (Esc)"
              className={cn(
                FOCO,
                "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] border-2 border-[var(--primary)] bg-[var(--primary-dim)] px-4 font-semibold whitespace-nowrap text-[var(--primary)]",
                "hover:bg-[var(--primary-glow)]",
              )}
            >
              <span aria-hidden>←</span> Voltar à simulação
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[var(--text-secondary)]">O que é cada campo do Relatório Pré-Compra e como se calcula.</span>
            <div className="ml-auto flex items-center gap-2">
              <ControlesDeExibicao />
              {/* A impressão (17/12/2026): página própria em aba nova, A4 em pé, o gabarito inteiro. */}
              <button
                type="button"
                onClick={() => window.open("/simulador-preco/gabarito", "_blank", "noopener")}
                title="Abre o gabarito inteiro numa aba nova, pronto para imprimir ou salvar em PDF (A4 em pé)"
                className={cn(
                  FOCO,
                  "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 font-medium whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--surface-3)]",
                )}
              >
                Imprimir
              </button>
            </div>
          </div>
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar campo… (ex.: Cobe)"
            aria-label="Buscar campo do relatório"
            className={cn(
              FOCO,
              "h-[var(--altura-controle)] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]",
            )}
          />
          <div role="group" aria-label="Partes do gabarito" className="flex flex-wrap gap-1">
            {ABAS_DO_GABARITO.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-pressed={!buscando && aba === a.id}
                disabled={buscando}
                onClick={() => setAba(a.id)}
                className={cn(
                  FOCO,
                  "rounded-[var(--radius-md)] border px-3 py-1.5 font-medium disabled:cursor-not-allowed disabled:opacity-40",
                  !buscando && aba === a.id
                    ? "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--primary)]"
                    : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]",
                )}
              >
                {a.rotulo}
              </button>
            ))}
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-auto px-5 py-3">
          {buscando ? (
            achados.length === 0 ? (
              <p className="py-6 text-center text-[var(--text-secondary)]">
                Nenhum campo com &quot;{busca.trim()}&quot;. Tente a sigla como sai no papel, por exemplo Cobe
              </p>
            ) : (
              <TabelaDeCampos campos={achados} comAba />
            )
          ) : aba === "contas" ? (
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={TH}>Conta</th>
                  <th className={TH}>Como se calcula</th>
                  <th className={TH}>No exemplo (65118, filial 7)</th>
                  <th className={TH}>Por quê</th>
                </tr>
              </thead>
              <tbody>
                {CONTAS_DO_GABARITO.map((c) => (
                  <tr key={c.nome}>
                    <td className={cn(TD, "font-semibold whitespace-nowrap")}>{c.nome}</td>
                    <td className={TD}>{c.conta}</td>
                    <td className={TD}>{c.exemplo}</td>
                    <td className={cn(TD, "text-[var(--text-secondary)]")}>{c.porque}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : aba === "cores" ? (
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={TH}>Onde</th>
                  <th className={TH}>Cor</th>
                  <th className={TH}>Quando</th>
                </tr>
              </thead>
              <tbody>
                {CORES_DO_GABARITO.map((c, i) => (
                  <tr key={i}>
                    <td className={cn(TD, "font-semibold")}>{c.onde}</td>
                    <td className={cn(TD, "whitespace-nowrap")}>{c.cor}</td>
                    <td className={TD}>{c.quando}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <TabelaDeCampos campos={CAMPOS_DO_GABARITO.filter((c) => c.aba === aba)} comAba={false} />
          )}
        </div>
      </div>
    </div>
  );
}

function TabelaDeCampos({ campos, comAba }: { campos: readonly CampoDoGabarito[]; comAba: boolean }) {
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr>
          <th className={TH}>Campo</th>
          <th className={TH}>O que é</th>
          <th className={TH}>Como se lê / se calcula</th>
        </tr>
      </thead>
      <tbody>
        {campos.map((c, i) => (
          <tr key={`${c.campo}-${i}`}>
            <td className={cn(TD, "whitespace-nowrap")}>
              <span className="font-semibold">{c.campo}</span>
              {c.linha !== null && <span className="block text-[length:var(--fs-apoio)] text-[var(--text-muted)]">linha {c.linha}</span>}
              {comAba && <span className="block text-[length:var(--fs-apoio)] text-[var(--text-muted)]">{ROTULO_DA_ABA[c.aba]}</span>}
            </td>
            <td className={TD}>{c.significado}</td>
            <td className={cn(TD, "text-[var(--text-secondary)]")}>{c.explicacao}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
