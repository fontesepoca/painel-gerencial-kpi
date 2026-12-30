import { caixasDasUnidades } from "@/lib/caixasNegociadas";
import { INTEIRO, MOEDA, PERCENTUAL_2, data, nomeSeguro, num, txt, type Celula, type Estilo, type Planilha } from "@/lib/excel";
import { folhaDoPrePedido, somarLinhas, type LinhaDaFolha, type Totais } from "@/lib/impressaoDoPrePedido";
import { nomeDaPosicao } from "@/lib/prePedido";
import type { ImpressaoDoPrePedido } from "@/types/pre-pedido";
import type { TermosDoPrePedido } from "@/types/termo";

/**
 * O pré-pedido em Excel (spec 2026-12-30-simulador-exportar-excel), pelo mesmo `lib/excel.ts` do DRE. As contas são as da
 * folha impressa ({@link folhaDoPrePedido}): o papel e a planilha não podem discordar. Teste: sp115.
 *
 * Duas abas: "Itens", uma linha por produto e filial, SEM total no fim (um filtro ou uma tabela dinâmica o somaria em
 * dobro), e "Pré-pedido", com o cabeçalho e os totais por filial.
 *
 * Sem margem e sem preço de venda: o arquivo pode ir para o fornecedor. O que não se sabe sai VAZIO, e não zero nem "—".
 */

const PRECO_6 = "#,##0.000000";
const VERBA_4 = "#,##0.0000";
/** Sem ponto de milhar: é código, e o PROCV procura o número. */
const CODIGO = "0";

/** As cores do Excel do detalhamento (`exportarExcelDetalhe.ts`). */
const COR = { texto: "#0F172A", negativo: "#BE123C", cabecalho: "#F1F5F9", zebra: "#F8F9FA", divisor: "#E7E8EA", divisorForte: "#B6B9C0" } as const;

interface Coluna<T> {
  titulo: string;
  largura: number;
  /** Alinha à direita, mesmo quando a coluna inteira sai vazia. */
  numerica: boolean;
  celula: (x: T) => Celula;
}

const texto = <T,>(titulo: string, largura: number, valor: (x: T) => string | null): Coluna<T> => ({
  titulo,
  largura,
  numerica: false,
  celula: (x) => txt(valor(x)),
});
const numero = <T,>(titulo: string, largura: number, formato: string, valor: (x: T) => number | null): Coluna<T> => ({
  titulo,
  largura,
  numerica: true,
  celula: (x) => num(valor(x), formato),
});

/** A caixa do cadastro. Sem ela não há como contar caixas: vazio, e não 1 como na grade. */
const caixaDe = (l: LinhaDaFolha) => (l.qtUnitCx != null && l.qtUnitCx >= 1 ? l.qtUnitCx : null);
function caixasDe(l: LinhaDaFolha): number | null {
  const caixa = caixaDe(l);
  return caixa === null ? null : caixasDasUnidades(l.qtPedida, caixa);
}

/** De 8 a 14 dígitos, do EAN-8 ao DUN-14. No cadastro há números menores (sp114), que não são código de barras: vazio. */
const codigoDeBarras = (l: LinhaDaFolha) => (/^\d{8,14}$/.test(String(l.codBarras ?? "")) ? l.codBarras : null);

