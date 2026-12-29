"use client";

import { useId, useRef } from "react";
import { IconeExportar, IconePlanilha } from "@/components/dre-gerencial/MenuExportar";
import { ModalDeEdicao } from "@/components/ui/ModalDeEdicao";
import { Botao, FOCO } from "@/app/rentabilidade/pecasDaJanela";
import { cn } from "@/lib/cn";
import { avisoDePlanilhaGrande, colunasDaPlanilha } from "@/lib/rentabilidade/exportar";
import type { ColunaDaTabela } from "@/lib/rentabilidade/tabelaDaGrade";

/**
 * A escolha das colunas que vão para o Excel (ESPECIFICACAO §6.5): as da planilha, na ordem dela. Todas vêm marcadas, e o foco começa no
 * Exportar: quem quer a planilha inteira só confirma.
 *
 * Na comparação de períodos, cada linha é uma métrica com as suas três colunas, como na grade.
 *
 * Cada item tem 44 px de altura, e não os 48 das outras peças: assim as colunas de sempre cabem sem rolar num notebook baixo (650 px).
 */
export function ModalDaExportacao({
  colunas,
  linhas,
  fora,
  onMudar,
  onCancelar,
  onExportar,
  devolverFocoA,
}: {
  colunas: readonly ColunaDaTabela[];
  /** Quantas linhas a planilha terá. */
  linhas: number;
  /** As colunas desmarcadas; `null`: a janela está fechada. */
  fora: ReadonlySet<string> | null;
  onMudar: (fora: ReadonlySet<string>) => void;
  onCancelar: () => void;
  onExportar: (fora: ReadonlySet<string>) => void;
  devolverFocoA: React.RefObject<HTMLElement | null>;
}) {
  const idInstrucao = useId();
  const refExportar = useRef<HTMLButtonElement>(null);
  const desmarcadas = fora ?? new Set<string>();
  const lista = colunasDaPlanilha(colunas, desmarcadas);
  const quantas = lista.filter((c) => c.marcada).length;
  const aviso = avisoDePlanilhaGrande(linhas);

  const alternar = (chave: string) => {
    const novas = new Set(desmarcadas);
    if (!novas.delete(chave)) novas.add(chave);
    onMudar(novas);
  };

  return (
    <ModalDeEdicao
      aberto={fora !== null}
      titulo="Exportar para o Excel"
      icone={
        <span aria-hidden data-tom="entra" className="pastilha text-[length:calc(var(--fs-titulo)*0.9)] [&>svg]:size-[1.1em]">
          <IconePlanilha />
        </span>
      }
      largura="calc(var(--fs-base) * 54 + 8rem)"
      altura="justa"
      focoInicial={refExportar}
      devolverFocoA={devolverFocoA}
      onCancelar={onCancelar}
      barra={
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[length:var(--fs-base)]">
          <p id={idInstrucao} className="min-w-[min(100%,20em)] flex-1 text-[var(--text-primary)]">
            Desmarque as colunas que não devem ir para a planilha.
          </p>
          <div className="flex flex-wrap gap-3">
            <Botao onClick={() => onMudar(new Set())}>Marcar todas</Botao>
            <Botao onClick={() => onMudar(new Set(lista.map((c) => c.coluna.chave)))}>Desmarcar todas</Botao>
          </div>
          {aviso && <p className="w-full text-[var(--text-secondary)]">{aviso} Com menos colunas, é mais rápido.</p>}
        </div>
      }
      rodape={
        <>
          <p
            role="status"
            className={cn("mr-auto self-center text-[length:var(--fs-base)]", quantas === 0 ? "text-[var(--warning)]" : "text-[var(--text-secondary)]")}
          >
            {quantas === 0 ? "Marque ao menos uma coluna para exportar." : `Na planilha: ${quantas} de ${lista.length} colunas`}
          </p>
          <Botao onClick={onCancelar}>Cancelar</Botao>
          <Botao
            ref={refExportar}
            tom="principal"
            aria-disabled={quantas === 0}
            onClick={() => quantas > 0 && onExportar(desmarcadas)}
            className={cn("inline-flex items-center gap-2", quantas === 0 && "cursor-not-allowed! opacity-40!")}
          >
            <IconeExportar />
            Exportar
          </Botao>
        </>
      }
    >
      <div role="group" aria-labelledby={idInstrucao} className={cn("colunas-da-planilha", colunas.some((c) => c.abreGrupo) && "da-comparacao")}>
        {lista.map(({ coluna, nome, marcada }) => (
          <label
            key={coluna.chave}
            className={cn(
              "flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] px-2 hover:bg-[var(--surface-2)]",
              marcada ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]",
              coluna.abreGrupo && "abre-metrica",
            )}
          >
            <input
              type="checkbox"
              checked={marcada}
              onChange={() => alternar(coluna.chave)}
              className={cn("size-5 shrink-0 cursor-pointer accent-[var(--primary)]", FOCO)}
            />
            <span className="min-w-0">{nome}</span>
          </label>
        ))}
      </div>
    </ModalDeEdicao>
  );
}
