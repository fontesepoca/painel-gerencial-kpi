import { rotuloDoTipo } from "@/lib/rentabilidade/painel";
import type { ApuracaoRentabilidade, OpcoesRentabilidade } from "@/types/rentabilidade";

const TRES_CASAS = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/** `"2026-11-30"` (ou com hora) → `["30", "11", "2026"]`. */
function partes(iso: string): [string, string, string] {
  const [a = "", m = "", d = ""] = iso.slice(0, 10).split("-");
  return [d, m, a];
}

export function dataBr(iso: string): string {
  return partes(iso).join("/");
}

/** "01/11 a 30/11/2026"; com anos diferentes, os dois inteiros; um dia só, a data. */
export function periodo(inicio: string, fim: string): string {
  if (inicio.slice(0, 10) === fim.slice(0, 10)) return dataBr(fim);
  const [di, mi, ai] = partes(inicio);
  return ai === partes(fim)[2] ? `${di}/${mi} a ${dataBr(fim)}` : `${dataBr(inicio)} a ${dataBr(fim)}`;
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/**
 * O nome do período no cabeçalho da comparação: `nov/2026` para o mês inteiro, `2026` para o ano
 * inteiro, e as datas (`periodo`) nos demais.
 */
export function nomeCurtoDoPeriodo(inicio: string, fim: string): string {
  const [di, mi, ai] = partes(inicio);
  const [df, mf, af] = partes(fim);
  if (di === "01" && ai === af) {
    if (mi === "01" && mf === "12" && df === "31") return af;
    const ultimo = new Date(Date.UTC(Number(af), Number(mf), 0)).getUTCDate();
    if (mi === mf && Number(df) === ultimo) return `${MESES[Number(mf) - 1] ?? mf}/${af}`;
  }
  return periodo(inicio, fim);
}

/** "a", "a e b", "a, b e c". */
function lista(itens: string[]): string {
  if (itens.length <= 1) return itens.join("");
  return `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`;
}

/**
 * A legenda da barra do resultado, logo acima da grade (ESPECIFICACAO §6.1; na tarefa 20 era a
 * linha do painel recolhido):
 * `"Filial 7 · 01/11 a 30/11/2026 · Faturamento · por RCA · %Despesas 33,516 · estoque de 30/11/2026"`.
 *
 * Descreve o **`filtroAplicado`** do resultado, não o que está no cabeçalho agora: é o que a grade
 * mostra. Os agrupamentos saem na ordem do catálogo (a das colunas da grade), não na do clique.
 * Sem %Desp (sem o acesso 17) e sem estoque, os trechos somem.
 */
export function resumo(
  filtro: ApuracaoRentabilidade,
  opcoes: Pick<OpcoesRentabilidade, "dimensoes">,
  percentualDespesas: number | null,
  estoqueApuradoEm: string | null,
): string {
  return fatosDoResumo(filtro, opcoes, percentualDespesas, estoqueApuradoEm)
    .map((f) => f.texto)
    .join(" · ");
}

/** Um trecho da legenda, em duas formas: rótulo e valor (a barra do resultado) e a frase (o `resumo`). */
export interface FatoDoResumo {
  /** "Período", "Agrupado por"… — o que a barra mostra em cima, pequeno. */
  rotulo: string;
  /** "01/11 a 30/11/2026", "Filial › RCA"… — o que a barra mostra embaixo. */
  valor: string;
  /** "por Filial e RCA" — a frase do `resumo`, que continua a mesma. */
  texto: string;
}

/** Até quantas filiais a barra lista pelo código; acima disso, a quantidade. */
const FILIAIS_LISTADAS = 5;

/**
 * Os trechos do `resumo` separados em rótulo e valor ("Período" / "01/11 a 30/11/2026"). Os
 * agrupamentos vão como cadeia (`›`), como no campo "Agrupar e filtrar". Esteve na barra do
 * resultado até 22/12/2026, quando o Gabriel pediu a barra sem o que foi pedido (está no cabeçalho);
 * hoje é a base do `resumo`.
 */
export function fatosDoResumo(
  filtro: ApuracaoRentabilidade,
  opcoes: Pick<OpcoesRentabilidade, "dimensoes">,
  percentualDespesas: number | null,
  estoqueApuradoEm: string | null,
): FatoDoResumo[] {
  const fatos: FatoDoResumo[] = [];

  const filiais = filtro.filiais;
  if (filiais.length === 1) fatos.push({ rotulo: "Filial", valor: filiais[0] ?? "", texto: `Filial ${filiais[0]}` });
  else if (filiais.length === 0) fatos.push({ rotulo: "Filiais", valor: "nenhuma", texto: "Nenhuma filial" });
  else
    fatos.push({
      rotulo: "Filiais",
      valor: filiais.length <= FILIAIS_LISTADAS ? lista([...filiais]) : `${filiais.length} filiais`,
      texto: `${filiais.length} filiais`,
    });

  if (filtro.inicio && filtro.fim) {
    const p = periodo(filtro.inicio, filtro.fim);
    fatos.push({ rotulo: "Período", valor: p, texto: p });
  }

  const tipo = rotuloDoTipo(filtro.tipoAnalise);
  fatos.push({ rotulo: "Análise", valor: tipo, texto: tipo });

  const porChave = new Map(opcoes.dimensoes.map((d) => [d.chave, d]));
  const agrupamentos = [...filtro.agrupamentos]
    .sort((a, b) => (porChave.get(a)?.posicao ?? Infinity) - (porChave.get(b)?.posicao ?? Infinity))
    .map((c) => porChave.get(c)?.rotulo ?? c);
  if (agrupamentos.length > 0)
    fatos.push({ rotulo: "Agrupado por", valor: agrupamentos.join(" › "), texto: `por ${lista(agrupamentos)}` });

  if (percentualDespesas !== null) {
    const v = TRES_CASAS.format(percentualDespesas);
    fatos.push({ rotulo: "%Despesas", valor: v, texto: `%Despesas ${v}` });
  }
  if (estoqueApuradoEm) {
    const d = dataBr(estoqueApuradoEm);
    fatos.push({ rotulo: "Estoque de", valor: d, texto: `estoque de ${d}` });
  }

  return fatos;
}
