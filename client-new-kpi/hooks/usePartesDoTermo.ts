"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Carrinho } from "@/lib/carrinho";
import { apiClient } from "@/services/apiClient";
import type { PartesDoTermo } from "@/types/termo";

/**
 * As partes do Termo de Negociação das filiais e dos fornecedores do carrinho
 * (`GET /api/simulador-preco/partes`). Usada pelo termo (razão social, CNPJ, endereço) e, desde
 * 04/12/2026, pelo simulador, para preencher o prazo de pagamento do cadastro do fornecedor.
 */
export function usePartesDoTermo(baseId: string | null, carrinho: Carrinho, pronto: boolean) {
  const filiais = useMemo(() => [...new Set(carrinho.itens.map((i) => i.codFilial))].sort((a, b) => Number(a) - Number(b)), [carrinho]);
  const fornecedores = useMemo(
    () => [...new Set(carrinho.itens.flatMap((i) => (i.codFornec === null ? [] : [i.codFornec])))].sort((a, b) => a - b),
    [carrinho],
  );

  return useQuery({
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
}
