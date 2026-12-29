"use client";

import { useState } from "react";
import { OCULTAS_NO_INICIO } from "@/lib/colunasDaGrade";
import { RECOLHIDOS_NO_INICIO, type GrupoRecolhivel } from "@/lib/gruposRecolhiveis";

/**
 * O que a pessoa abriu, recolheu ou escondeu na grade do simulador (Gabriel, 29/12/2026: "manter aberto").
 *
 * Quem chama é a PÁGINA, e não a grade: a grade nasce de novo a cada página, busca e consulta (a `key` dela), e
 * perderia a escolha. Só na memória, nada no navegador: ao sair da tela, volta ao início.
 */
export function useColunasDaGrade() {
  /** Os grupos encolhidos (o − / + dos títulos). */
  const [recolhidos, setRecolhidos] = useState<ReadonlySet<GrupoRecolhivel>>(() => new Set(RECOLHIDOS_NO_INICIO));
  /** O nome do produto, na coluna fixa. */
  const [produtoRecolhido, setProdutoRecolhido] = useState(false);
  /** As colunas desmarcadas no painel do canto: a Situação RFB já vem assim (Gabriel, 29/12/2026). */
  const [ocultas, setOcultas] = useState<ReadonlySet<string>>(() => new Set(OCULTAS_NO_INICIO));
  /** A filial, também pelo painel. */
  const [filialOculta, setFilialOculta] = useState(false);
  return { recolhidos, setRecolhidos, produtoRecolhido, setProdutoRecolhido, ocultas, setOcultas, filialOculta, setFilialOculta };
}

export type ColunasDaTela = ReturnType<typeof useColunasDaGrade>;
