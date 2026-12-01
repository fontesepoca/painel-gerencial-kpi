import {
  type Decimal,
  ZERO,
  de,
  dividirArredondando,
  maiorQueZero,
  multiplicar,
  paraNumero,
  somar,
} from "@/lib/decimalExato";
import type {
  AjusteDaLinha,
  CamposDaReforma,
  ProdutoSimulado,
  TotaisDaFamilia,
  TotaisPorFamilia,
} from "@/types/simulador-preco";

/**
 * A bonificação e a verba TOTAIS da negociação (spec 2026-12-01-simulador-totais-da-negociacao;
 * Gabriel, 01/12/2026). Sem React: a grade (uma vez por consulta) e o quadro do produto (com os
 * valores que estão sendo digitados) chamam as mesmas funções, conferidas pela sp24.
 *
 * <b>Quem participa:</b> os ajustes da MESMA consulta (filial e região) com a mesma família de
 * fornecedor guardada (`reforma.familia`) e qtd. negociada (`qtdComprada`) maior que zero.
 *
 * <b>A divisão é pela quantidade:</b> bonificação do produto = total × negociada ÷ Σ negociadas;
 * verba fixa = total ÷ Σ negociadas (a mesma para todos). Total vazio: o produto fica como foi
 * digitado, e o total mostrado é a soma (Σ bonificadas; Σ verba fixa × negociada).
 *
 * Em SQL seria um `RATIO_TO_REPORT(negociada) OVER (PARTITION BY familia)` multiplicado pelo
 * total — a conta é a mesma, feita aqui em decimal exato.
 */

/**
 * As casas da parte de cada produto. É a ÚNICA aproximação da conta: os campos da Reforma são
 * `number`, e 10 ÷ 3 não cabe em decimal finito. As mesmas 10 casas da memória de cálculo
 * (`precoReforma.ts`). A tela mostra 3.
 */
const CASAS_DA_PARTE = 10;

/** A família de fornecedor do produto: o principal, ou o próprio fornecedor; nula sem nenhum. */
export function familiaDoProduto(p: Pick<ProdutoSimulado, "codFornec"> & { codFornecPrinc?: number | null }): number | null {
  return p.codFornecPrinc ?? p.codFornec ?? null;
}

const decimalDe = (v: number | undefined): Decimal => (v === undefined ? ZERO : de(v));

/** A negociada do ajuste, se ele participa da família (negociada > 0); senão nula. */
function negociadaNaFamilia(ajuste: AjusteDaLinha | undefined, familia: number): Decimal | null {
  const r = ajuste?.reforma;
  if (r?.familia !== familia) return null;
  const n = decimalDe(r.qtdComprada);
  return maiorQueZero(n) ? n : null;
}

export interface ResumoDaFamilia {
  /** Quantos produtos participam (negociada > 0). */
  produtos: number;
  /** Σ das negociadas dos que participam. */
  somaNegociadas: number;
  /** A bonificação total: a informada, ou a soma das bonificadas (vazia). */
  bonificacaoTotal: number;
  /** A verba total em R$: a informada, ou Σ verba fixa × negociada (vazia). */
  verbaTotal: number;
  /** O total de bonificação foi informado: a "Qtd. bonificada" de cada produto fica bloqueada. */
  bonificacaoInformada: boolean;
  /** O total de verba foi informado: a "Verba fixa (R$/un)" de cada produto fica bloqueada. */
  verbaInformada: boolean;
}

/** O resumo de uma família numa consulta: o que a faixa "Totais da negociação" mostra. */
export function resumoDaFamilia(
  ajustes: Readonly<Record<string, AjusteDaLinha>>,
  familia: number,
  totais: TotaisDaFamilia | undefined,
): ResumoDaFamilia {
  let produtos = 0;
  let soma = ZERO;
  let bonificadas = ZERO;
  let verbas = ZERO;
  for (const ajuste of Object.values(ajustes)) {
    const n = negociadaNaFamilia(ajuste, familia);
    if (n === null) continue;
    produtos++;
    soma = somar(soma, n);
    bonificadas = somar(bonificadas, decimalDe(ajuste.reforma?.qtdBonificada));
    verbas = somar(verbas, multiplicar(decimalDe(ajuste.reforma?.verbaFixa), n));
  }
  return {
    produtos,
    somaNegociadas: paraNumero(soma),
    bonificacaoTotal: totais?.bonificacao ?? paraNumero(bonificadas),
    verbaTotal: totais?.verba ?? paraNumero(verbas),
    bonificacaoInformada: totais?.bonificacao !== undefined,
    verbaInformada: totais?.verba !== undefined,
  };
}

/**
 * Os campos da Reforma que VALEM na linha `chave`: os digitados, com a parte dos totais por cima
 * quando a família tem total informado e o produto participa. Sem total a aplicar, devolve o
 * MESMO objeto do ajuste (o `memo` da linha da grade não redesenha à toa).
 */
export function camposComTotais(
  chave: string,
  ajustes: Readonly<Record<string, AjusteDaLinha>>,
  totais: Readonly<TotaisPorFamilia>,
): CamposDaReforma | undefined {
  const campos = ajustes[chave]?.reforma;
  const familia = campos?.familia;
  if (campos === undefined || familia === undefined) return campos;

  const t = totais[String(familia)];
  if (t === undefined || (t.bonificacao === undefined && t.verba === undefined)) return campos;

  const negociada = negociadaNaFamilia(ajustes[chave], familia);
  if (negociada === null) return campos;

  let soma = ZERO;
  for (const ajuste of Object.values(ajustes)) {
    const n = negociadaNaFamilia(ajuste, familia);
    if (n !== null) soma = somar(soma, n);
  }

  const efetivos: CamposDaReforma = { ...campos };
  if (t.bonificacao !== undefined) {
    // total × negociada ÷ Σ: multiplica antes de dividir, e só a divisão final arredonda.
    efetivos.qtdBonificada = paraNumero(
      dividirArredondando(multiplicar(de(t.bonificacao), negociada), soma, CASAS_DA_PARTE),
    );
  }
  if (t.verba !== undefined) {
    efetivos.verbaFixa = paraNumero(dividirArredondando(de(t.verba), soma, CASAS_DA_PARTE));
  }
  return efetivos;
}

/** Os campos que valem em cada linha da consulta (a grade passa um a um à `reformaDaLinha`). */
export function camposEfetivosDaConsulta(
  ajustes: Readonly<Record<string, AjusteDaLinha>>,
  totais: Readonly<TotaisPorFamilia>,
): Record<string, CamposDaReforma | undefined> {
  return Object.fromEntries(Object.keys(ajustes).map((chave) => [chave, camposComTotais(chave, ajustes, totais)]));
}

/** Uma cópia com os totais da família trocados. Os dois vazios apagam a família. */
export function trocarTotais(
  porFamilia: Readonly<TotaisPorFamilia>,
  familia: number,
  novo: TotaisDaFamilia,
): TotaisPorFamilia {
  const copia = { ...porFamilia };
  const limpo: TotaisDaFamilia = {};
  if (novo.bonificacao !== undefined) limpo.bonificacao = novo.bonificacao;
  if (novo.verba !== undefined) limpo.verba = novo.verba;
  if (limpo.bonificacao === undefined && limpo.verba === undefined) {
    delete copia[String(familia)];
  } else {
    copia[String(familia)] = limpo;
  }
  return copia;
}
