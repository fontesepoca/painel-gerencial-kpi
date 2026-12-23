/**
 * As métricas que a pessoa escolheu para a comparação de períodos, lembradas no banco por usuário
 * (ESPECIFICACAO_COMPARATIVO §5.6; docs/plataforma/PREFERENCIAS.md). Sem React e sem rede: a
 * instância, com o `GET` e o `POST` de verdade, mora em `hooks/useColunasDoComparativo.ts`.
 */

/** As chaves escolhidas; `null` = nunca escolheu, ou restaurou o padrão. */
export type Escolha = readonly string[] | null;

/** O corpo do `POST`. `null` apaga a chave no banco (`JSON_MERGEPATCH`): volta a valer o padrão. */
export interface TrechoDoComparativo {
  comparativo: { colunas: Escolha };
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * A escolha guardada no documento da tela, ou `null`. O documento é do banco e pode ser de outra
 * versão: o que não for uma lista de textos é ignorado. Chave que não existe mais não sai aqui —
 * quem sabe quais existem é a apuração (`metricasVisiveis`).
 */
export function lerColunas(documento: unknown): Escolha {
  if (!ehObjeto(documento) || !ehObjeto(documento.comparativo)) return null;
  const { colunas } = documento.comparativo;
  if (!Array.isArray(colunas)) return null;
  const chaves = [...new Set(colunas.filter((c): c is string => typeof c === "string" && c !== ""))];
  return chaves.length === 0 ? null : chaves;
}

const mesma = (a: Escolha, b: Escolha): boolean =>
  a === b || (a !== null && b !== null && a.length === b.length && a.every((c, i) => c === b[i]));

export interface LojaDasColunas {
  /** A escolha atual; o mesmo objeto enquanto nada muda (o `useSyncExternalStore` compara por identidade). */
  ler: () => Escolha;
  inscrever: (ouvinte: () => void) => () => void;
  /** O clique: vale na hora, e vai ao banco se difere do que ele tem. */
  mudar: (escolha: Escolha) => void;
  /** O que veio do banco, uma vez por `chave` (base:matrícula). */
  carregar: (chave: string, documento: unknown) => void;
  jaCarregou: (chave: string) => boolean;
}

/**
 * A escolha, fora do React, como a loja da Exibição da DRE. Antes de o banco responder nada é
 * gravado; o clique dado nesse meio-tempo vence a carga, e é gravado nela.
 */
export function criarLojaDasColunas(gravar: (trecho: TrechoDoComparativo) => void): LojaDasColunas {
  let atual: Escolha = null;
  let noBanco: Escolha = null;
  let carregadoPara: string | null = null;
  let clicou = false;
  const ouvintes = new Set<() => void>();

  const trocar = (escolha: Escolha) => {
    if (mesma(atual, escolha)) return;
    atual = escolha;
    for (const ouvinte of ouvintes) ouvinte();
  };
  const gravarSeMudou = () => {
    if (mesma(atual, noBanco)) return;
    noBanco = atual;
    gravar({ comparativo: { colunas: atual } });
  };

  return {
    ler: () => atual,
    inscrever: (ouvinte) => {
      ouvintes.add(ouvinte);
      return () => {
        ouvintes.delete(ouvinte);
      };
    },
    mudar: (escolha) => {
      trocar(escolha);
      if (carregadoPara === null) clicou = true;
      else gravarSeMudou();
    },
    carregar: (chave, documento) => {
      if (carregadoPara === chave) return;
      carregadoPara = chave;
      noBanco = lerColunas(documento);
      if (clicou) gravarSeMudou();
      else trocar(noBanco);
      clicou = false;
    },
    jaCarregou: (chave) => carregadoPara === chave,
  };
}
