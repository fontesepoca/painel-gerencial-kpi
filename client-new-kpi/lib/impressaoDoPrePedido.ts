import type { ImpressaoDoPrePedido, ItemDaImpressao } from "@/types/pre-pedido";

/**
 * A folha do pré-pedido, agrupada e somada (spec 2026-12-17-simulador-imprimir-pre-pedido). Função pura,
 * conferida pela sp73 com os números da foto da 9815 do 44272.
 *
 * A ordem é a do SQL do tracer (fornecedor, filial em ordem NUMÉRICA, descrição), que a rota já
 * devolve: aqui só se agrupa na ordem de chegada, sem reordenar. Reordenar no navegador trocaria a ordem
 * do Oracle (NULLs no fim, comparação binária) pela do ICU (revisão final, 17/12/2026). As somas
 * usam os valores crus e só arredondam ao mostrar: somar o que já foi arredondado erra o centavo.
 * Em PL/SQL seria um `GROUP BY ROLLUP` (fornecedor, filial) sobre o `SELECT` dos itens.
 */

export interface Totais {
  vlTotal: number;
  peso: number;
  volume: number;
  bnfDin: number;
  bnfMerc: number;
  subTotal: number;
}

/** O item com as contas da linha: Vl.Total = qtd × Pr.Unit; SubTotal = qtd × Preço final. */
export type LinhaDaFolha = ItemDaImpressao & { vlTotal: number; subTotal: number };

export interface BlocoDaFilial {
  codFilial: string;
  razao: string;
  cnpj: string;
  /** O prazo da filial, só quando as filiais têm planos diferentes (DIVERGENCIAS.md); senão nulo. */
  prazo: string | null;
  itens: LinhaDaFolha[];
  totais: Totais;
}

export interface BlocoDoFornecedor {
  codFornec: number | null;
  fornecedor: string;
  filiais: BlocoDaFilial[];
}

export interface FolhaMontada {
  cancelado: boolean;
  fornecedores: BlocoDoFornecedor[];
  totalFinal: Totais;
  /** O "TOTAL R$" do cabeçalho: Σ qtd × preço final, como a coluna Total da lista. */
  total: number;
}

const ZERO: Totais = { vlTotal: 0, peso: 0, volume: 0, bnfDin: 0, bnfMerc: 0, subTotal: 0 };

function somar(linhas: readonly (LinhaDaFolha | Totais)[]): Totais {
  return linhas.reduce<Totais>(
    (s, l) => ({
      vlTotal: s.vlTotal + l.vlTotal,
      peso: s.peso + ("pesoBruto" in l ? l.pesoBruto : l.peso),
      volume: s.volume + l.volume,
      bnfDin: s.bnfDin + l.bnfDin,
      bnfMerc: s.bnfMerc + l.bnfMerc,
      subTotal: s.subTotal + l.subTotal,
    }),
    ZERO,
  );
}

/** Agrupa preservando a ordem de chegada de cada chave. */
function agrupar<T>(lista: readonly T[], chave: (x: T) => string): T[][] {
  const grupos = new Map<string, T[]>();
  for (const x of lista) {
    const k = chave(x);
    const g = grupos.get(k);
    if (g) g.push(x);
    else grupos.set(k, [x]);
  }
  return [...grupos.values()];
}

export function folhaDoPrePedido(d: ImpressaoDoPrePedido): FolhaMontada {
  const linhas: LinhaDaFolha[] = d.itens.map((i) => ({
    ...i,
    codFilial: i.codFilial.trim(),
    vlTotal: i.qtPedida * i.prCompra,
    subTotal: i.qtPedida * i.prFinal,
  }));

  // O prazo na barra FIL: só quando há mais de um plano; filial sem linha usa o do cabeçalho (P5).
  const planos = new Set(d.prazos.map((p) => p.codPlPag));
  const porFilial = planos.size > 1 ? new Map(d.prazos.map((p) => [p.codFilial.trim(), p.descricao])) : null;

  const fornecedores = agrupar(linhas, (l) => String(l.codFornec ?? "")).map((doFornec): BlocoDoFornecedor => ({
    codFornec: doFornec[0]!.codFornec,
    fornecedor: doFornec[0]!.fornecedor ?? "",
    filiais: agrupar(doFornec, (l) => l.codFilial).map((itens): BlocoDaFilial => {
      const i0 = itens[0]!;
      return {
        codFilial: i0.codFilial,
        razao: i0.razaoFilial ?? "",
        cnpj: i0.cnpjFilial ?? "",
        prazo: porFilial ? (porFilial.get(i0.codFilial) ?? d.prazo) : null,
        itens,
        totais: somar(itens),
      };
    }),
  }));

  const totalFinal = somar(linhas);
  return { cancelado: d.posicao.trim() === "C", fornecedores, totalFinal, total: totalFinal.subTotal };
}

const formato = (casas: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const SEIS = formato(6);
const DUAS = formato(2);
const INTEIRO = formato(0);

/** Preço com 6 casas, como a 9815: 7,219839. */
export const preco6 = (n: number) => SEIS.format(n);
/** Valor, peso e volume com 2 casas: 1.371,63. */
export const valor2 = (n: number) => DUAS.format(n);
/** Quantidade inteira: 100. */
export const qtd = (n: number) => INTEIRO.format(n);