const COLUNAS_DOS_ITENS: readonly Coluna<LinhaDaFolha>[] = [
  texto("Filial", 8, (l) => l.codFilial),
  // Os números daqui ficam à esquerda: à direita, cada um gruda na coluna seguinte.
  { titulo: "Item", largura: 7, numerica: false, celula: (l) => num(l.nroItem, INTEIRO) },
  { titulo: "Código interno", largura: 13, numerica: false, celula: (l) => num(l.codProd, CODIGO) },
  // Texto, porque tem letra e zero na frente.
  texto("Código de fábrica", 16, (l) => l.codFab?.trim() ?? null),
  { titulo: "Código de barras", largura: 16, numerica: false, celula: (l) => num(codigoDeBarras(l), CODIGO) },
  texto("Produto", 50, (l) => l.descricao),
  numero("Qt unid. cx", 10, INTEIRO, caixaDe),
  // A caixa que não fecha mostra a fração; a fechada, só o inteiro.
  { titulo: "Caixas", largura: 10, numerica: true, celula: (l) => num(caixasDe(l), Number.isInteger(caixasDe(l)) ? INTEIRO : MOEDA) },
  numero("Qtde comprada", 14, INTEIRO, (l) => l.qtPedida),
  numero("NET (sem ST)", 13, PRECO_6, (l) => l.prNet),
  numero("Preço unit.", 13, PRECO_6, (l) => l.prCompra),
  numero("Vl. total", 15, MOEDA, (l) => l.vlTotal),
  numero("Un. bonificadas", 14, INTEIRO, (l) => l.bonifUn),
  numero("Bonificação (R$)", 15, MOEDA, (l) => l.bonifValor),
  numero("Bonificação (%)", 14, PERCENTUAL_2, (l) => l.bonifPct),
  numero("Verba (R$)", 13, MOEDA, (l) => l.verbaValor),
  numero("Verba (%)", 10, PERCENTUAL_2, (l) => l.verbaPct),
  numero("Sell in (%)", 10, PERCENTUAL_2, (l) => l.sellInPct),
  numero("Sell out (%)", 10, PERCENTUAL_2, (l) => l.sellOutPct),
  numero("Verba total (%)", 11, PERCENTUAL_2, (l) => l.verbaTotalPct),
  numero("Verba (R$/un)", 13, VERBA_4, (l) => l.verbaFixa),
  numero("Peso (kg)", 12, MOEDA, (l) => l.pesoBruto),
  numero("Volume", 10, MOEDA, (l) => l.volume),
];

/** Uma filial do quadro da aba "Pré-pedido"; o TOTAL usa o mesmo formato, sem razão, CNPJ e prazo. */
interface LinhaDaFilial {
  filial: string;
  razao: string | null;
  cnpj: string | null;
  prazo: string | null;
  qtde: number;
  totais: Totais;
}

const COLUNAS_DAS_FILIAIS: readonly Coluna<LinhaDaFilial>[] = [
  texto("Filial", 20, (f) => f.filial),
  texto("Razão social", 46, (f) => f.razao),
  texto("CNPJ", 18, (f) => f.cnpj),
  texto("Prazo", 24, (f) => f.prazo),
  numero("Qtde comprada", 14, INTEIRO, (f) => f.qtde),
  numero("Vl. total", 16, MOEDA, (f) => f.totais.vlTotal),
  numero("Un. bonificadas", 14, INTEIRO, (f) => f.totais.bonifUn),
  numero("Bonificação (R$)", 15, MOEDA, (f) => f.totais.bonifValor),
  numero("Bonificação (%)", 14, PERCENTUAL_2, (f) => f.totais.bonifPct),
  numero("Verba (R$)", 14, MOEDA, (f) => f.totais.verbaValor),
  numero("Peso (kg)", 12, MOEDA, (f) => f.totais.peso),
  numero("Volume", 10, MOEDA, (f) => f.totais.volume),
];

const alinhar = (c: Coluna<never>) => (c.numerica ? ("direita" as const) : ("esquerda" as const));

const titulos = <T,>(colunas: readonly Coluna<T>[]): Celula[] =>
  colunas.map((c) => ({
    ...txt(c.titulo),
    s: {
      negrito: true, cor: COR.texto, fundo: COR.cabecalho, tamanho: 9, alinhar: alinhar(c), quebrar: true,
      borda: { baixo: { peso: "fina", cor: COR.divisorForte } },
    } satisfies Estilo,
  }));

const corpo = <T,>(colunas: readonly Coluna<T>[], linhas: readonly T[]): Celula[][] =>
  linhas.map((x, i) =>
    colunas.map((c) => {
      const celula = c.celula(x);
      return {
        ...celula,
        s: {
          cor: typeof celula.v === "number" && celula.v < 0 ? COR.negativo : COR.texto,
          fundo: i % 2 === 0 ? COR.zebra : undefined,
          alinhar: alinhar(c),
          borda: { baixo: { peso: "fina", cor: COR.divisor } },
        } satisfies Estilo,
      };
    }),
  );

