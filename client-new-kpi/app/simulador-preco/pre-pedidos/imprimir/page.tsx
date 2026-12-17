"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ControlesDeExibicao } from "@/components/layout/ControlesDeExibicao";
import { FolhaDoPrePedido } from "@/components/simulador-preco/FolhaDoPrePedido";
import { useImpressaoDoPrePedido } from "@/hooks/useImpressaoDoPrePedido";
import { useSessao } from "@/hooks/useSessao";

/**
 * A folha de UM pré-pedido, pronta para imprimir ou salvar em PDF (spec
 * 2026-12-17-simulador-imprimir-pre-pedido). Abre numa aba nova pelo "Imprimir ▾ → Pré-pedido" da
 * consulta, com `?numero=N`. Os dados vêm da rota `/impressao`, que só devolve o pré-pedido com item
 * numa filial do token. A impressão abre sozinha UMA vez, quando os dados chegam; o botão imprime de novo.
 * O portão de acesso é o layout do simulador.
 */
export default function PaginaDaImpressaoDoPrePedido() {
  return (
    <Suspense fallback={null}>
      <ImpressaoDoPrePedido />
    </Suspense>
  );
}

/** O número de `?numero=`: inteiro positivo, ou nulo. */
function numeroDaUrl(texto: string | null): number | null {
  if (!texto || !/^\d{1,12}$/.test(texto)) return null;
  const n = Number(texto);
  return n > 0 ? n : null;
}

function ImpressaoDoPrePedido() {
  const parametros = useSearchParams();
  const numero = numeroDaUrl(parametros.get("numero"));
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id ?? null;
  const consulta = useImpressaoDoPrePedido(baseId, numero);
  // A data e a hora do rodapé são as da abertura, como a 9815 carimba a emissão.
  const [emitidoEm] = useState(() =>
    new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }),
  );

  const jaImprimiu = useRef(false);
  useEffect(() => {
    if (!consulta.isSuccess || jaImprimiu.current) return;
    jaImprimiu.current = true;
    // Um respiro para o navegador desenhar a folha antes do diálogo.
    const t = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(t);
  }, [consulta.isSuccess]);

  const aviso =
    numero === null
      ? "Número de pré-pedido inválido no endereço."
      : consulta.isPending
        ? `Carregando o pré-pedido ${numero}…`
        : consulta.isError
          ? (consulta.error?.message ?? `Não foi possível carregar o pré-pedido ${numero}.`)
          : `Pré-pedido ${numero}, pronto para imprimir.`;

  // A4 deitada, como o Relatório Pré-Compra: as 13 colunas da 9815 não cabem em pé. Rodapé com a
  // emissão à esquerda e a página à direita. Margem 10/12/16mm: o rodapé fica longe da faixa que a
  // impressora não imprime (o corte de 18/11, no globals.css). Vem depois do globals.css e vence o @page global.
  const pagina =
    "@media print { @page { size: 297mm 210mm; margin: 10mm 12mm 16mm;" +
    ` @bottom-left { content: ${JSON.stringify(`Emitido em ${emitidoEm}`)}; font: 8pt Arial, sans-serif; color: #000; }` +
    ' @bottom-right { content: "Página " counter(page) " / " counter(pages); font: 8pt Arial, sans-serif; color: #000; } } }';

  return (
    <div className="pagina-folha-pp min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <style>{pagina}</style>
      <div className="nao-imprime sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-[var(--border)] bg-[var(--surface-1)] px-5 py-3">
        <h1 className="font-semibold">Imprimir pré-pedido</h1>
        <span className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]" aria-live="polite">
          {aviso}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <ControlesDeExibicao />
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!consulta.isSuccess}
            className="inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--primary)] px-4 font-semibold whitespace-nowrap text-white hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            Imprimir / salvar PDF
          </button>
        </div>
      </div>

      {consulta.data && (
        <div className="folha-pp-area">
          <FolhaDoPrePedido dados={consulta.data} />
        </div>
      )}
    </div>
  );
}
