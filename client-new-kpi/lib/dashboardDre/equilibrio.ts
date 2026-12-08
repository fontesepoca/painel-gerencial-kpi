import type { ColunaOrdenavel } from "@/lib/ordenacaoDoDetalhe";
import type { ContaDoEquilibrio } from "@/types/dashboard-dre";

/**
 * A lista de contas do Ponto de Equilíbrio (08/12/2026). A classificação vem pronta da API
 * (`PCCONTA.FIXAVARIAVEL`); aqui só o filtro e o resumo do modal. "Sem marcação" é um
 * SUBCONJUNTO das fixas: branco contou como fixa, e a tela diz isso.
 */
export type FiltroDeClassificacao = "todas" | "variavel" | "fixa" | "sem-marcacao";

export function filtrarContas(
  contas: readonly ContaDoEquilibrio[],
  filtro: FiltroDeClassificacao,
): ContaDoEquilibrio[] {
  switch (filtro) {
    case "todas":
      return [...contas];
    case "sem-marcacao":
      return contas.filter((c) => c.semMarcacao);
    default:
      return contas.filter((c) => c.classificacao === filtro);
  }
}

export interface TotalDoGrupo {
  quantidade: number;
  atual: number;
  /** Nulo sem período base — nunca zero, que seria um número que não existe. */
  base: number | null;
}

function total(contas: readonly ContaDoEquilibrio[]): TotalDoGrupo {
  const temBase = contas.some((c) => c.base !== null);
  return {
    quantidade: contas.length,
    atual: contas.reduce((s, c) => s + c.atual, 0),
    base: temBase ? contas.reduce((s, c) => s + (c.base ?? 0), 0) : null,
  };
}

export function resumoDasContas(contas: readonly ContaDoEquilibrio[]) {
  return {
    variavel: total(filtrarContas(contas, "variavel")),
    fixa: total(filtrarContas(contas, "fixa")),
    semMarcacao: total(filtrarContas(contas, "sem-marcacao")),
  };
}

export function rotuloDaClassificacao(c: ContaDoEquilibrio): string {
  if (c.classificacao === "variavel") return "Variável";
  return c.semMarcacao ? "Fixa · sem marcação" : "Fixa";
}

/**
 * As colunas ordenáveis da lista de contas, com a mesma regra do detalhamento do DRE
 * (`ordenacaoDoDetalhe`): número começa do maior, texto de A a Z, o terceiro clique volta à
 * ordem da API (principal decrescente). A Base só existe quando há período base.
 */
export function colunasDasContas(temBase: boolean): ColunaOrdenavel<ContaDoEquilibrio>[] {
  const colunas: ColunaOrdenavel<ContaDoEquilibrio>[] = [
    { rotulo: "Conta", tipo: "texto", ler: (c) => c.conta },
    { rotulo: "Considerada", tipo: "texto", ler: (c) => rotuloDaClassificacao(c) },
    { rotulo: "Principal", tipo: "numero", ler: (c) => c.atual },
  ];
  if (temBase) colunas.push({ rotulo: "Base", tipo: "numero", ler: (c) => c.base });
  return colunas;
}
