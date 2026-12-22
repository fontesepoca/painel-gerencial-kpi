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
  const trechos: string[] = [];

  const filiais = filtro.filiais.length;
  trechos.push(filiais === 1 ? `Filial ${filtro.filiais[0]}` : filiais === 0 ? "Nenhuma filial" : `${filiais} filiais`);

  if (filtro.inicio && filtro.fim) trechos.push(periodo(filtro.inicio, filtro.fim));

  trechos.push(rotuloDoTipo(filtro.tipoAnalise));

  const porChave = new Map(opcoes.dimensoes.map((d) => [d.chave, d]));
  const agrupamentos = [...filtro.agrupamentos]
    .sort((a, b) => (porChave.get(a)?.posicao ?? Infinity) - (porChave.get(b)?.posicao ?? Infinity))
    .map((c) => porChave.get(c)?.rotulo ?? c);
  if (agrupamentos.length > 0) trechos.push(`por ${lista(agrupamentos)}`);

  if (percentualDespesas !== null) trechos.push(`%Despesas ${TRES_CASAS.format(percentualDespesas)}`);
  if (estoqueApuradoEm) trechos.push(`estoque de ${dataBr(estoqueApuradoEm)}`);

  return trechos.join(" · ");
}