function abaDosItens(linhas: readonly LinhaDaFolha[]): Planilha {
  return {
    aba: "Itens",
    matriz: [titulos(COLUNAS_DOS_ITENS), ...corpo(COLUNAS_DOS_ITENS, linhas)],
    larguras: COLUNAS_DOS_ITENS.map((c) => c.largura),
    // Até o Produto: com a rolagem para a direita, continua claro de que linha é o número.
    congelar: { colunas: 6, linhas: 1 },
  };
}

function abaDoPrePedido(d: ImpressaoDoPrePedido, linhas: readonly LinhaDaFolha[], motivo: string | null): Planilha {
  const campo = (rotulo: string, celula: Celula): Celula[] => [
    { ...txt(rotulo), s: { negrito: true, cor: COR.texto, alinhar: "esquerda" } },
    { ...celula, s: { cor: COR.texto, alinhar: "esquerda" } },
  ];
  const posicao = d.posicao.trim();
  const cabecalho = [
    campo("Pré-pedido", num(d.codPrePedido, CODIGO)),
    campo("Posição", txt(posicao === "C" ? "CANCELADO" : nomeDaPosicao(posicao))),
    campo("Fornecedor", txt(d.fornecedorDoCabecalho)),
    campo("Comprador", txt(d.comprador)),
    campo("Emissão", data(d.dtLanc)),
    campo("Prazo", txt(d.prazo)),
    ...d.obs.map((o, i) => campo(i === 0 ? "Observações" : "", txt(o))),
    ...(motivo === null ? [] : [campo("Bonificação e verba", txt(motivo))]),
  ];

  const prazos = new Map(d.prazos.map((p) => [p.codFilial.trim(), p.descricao]));
  const porFilial = new Map<string, LinhaDaFolha[]>();
  for (const l of linhas) porFilial.set(l.codFilial, [...(porFilial.get(l.codFilial) ?? []), l]);
  const qtde = (ls: readonly LinhaDaFolha[]) => ls.reduce((s, l) => s + l.qtPedida, 0);

  // Uma linha por filial, mesmo com vários fornecedores, na ordem numérica do código.
  const filiais = [...porFilial]
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([filial, ls]): LinhaDaFilial => ({
      filial,
      razao: ls[0]?.razaoFilial ?? null,
      cnpj: ls[0]?.cnpjFilial ?? null,
      prazo: prazos.get(filial) ?? d.prazo,
      qtde: qtde(ls),
      totais: somarLinhas(ls),
    }));
  const total: LinhaDaFilial = { filial: "TOTAL", razao: null, cnpj: null, prazo: null, qtde: qtde(linhas), totais: somarLinhas(linhas) };
  const linhaDoTotal = COLUNAS_DAS_FILIAIS.map((c): Celula => ({
    ...c.celula(total),
    s: { negrito: true, cor: COR.texto, alinhar: alinhar(c), borda: { cima: { peso: "grossa", cor: COR.divisorForte } } },
  }));

  return {
    aba: "Pré-pedido",
    matriz: [...cabecalho, [], titulos(COLUNAS_DAS_FILIAIS), ...corpo(COLUNAS_DAS_FILIAIS, filiais), linhaDoTotal],
    larguras: COLUNAS_DAS_FILIAIS.map((c) => c.largura),
  };
}

/** As duas abas. `leitura` é a resposta da rota do termo: sem termo, vem o motivo. */
export function planilhasDoPrePedido(d: ImpressaoDoPrePedido, leitura: Pick<TermosDoPrePedido, "motivo" | "termos">): Planilha[] {
  const folha = folhaDoPrePedido(d, leitura.termos);
  const linhas = folha.fornecedores.flatMap((f) => f.filiais.flatMap((b) => b.itens));
  return [abaDosItens(linhas), abaDoPrePedido(d, linhas, leitura.motivo)];
}

/** `Pre-pedido_epoca_44274_COLGATE.xlsx`. O ID da base entra como no arquivo do DRE: o número se repete entre as bases. */
export function nomeDaPlanilha(d: ImpressaoDoPrePedido, baseId: string): string {
  const fornecedor = nomeSeguro(d.fornecedorDoCabecalho.replace(/^\d+-/, "").replace(/\//g, "-"));
  const partes = ["Pre-pedido", baseId, String(d.codPrePedido), d.posicao.trim() === "C" ? "CANCELADO" : "", fornecedor];
  return `${partes.filter((p) => p !== "").join("_")}.xlsx`;
}
