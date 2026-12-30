import { ajusteVazio } from "@/lib/simuladorPreco";
import { PREFIXO_DA_SIMULACAO_ANTIGA } from "@/lib/chavesPorBase";
import type { AjusteDaLinha, TotaisPorFamilia } from "@/types/simulador-preco";

/**
 * O rascunho da simulação (spec 2026-12-17-simulador-sem-salvar-simulacao, que revê a
 * 2026-11-23-simulador-salvar-limpar).
 *
 * As edições dos produtos da consulta, os totais da negociação e os produtos novos ficam num
 * RASCUNHO, só na memória da aba. Até 17/12/2026 o "Salvar simulação" os levava ao localStorage;
 * desde então nada vai ao navegador (regra do Dev), e quem quer guardar passa ao modo Compra e põe
 * no carrinho (Gabriel). O F5 perde o rascunho, com o aviso antes. Aqui mora só a lógica pura,
 * conferida pelo sp13: a tela chama estas funções.
 *
 * Em PL/SQL: uma tabela temporária que nunca recebe o MERGE.
 */

/** Por consulta (`chaveDaConsulta`), e dentro dela por linha (`chaveDaLinha`). */
export type AjustesPorConsulta = Record<string, Record<string, AjusteDaLinha>>;

/**
 * Os totais da negociação (spec 2026-12-01-simulador-totais-da-negociacao): por consulta e, dentro
 * dela, por família de fornecedor. O mesmo formato das edições — por isso `ajustesNaTela`,
 * `ajustesDasConsultas` e `contarPendencias` servem aos dois (Gabriel, 01/12/2026).
 */
export type TotaisPorConsulta = Record<string, TotaisPorFamilia>;

/**
 * A consulta que a simulação acompanha: filial e região. O fornecedor saiu da chave em
 * 24/11/2026 (Gabriel, spec 2026-11-24-simulador-varios-fornecedores): o filtro de fornecedor só
 * escolhe quais produtos aparecem, e os números do produto não dependem dele. Assim a edição
 * acompanha o produto em qualquer combinação de fornecedores.
 */
export const chaveDaConsulta = (codFilial: string, numRegiao: number) => `${codFilial}|${numRegiao}`;

/** O que a tela mostra de uma consulta: o rascunho dela, ou nada. */
export function ajustesNaTela<T>(
  rascunhos: Record<string, Record<string, T>>,
  consulta: string | null,
): Record<string, T> {
  if (consulta === null) return {};
  return rascunhos[consulta] ?? {};
}

/** Uma cópia com o ajuste da linha trocado. `undefined` ou ajuste vazio apaga a linha. */
export function trocarAjuste(
  daConsulta: Record<string, AjusteDaLinha>,
  chave: string,
  novo: AjusteDaLinha | undefined,
): Record<string, AjusteDaLinha> {
  const copia = { ...daConsulta };
  if (novo === undefined || ajusteVazio(novo)) {
    delete copia[chave];
  } else {
    copia[chave] = novo;
  }
  return copia;
}

/** JSON com as chaves em ordem, para comparar ajustes pelo conteúdo e não pela ordem. */
export function textoEstavel(valor: unknown): string {
  return JSON.stringify(valor, (_, v: unknown) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );
}

/**
 * Quantas linhas de `rascunhos` diferem de `salvos`, somando as consultas. Editar e depois
 * desfazer NÃO conta: o contador tem de voltar a zero. A tela compara com o nada (`{}`) para o
 * aviso ao sair; a alteração do pré-pedido compara com as qtd. gravadas (`gradeDaAlteracaoMudou`).
 */
export function contarPendencias<T>(
  salvos: Record<string, Record<string, T>>,
  rascunhos: Record<string, Record<string, T>>,
): number {
  let total = 0;
  for (const [consulta, rascunho] of Object.entries(rascunhos)) {
    const salvo = salvos[consulta] ?? {};
    const linhas = new Set([...Object.keys(salvo), ...Object.keys(rascunho)]);
    for (const linha of linhas) {
      if (textoEstavel(salvo[linha]) !== textoEstavel(rascunho[linha])) total++;
    }
  }
  return total;
}

