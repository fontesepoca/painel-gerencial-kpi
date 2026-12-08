import type { DetalheDisponivel } from "../../types/dre-gerencial.ts";

/**
 * O foco da Investigação: a linha (conta ou centro) em que a pessoa clicou na Matriz ou nos
 * Centros. Vai na URL num único parâmetro, com o detalhe que a API devolveu para a linha — assim
 * a Investigação carrega os lançamentos DESSA linha, mesmo que ela não apareça na ponte nem nas
 * oscilações (abaixo dos pisos).
 */
export interface Foco {
  chave: string;
  descricao: string;
  detalhe: DetalheDisponivel | null;
}

export function paraFoco(f: Foco): string {
  return `foco=${encodeURIComponent(JSON.stringify(f))}`;
}

function detalheValido(d: unknown): DetalheDisponivel | null {
  if (typeof d !== "object" || d === null) return null;
  const o = d as Record<string, unknown>;
  if (o.tipo !== "lancamentos") return null;
  return {
    tipo: "lancamentos",
    bloco: typeof o.bloco === "string" ? o.bloco : null,
    chave: typeof o.chave === "string" ? o.chave : null,
    sobra: Array.isArray(o.sobra) ? o.sobra.filter((s): s is string => typeof s === "string") : null,
  };
}

/** Lê o parâmetro `foco`; qualquer coisa fora do formato é "sem foco", nunca exceção. */
export function lerFoco(valor: string | null): Foco | null {
  if (!valor) return null;
  try {
    const o = JSON.parse(valor) as Record<string, unknown>;
    if (typeof o !== "object" || o === null || typeof o.chave !== "string" || o.chave === "") return null;
    return {
      chave: o.chave,
      descricao: typeof o.descricao === "string" ? o.descricao : o.chave,
      detalhe: detalheValido(o.detalhe),
    };
  } catch {
    return null;
  }
}
