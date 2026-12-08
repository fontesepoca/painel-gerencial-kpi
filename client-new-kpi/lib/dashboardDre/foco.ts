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
    sobra: Array.isArray(o.sobra)
      ? o.sobra.filter((s): s is string => typeof s === "string")
      : null,
  };
}

/**
 * A tela de um centro de custo (08/12/2026): `/dashboard-dre/centros/<chave>`, com os filtros e o
 * foco do centro na query. O foco carrega o `detalhe` — sem ele a tela teria de apurar o DRE
 * inteiro só para descobrir onde estão os lançamentos do centro. Um foco que já estivesse na
 * query (vindo da Investigação, por exemplo) é trocado, não somado.
 */
export function caminhoDoCentro(query: string, f: Foco): string {
  const p = new URLSearchParams(query);
  p.delete("foco");
  const resto = p.toString();
  return `/dashboard-dre/centros/${encodeURIComponent(f.chave)}?${resto ? `${resto}&` : ""}${paraFoco(f)}`;
}

/** A chave do path. Decodifica se preciso; codificação inválida volta como veio, sem exceção. */
export function chaveDoCaminho(segmento: string): string {
  try {
    return decodeURIComponent(segmento);
  } catch {
    return segmento;
  }
}

/**
 * A query que o Apurar escreve, com o foco da atual preservado. Sem isto, apurar outro período na
 * tela de um centro apagava qual centro ela mostra; na Investigação, a linha investigada.
 */
export function manterFoco(novaQuery: string, atual: URLSearchParams): string {
  const foco = atual.get("foco");
  return foco === null
    ? novaQuery
    : `${novaQuery}&foco=${encodeURIComponent(foco)}`;
}

/** Lê o parâmetro `foco`; qualquer coisa fora do formato é "sem foco", nunca exceção. */
export function lerFoco(valor: string | null): Foco | null {
  if (!valor) return null;
  try {
    const o = JSON.parse(valor) as Record<string, unknown>;
    if (
      typeof o !== "object" ||
      o === null ||
      typeof o.chave !== "string" ||
      o.chave === ""
    )
      return null;
    return {
      chave: o.chave,
      descricao: typeof o.descricao === "string" ? o.descricao : o.chave,
      detalhe: detalheValido(o.detalhe),
    };
  } catch {
    return null;
  }
}
