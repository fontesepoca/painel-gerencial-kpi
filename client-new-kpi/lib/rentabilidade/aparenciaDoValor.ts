import type { ItemDaConta } from "@/types/rentabilidade";

/**
 * O ícone e a cor de cada valor das colunas calculadas (ESPECIFICACAO_COLUNAS_CALCULADAS §7). **A cor diz o que o valor é**, e nunca
 * sozinha: o nome está sempre ao lado. O âmbar fica fora daqui, porque é das operações. Puro, para o `rt29`; os desenhos estão em
 * `app/rentabilidade/IconesDaConta.tsx`, e as cores, nos tokens `--tom-*` do `globals.css`.
 */

/** Dinheiro que entra, dinheiro que sai (desconto, devolução, imposto, custo), medida (quantidade, peso, prazo) e contagem. */
export type Tom = "entra" | "sai" | "medida" | "contagem" | "neutro";

export type IconeDoValor =
  | "cedula"
  | "moedas"
  | "subida"
  | "porcento"
  | "etiqueta"
  | "retorno"
  | "imposto"
  | "carrinho"
  | "presente"
  | "calendario"
  | "caixas"
  | "caixa"
  | "peso"
  | "pessoas"
  | "loja"
  | "cracha"
  | "caminhao"
  | "mapa"
  | "produtos"
  | "prateleira"
  | "fabrica"
  | "cartao"
  | "pedido"
  | "nota"
  | "numero";

export interface Aparencia {
  tom: Tom;
  icone: IconeDoValor;
}

const COLUNAS: Record<string, [Tom, IconeDoValor]> = {
  RECEITA_BRUTA: ["entra", "cedula"],
  RECEITA_LIQUIDA: ["entra", "moedas"],
  LB: ["entra", "subida"],
  PERC_LB: ["entra", "porcento"],
  MKP: ["entra", "porcento"],
  ABAT_DESC: ["sai", "etiqueta"],
  Perc_Desc: ["sai", "porcento"],
  DEVOLUCAO: ["sai", "retorno"],
  Perc_Dev: ["sai", "porcento"],
  VLST_LIQ: ["sai", "imposto"],
  VLCBS_LIQ: ["sai", "imposto"],
  VLIBS_LIQ: ["sai", "imposto"],
  CMV: ["sai", "carrinho"],
  CMV_DEV: ["sai", "carrinho"],
  CMV_LIQ: ["sai", "carrinho"],
  liv_deb: ["sai", "presente"],
  PzMedio: ["medida", "calendario"],
  QDE: ["medida", "caixas"],
  QDECX: ["medida", "caixa"],
  QDE_DEV: ["medida", "retorno"],
  QDE_BNF: ["medida", "presente"],
  pesobruto: ["medida", "peso"],
};

const CONTAGENS: Record<string, IconeDoValor> = {
  CODCLI: "pessoas",
  CODCLIPRINC: "pessoas",
  CODRAMO: "loja",
  CODGERENTE: "cracha",
  CODGA: "cracha",
  CODRCA: "cracha",
  COD_COMPRADOR: "cracha",
  CODCIDADE: "mapa",
  CODPRACA: "mapa",
  NUMREGIAO: "mapa",
  UF: "mapa",
  CODROTA: "caminhao",
  CODMOTORISTA: "caminhao",
  CODPROD: "produtos",
  CODEPTO: "prateleira",
  CODSEC: "prateleira",
  CODCATEGORIA: "prateleira",
  CODSUBCATEGORIA: "prateleira",
  CODFORNEC: "fabrica",
  COD_FORN_PRINC: "fabrica",
  CODCOB: "cartao",
  CODPLPAG: "cartao",
  NUMPED: "pedido",
  NUMNOTA: "nota",
  CODEMITENTE: "nota",
};

const NEUTRA: Aparencia = { tom: "neutro", icone: "numero" };

export function aparenciaDoValor(item: ItemDaConta): Aparencia {
  if (item.tipo === "contagem") return { tom: "contagem", icone: CONTAGENS[item.valor] ?? "numero" };
  const daColuna = item.tipo === "coluna" ? COLUNAS[item.valor] : undefined;
  return daColuna ? { tom: daColuna[0], icone: daColuna[1] } : NEUTRA;
}

/** A coluna pronta leva o ícone do primeiro valor da conta. `null`: a web não lê a conta dela. */
export function aparenciaDaColuna(itens: readonly ItemDaConta[] | null): Aparencia {
  const primeiro = itens?.find((i) => i.tipo === "coluna" || i.tipo === "contagem");
  return primeiro ? aparenciaDoValor(primeiro) : NEUTRA;
}
