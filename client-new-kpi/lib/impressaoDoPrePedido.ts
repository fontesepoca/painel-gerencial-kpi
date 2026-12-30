import { textoDaVerba, totaisDoTermo } from "@/lib/carrinho";
import { itemParaOPapel } from "@/lib/termoGravado";
import { verbaTotalPct } from "@/lib/verbaTotal";
import type { ImpressaoDoPrePedido, ItemDaImpressao } from "@/types/pre-pedido";
import type { TermoImpresso } from "@/types/termo";

/**
 * A folha do pré-pedido, agrupada e somada (spec 2026-12-17-simulador-imprimir-pre-pedido). Função pura,
 * conferida pela sp73 com os números da foto da 9815 do 44272.
 *
 * A ordem é a do SQL do tracer (fornecedor, filial em ordem NUMÉRICA, descrição), que a rota já
 * devolve: aqui só se agrupa na ordem de chegada, sem reordenar. Reordenar no navegador trocaria a ordem
 * do Oracle (NULLs no fim, comparação binária) pela do ICU (revisão final, 17/12/2026). As somas
 * usam os valores crus e só arredondam ao mostrar: somar o que já foi arredondado erra o centavo.
 * Em PL/SQL seria um `GROUP BY ROLLUP` (fornecedor, filial) sobre o `SELECT` dos itens.
 *
 * A bonificação e a verba vêm do TERMO GRAVADO (Gabriel, 30/12/2026; DIVERGENCIAS.md, 29), pelas mesmas contas
 * dele. `BNFMERC` e `BNFDIN` são gravadas 0 pela web (D4), e por isso a folha saía com 0,00.
 */

/** Nulo = não se sabe (sem termo gravado), e a folha mostra "—"; zero = gravado sem bonificação ou sem verba. */
interface Negociacao {
  bonifUn: number | null;
  /** Bonificadas × custo de compra, como o "Total de Bonificação" do termo. */
  bonifValor: number | null;
  /** Compradas × custo de compra: a base do %. Não é o Vl.Total, que leva o IPI, e a bonificação não leva. */
  compraValor: number | null;
  /** `bonifValor` ÷ `compraValor`. No item, é o mesmo que bonificadas ÷ compradas. */
  bonifPct: number | null;
  verbaValor: number | null;
}

export interface Totais extends Negociacao {
  vlTotal: number;
  peso: number;
  volume: number;
  subTotal: number;
}

/** O item com as contas da linha: Vl.Total = qtd × Pr.Unit; SubTotal = qtd × Preço final. */
export type LinhaDaFolha = ItemDaImpressao &
  Negociacao & {
    vlTotal: number;
    subTotal: number;
    /** A verba como foi digitada: "5,00% + R$ 0,0500", com as partes quando há sell in ou sell out. */
    verbaDigitada: string | null;
    /** As partes dela, em número, para a planilha. */
    verbaPct: number | null;
    sellInPct: number | null;
    sellOutPct: number | null;
    verbaTotalPct: number | null;
    verbaFixa: number | null;
  };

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

/** Como o `SUM` do Oracle: ignora os nulos, e só é nulo quando todos são. */
function soma(valores: readonly (number | null)[]): number | null {
  return valores.reduce<number | null>((s, v) => (v === null ? s : (s ?? 0) + v), null);
}

const pctDe = (valor: number | null, base: number | null) => (valor === null || !base ? null : (valor / base) * 100);

export function somarLinhas(linhas: readonly LinhaDaFolha[]): Totais {
  const bonifValor = soma(linhas.map((l) => l.bonifValor));
  const compraValor = soma(linhas.map((l) => l.compraValor));
  return {
    vlTotal: linhas.reduce((s, l) => s + l.vlTotal, 0),
    peso: linhas.reduce((s, l) => s + l.pesoBruto, 0),
    volume: linhas.reduce((s, l) => s + l.volume, 0),
    bonifUn: soma(linhas.map((l) => l.bonifUn)),
    bonifValor,
    compraValor,
    bonifPct: pctDe(bonifValor, compraValor),
    verbaValor: soma(linhas.map((l) => l.verbaValor)),
    subTotal: linhas.reduce((s, l) => s + l.subTotal, 0),
  };
}

