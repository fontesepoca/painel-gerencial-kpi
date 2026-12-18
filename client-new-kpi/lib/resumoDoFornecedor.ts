import type { ProdutoDoRelatorio, TotalDoProduto } from "@/lib/relatorioPreCompra";
import type {
  EstoqueDoResumo,
  FaturamentoDoResumo,
  GiroDoResumo,
  ImpostoDoResumo,
  ResumoDoFornecedor,
} from "@/types/simulador-preco";

/**
 * As contas do resumo do fornecedor no papel (spec 2026-12-18-simulador-resumo-do-fornecedor).
 *
 * Quase tudo vem calculado pelo Oracle, como na 9815. O papel só faz três coisas: divide os meses de
 * estoque em quantidade (novidade nossa, R2), soma a linha TOTAL FORNECEDOR (os produtos impressos) e
 * soma os subtotais por filial do Resumo Estoque e do Resumo Impostos.
 */

export const SEM_VENDA = "s/venda" as const;
export type Meses = number | typeof SEM_VENDA;

const umaCasa = (v: number): number => Math.round(v * 10) / 10;

/** Os meses de estoque em quantidade: disponível ÷ (venda dos 3 meses fechados ÷ 3), a conta da Cobe. */
export function mesesEmQuantidade(disp: number, venda3m: number): Meses {
  if (!(venda3m > 0)) return SEM_VENDA;
  return umaCasa(disp / (venda3m / 3));
}

/** O total: Σ disponível ÷ (Σ venda ÷ 3), cada filial uma vez. */
export function mesesQtdDoTotal(giro: readonly GiroDoResumo[]): Meses {
  return mesesEmQuantidade(
    giro.reduce((s, g) => s + g.disp, 0),
    giro.reduce((s, g) => s + g.venda3m, 0),
  );
}

/**
 * Os meses de estoque em R$: o número da 9815 (estoque a preço de venda ÷ média do faturamento com CKT
 * dos 3 meses fechados), com 1 casa. Sem venda nos 3 meses fechados (o atual não conta), "s/venda".
 */
export function mesesEmReais(f: Pick<FaturamentoDoResumo, "mesesEst"> & { meses: readonly { vlVend: number }[] }): Meses {
  const fechados = f.meses.slice(1).reduce((s, m) => s + m.vlVend, 0);
  if (!(fechados > 0) && f.mesesEst === 0) return SEM_VENDA;
  return umaCasa(f.mesesEst);
}

/** A linha TOTAL FORNECEDOR: a soma dos totais dos produtos impressos, como a 9815. Sem cobertura. */
export function totalDoFornecedor(produtos: readonly Pick<ProdutoDoRelatorio, "total">[]): TotalDoProduto {
  const soma = (campo: Exclude<keyof TotalDoProduto, "cobertura" | "coberturaRitmo">): number =>
    produtos.reduce((s, p) => s + p.total[campo], 0);
  return {
    qtVendMes: soma("qtVendMes"),
    qtVendMes1: soma("qtVendMes1"),
    qtVendMes2: soma("qtVendMes2"),
    qtVendMes3: soma("qtVendMes3"),
    giroMes: soma("giroMes"),
    pendente: soma("pendente"),
    transito: soma("transito"),
    qtReserv: soma("qtReserv"),
    qtDisp: soma("qtDisp"),
    qtAvaria: soma("qtAvaria"),
    qtFuro: soma("qtFuro"),
    qtVencido: soma("qtVencido"),
    compraQde: soma("compraQde"),
    compraBonif: soma("compraBonif"),
    cobertura: null,
    coberturaRitmo: null,
  };
}

/** Uma linha de bloco longo: a do Oracle, o subtotal de uma filial ou o total do fornecedor. */
export type LinhaDoBloco<T, S> =
  | { tipo: "linha"; dado: T }
  | { tipo: "subtotal"; codFilial: string; somas: S }
  | { tipo: "total"; somas: S };

const numeroDaFilial = (c: string): number => {
  const n = Number(c.trim());
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
};
const porFilial = <T extends { codFilial: string }>(a: T, b: T): number =>
  numeroDaFilial(a.codFilial) - numeroDaFilial(b.codFilial);

/** Agrupa em ordem de filial (estável: dentro da filial, a ordem do Oracle) e intercala os subtotais. */
function comSubtotais<T extends { codFilial: string }, S>(
  linhas: readonly T[],
  somar: (grupo: readonly T[]) => S,
): LinhaDoBloco<T, S>[] {
  const ordenadas = [...linhas].sort(porFilial);
  const saida: LinhaDoBloco<T, S>[] = [];
  let grupo: T[] = [];
  const fechar = () => {
    if (grupo.length === 0) return;
    saida.push({ tipo: "subtotal", codFilial: grupo[0]!.codFilial, somas: somar(grupo) });
    grupo = [];
  };
  for (const l of ordenadas) {
    if (grupo.length > 0 && grupo[0]!.codFilial !== l.codFilial) fechar();
    grupo.push(l);
    saida.push({ tipo: "linha", dado: l });
  }
  fechar();
  saida.push({ tipo: "total", somas: somar(ordenadas) });
  return saida;
}

export interface SomaDoEstoque {
  vlCustoRep: number;
  vlPrVenda: number;
}

/** O Resumo Estoque com o subtotal de cada filial e o "TOTAL FORNECEDOR =>". */
export function linhasDoResumoEstoque(estoque: readonly EstoqueDoResumo[]): LinhaDoBloco<EstoqueDoResumo, SomaDoEstoque>[] {
  return comSubtotais(estoque, (g) => ({
    vlCustoRep: g.reduce((s, e) => s + e.vlCustoRep, 0),
    vlPrVenda: g.reduce((s, e) => s + e.vlPrVenda, 0),
  }));
}

export interface SomaDoMesDoImposto {
  vlFat: number;
  vlCustoFin: number;
  st: number;
  vlPisCof: number;
}

/** O Resumo Impostos com o subtotal de cada filial e o total, mês a mês (os % não se somam: ficam vazios). */
export function linhasDoResumoImpostos(impostos: readonly ImpostoDoResumo[]): LinhaDoBloco<ImpostoDoResumo, SomaDoMesDoImposto[]>[] {
  return comSubtotais(impostos, (g) =>
    [0, 1, 2].map((i) => ({
      vlFat: g.reduce((s, l) => s + (l.meses[i]?.vlFat ?? 0), 0),
      vlCustoFin: g.reduce((s, l) => s + (l.meses[i]?.vlCustoFin ?? 0), 0),
      st: g.reduce((s, l) => s + (l.meses[i]?.st ?? 0), 0),
      vlPisCof: g.reduce((s, l) => s + (l.meses[i]?.vlPisCof ?? 0), 0),
    })),
  );
}

/** As filiais que aparecem em algum bloco do resumo, em ordem numérica. */
export function filiaisDoResumo(
  r: Pick<ResumoDoFornecedor, "faturamento" | "estoque" | "impostos" | "giro">,
): string[] {
  const todas = new Set([...r.faturamento, ...r.estoque, ...r.impostos, ...r.giro].map((x) => x.codFilial.trim()));
  return [...todas].sort((a, b) => numeroDaFilial(a) - numeroDaFilial(b));
}
