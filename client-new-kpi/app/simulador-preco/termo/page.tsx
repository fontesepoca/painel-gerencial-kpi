"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ControlesDeExibicao } from "@/components/layout/ControlesDeExibicao";
import { TermoDeNegociacao } from "@/components/simulador-preco/TermoDeNegociacao";
import { useCarrinho } from "@/hooks/useCarrinho";
import { useSessao } from "@/hooks/useSessao";
import { montarTermos } from "@/lib/termoDeNegociacao";
import { apiClient } from "@/services/apiClient";
import type { PartesDoTermo } from "@/types/termo";

/**
 * Os Termos de Negociação da pré-compra, prontos para imprimir ou salvar em PDF (spec
 * 2026-12-03-pre-compra-carrinho-e-termo, 5.4). Abre numa aba nova pelo "Emitir pedido" do
 * carrinho e lê o MESMO carrinho do navegador; não o esvazia.
 *
 * As partes (razão social, CNPJ, IE, endereço) vêm da API na hora (`/partes`). Se ela falhar, o
 * termo sai assim mesmo, com `[ ]` para preencher à mão. A impressão abre sozinha quando as partes
 * chegam (ou falham); o botão deixa imprimir de novo. O portão de acesso é o layout do simulador.
 */
export default function PaginaDoTermo() {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id ?? null;
  const { carrinho, pronto } = useCarrinho(baseId, usuario?.matricula ?? null);
  // A data do termo é a da abertura: número, emissão e "local, data" não mudam a cada render.
  const [agora] = useState(() => new Date());

  const filiais = useMemo(() => [...new Set(carrinho.itens.map((i) => i.codFilial))].sort((a, b) => Number(a) - Number(b)), [carrinho]);
  const fornecedores = useMemo(
    () => [...new Set(carrinho.itens.flatMap((i) => (i.codFornec === null ? [] : [i.codFornec])))].sort((a, b) => a - b),
    [carrinho],
  );

  const partes = useQuery({
    queryKey: ["simulador-preco", "partes", baseId, filiais, fornecedores] as const,
    enabled: pronto && (filiais.length > 0 || fornecedores.length > 0),
    queryFn: ({ signal }) =>
      apiClient.get<PartesDoTermo>(
        `/api/simulador-preco/partes?filiais=${encodeURIComponent(filiais.join(","))}&fornecedores=${encodeURIComponent(fornecedores.join(","))}`,
        { signal },
      ),
    retry: 1,
    staleTime: 5 * 60 * 1000,
  });

  const termos = useMemo(
    () => montarTermos(carrinho, partes.data ?? null, usuario?.nome ?? "", agora),
    [carrinho, partes.data, usuario?.nome, agora],
  );

  // Imprime sozinho UMA vez, quando as partes resolvem (com ou sem sucesso).
  const resolvido = pronto && termos.length > 0 && (partes.isSuccess || partes.isError);
  const jaImprimiu = useRef(false);
  useEffect(() => {
    if (!resolvido || jaImprimiu.current) return;
    jaImprimiu.current = true;
    // Um respiro para o navegador desenhar as folhas antes do diálogo.
    const t = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(t);
  }, [resolvido]);

  return (
    <div className="pagina-termo min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      {/* A folha é sempre A4 em pé, em milímetros (nome de tamanho no `size` já invalidou a regra
          no DRE). MARGEM DE 18mm NOS QUATRO LADOS (03/12/2026): com os 12mm laterais do @page
          global, o termo saiu com as bordas cortadas NO PAPEL (o PDF vinha inteiro): o texto
          justificado vai de lado a lado e entra na faixa que a impressora não imprime. 18mm é o
          que o DRE já usa em cima e embaixo pelo mesmo motivo. Este `<style>` vem depois do
          globals.css no documento, então a margem dele vence a global só nesta página. As tabelas
          cabem nos 174mm que sobram (medido com o termo do sp35). */}
      <style>{"@media print { @page { size: 210mm 297mm; margin: 18mm; } }"}</style>
      <div className="nao-imprime sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-[var(--border)] bg-[var(--surface-1)] px-5 py-3">
        <h1 className="font-semibold">Termos de negociação</h1>
        <span className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]" aria-live="polite">
          {!pronto
            ? "Carregando a sessão…"
            : termos.length === 0
              ? "O carrinho está vazio."
              : partes.isPending
                ? "Buscando razão social, CNPJ e endereço das partes…"
                : partes.isError
                  ? "Não foi possível buscar os dados das partes: os campos saem [ ] para preencher à mão."
                  : `${termos.length === 1 ? "1 termo" : `${termos.length} termos`}, um por folha.`}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <ControlesDeExibicao />
          <button
            type="button"
            onClick={() => window.print()}
            disabled={termos.length === 0}
            className="inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--primary)] px-4 font-semibold whitespace-nowrap text-white hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            Imprimir / salvar PDF
          </button>
        </div>
      </div>

      {pronto && termos.length === 0 ? (
        <p className="nao-imprime mx-auto mt-16 max-w-xl text-center text-[var(--text-secondary)]">
          Nada para emitir: o carrinho está vazio. Volte ao simulador e adicione produtos pelo quadro do produto.
        </p>
      ) : (
        <div className="termo-folhas">
          {termos.map((t) => (
            <TermoDeNegociacao key={t.chave} termo={t} />
          ))}
        </div>
      )}
    </div>
  );
}