type NegociacaoDaLinha = Omit<LinhaDaFolha, keyof ItemDaImpressao | "vlTotal" | "subTotal">;

/** O que foi negociado em cada produto de cada filial, pelas contas do termo. */
function negociados(termos: readonly TermoImpresso[]): Map<string, NegociacaoDaLinha> {
  return new Map(
    termos.flatMap((t) =>
      t.itens.map((i) => {
        const totais = totaisDoTermo([itemParaOPapel(i, t)]);
        return [
          `${t.codFilial.trim()}|${i.codProd}`,
          {
            bonifUn: totais.qtdBonificada,
            bonifValor: totais.bonificacaoValor,
            compraValor: totais.totalBruto,
            bonifPct: pctDe(totais.bonificacaoValor, totais.totalBruto),
            verbaValor: totais.verbas,
            verbaDigitada: textoDaVerba(i, { pct: pct2, fixa: (n) => `R$\u00a0${QUATRO.format(n)}`, nenhuma: pct2(0) }),
            verbaPct: i.verbaPct,
            sellInPct: i.sellInPct ?? 0,
            sellOutPct: i.sellOutPct ?? 0,
            verbaTotalPct: verbaTotalPct(i),
            verbaFixa: i.verbaFixa,
          },
        ] as const;
      }),
    ),
  );
}

/** Sem termo, só o que a 9815 tiver gravado: 0 nas colunas dela não quer dizer que não houve bonificação. */
const semTermo = (i: ItemDaImpressao): NegociacaoDaLinha => ({
  bonifUn: null,
  bonifValor: i.bnfMerc > 0 ? i.bnfMerc : null,
  compraValor: null,
  bonifPct: null,
  verbaValor: i.bnfDin > 0 ? i.bnfDin : null,
  verbaDigitada: null,
  verbaPct: null,
  sellInPct: null,
  sellOutPct: null,
  verbaTotalPct: null,
  verbaFixa: null,
});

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

export function folhaDoPrePedido(d: ImpressaoDoPrePedido, termos: readonly TermoImpresso[] = []): FolhaMontada {
  const doTermo = negociados(termos);
  const linhas: LinhaDaFolha[] = d.itens.map((i) => {
    const codFilial = i.codFilial.trim();
    const chave = `${codFilial}|${i.codProd}`;
    const negociado = doTermo.get(chave) ?? semTermo(i);
    // Sai do mapa: produto repetido na filial não soma a negociação duas vezes.
    doTermo.delete(chave);
    return {
      ...i,
      ...negociado,
      codFilial,
      vlTotal: i.qtPedida * i.prCompra,
      subTotal: i.qtPedida * i.prFinal,
    };
  });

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
        totais: somarLinhas(itens),
      };
    }),
  }));

  const totalFinal = somarLinhas(linhas);
  return { cancelado: d.posicao.trim() === "C", fornecedores, totalFinal, total: totalFinal.subTotal };
}

const formato = (casas: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const SEIS = formato(6);
const QUATRO = formato(4);
const DUAS = formato(2);
const INTEIRO = formato(0);

/** Preço com 6 casas, como a 9815: 7,219839. */
export const preco6 = (n: number) => SEIS.format(n);
/** Valor, peso e volume com 2 casas: 1.371,63. */
export const valor2 = (n: number) => DUAS.format(n);
/** Quantidade inteira: 100. */
export const qtd = (n: number) => INTEIRO.format(n);
/** Percentual com 2 casas, como no termo: 5,00%. */
const pct2 = (n: number) => `${valor2(n)}%`;

/** As cinco células de Bonificação e Verba, prontas. A verba digitada é de um item: no total, fica vazia. */
export function bonificacaoDaLinha(l: LinhaDaFolha | Totais) {
  const ou = (n: number | null, escrever: (n: number) => string) => (n === null ? "—" : escrever(n));
  return {
    un: ou(l.bonifUn, qtd),
    valor: ou(l.bonifValor, valor2),
    pct: ou(l.bonifPct, pct2),
    verbaValor: ou(l.verbaValor, valor2),
    verbaDigitada: "verbaDigitada" in l ? (l.verbaDigitada ?? "—") : "",
  };
}