// ── Várias filiais (spec 2026-12-01-simulador-varias-filiais) ─────────────────────────────────
// A chave do rascunho: edições e totais continuam por consulta (`filial|região`). Cada
// linha da grade é produto × filial e lê/grava na consulta da SUA filial. A tela junta as duas
// partes numa chave só, `7|90@49555|10`, porque o mesmo produto aparece uma vez por filial.

/** A consulta (`filial|região`) da filial de uma linha, pelas regiões da resposta. Nula se a filial não veio. */
export function consultaDaLinha(
  codFilial: string | null,
  regioes: readonly { codFilial: string; numRegiao: number }[],
): string | null {
  if (codFilial === null) return null;
  const regiao = regioes.find((r) => r.codFilial.trim() === codFilial.trim());
  return regiao ? chaveDaConsulta(regiao.codFilial.trim(), regiao.numRegiao) : null;
}

/** A chave de uma linha NA TELA: a consulta da filial e a chave da linha (`chaveDaLinha`). */
export const chaveNaTela = (consulta: string, linha: string) => `${consulta}@${linha}`;

/** Desfaz a {@link chaveNaTela}. Nula para uma chave sem consulta (produto novo). */
export function lerChaveNaTela(chave: string): { consulta: string; linha: string } | null {
  const i = chave.indexOf("@");
  return i < 0 ? null : { consulta: chave.slice(0, i), linha: chave.slice(i + 1) };
}

/** O que a tela mostra de CADA consulta (o rascunho dela, ou nada), sem repetir consulta. */
export function ajustesDasConsultas<T>(
  rascunhos: Record<string, Record<string, T>>,
  consultas: readonly string[],
): Record<string, Record<string, T>> {
  return Object.fromEntries([...new Set(consultas)].map((c) => [c, ajustesNaTela(rascunhos, c)]));
}

/** As linhas de todas as consultas numa lista só, pela {@link chaveNaTela}. */
export function achatarNaTela<T>(porConsulta: Record<string, Readonly<Record<string, T>>>): Record<string, T> {
  const resultado: Record<string, T> = {};
  for (const [consulta, linhas] of Object.entries(porConsulta)) {
    for (const [linha, valor] of Object.entries(linhas)) resultado[chaveNaTela(consulta, linha)] = valor;
  }
  return resultado;
}
// ── As simulações salvas antes de 17/12/2026 ──────────────────────────────────────────────────

/** O pedaço do navegador que a limpeza usa: o `localStorage` serve, e o teste passa um de mentira. */
export interface ArmazenamentoQueApaga {
  readonly length: number;
  key(indice: number): string | null;
  removeItem(chave: string): void;
}

/**
 * Apaga do navegador as simulações que o "Salvar simulação" gravou (todas as bases e matrículas:
 * sem o botão, esse dado não serve a ninguém). O carrinho e a ordem do DRE têm outro prefixo e
 * ficam. Devolve quantas apagou; com o armazenamento bloqueado, 0 e nada quebra.
 */
export function apagarSimulacoesAntigas(armazenamento?: ArmazenamentoQueApaga): number {
  try {
    // Sem argumento, o do navegador. Dentro do `try`: ler o `localStorage` já falha quando bloqueado.
    armazenamento ??= globalThis.localStorage;
    if (!armazenamento) return 0;
    const antigas: string[] = [];
    for (let i = 0; i < armazenamento.length; i++) {
      const chave = armazenamento.key(i);
      if (chave?.startsWith(PREFIXO_DA_SIMULACAO_ANTIGA)) antigas.push(chave);
    }
    // Junta antes e apaga depois: apagar durante a volta muda os índices.
    for (const chave of antigas) armazenamento.removeItem(chave);
    return antigas.length;
  } catch {
    return 0;
  }
}
