import { type Decimal, ZERO, arredondar, de, multiplicar, paraNumero, porCento, somar, subtrair } from "@/lib/decimalExato";
import { CASAS_DO_CALCULO, lerPreco, percentuaisEfetivos, type LinhaCalculada } from "@/lib/simuladorPreco";
import type { AjusteDaLinha, ProdutoSimulado } from "@/types/simulador-preco";

/**
 * O ST de entrada e o NET de uma linha do simulador (spec 2026-12-10-simulador-custo-net-e-st-entrada).
 *
 * <b>É o único lugar que decide</b> o custo que entra na conta do preço, o NET (sem ST) e o ST de
 * entrada. A conta é a da 9815 (a de pré-compra), com o IVA e as alíquotas da ÚLTIMA ENTRADA no
 * `PCEST` da filial — decisão do gestor em 10/12/2026; a 9815 os tira da figura de saída da região
 * (`DIVERGENCIAS.md`). O ST de SAÍDA (`VLST` da tabela de preço) é outro valor e não passa por aqui.
 *
 * - Custo do SQL (`VLULTPCOMPRA`, já com o ST dentro): `ST = C × (1 + IVA) × int − C × ext`, `NET = C − ST`.
 *   Provado com o exemplo do gestor: 65120 F25, 4,420719 × 27,68% = 1,223655 (sp49).
 * - NET digitado `N` (o comprador digita sem ST): `ST = (N + IPI) × (1 + IVA) × int − N × ext`,
 *   e o custo da conta é `N + ST` (opção A).
 */

/** O IVA e as alíquotas interna e externa do ST da última entrada, em %. Nulo vale zero. */
export interface FiguraSt {
  percIva: number | null;
  percAliqInt: number | null;
  percAliqExt: number | null;
}

/** O que vale na compra de uma linha. */
export interface CompraDaLinha {
  /** O custo que entra na conta do preço de venda: o do SQL, o digitado antigo, ou NET + ST entrada. */
  custo: number;
  /** O NET (sem ST). */
  net: number;
  /** O ST de entrada em R$ por unidade. */
  stEntrada: number;
  /** O NET foi digitado pelo comprador (e não calculado do custo). */
  netDigitado: boolean;
}

const nvl0 = (valor: number | null | undefined): Decimal =>
  valor === null || valor === undefined ? ZERO : de(valor);

/** `(1 + IVA) × int` e `ext`, em fração. */
function fatores(f: FiguraSt): { interno: Decimal; externo: Decimal } {
  const interno = multiplicar(somar(de(1), porCento(nvl0(f.percIva))), porCento(nvl0(f.percAliqInt)));
  return { interno, externo: porCento(nvl0(f.percAliqExt)) };
}

/**
 * O % do ST de entrada: `(1 + IVA) × int − ext`, em %, 6 casas (65120 F25: 27,68%). O comprador vê o
 * percentual mesmo quando o ST não vem destacado (Gabriel, 10/12/2026: "ele tem que saber de tudo").
 */
export function percentualStEntrada(f: FiguraSt): number {
  const { interno, externo } = fatores(f);
  return paraNumero(arredondar(multiplicar(subtrair(interno, externo), de(100)), CASAS_DO_CALCULO));
}

/** ST de entrada de um custo que já tem o ST dentro: `C × (1 + IVA) × int − C × ext`, 6 casas. */
export function stEntradaDoCusto(custo: number, f: FiguraSt): number {
  const c = de(custo);
  const { interno, externo } = fatores(f);
  return paraNumero(arredondar(subtrair(multiplicar(c, interno), multiplicar(c, externo)), CASAS_DO_CALCULO));
}

/** ST de entrada de um NET digitado: `(N + N × IPI) × (1 + IVA) × int − N × ext`, 6 casas. */
export function stEntradaDoNet(net: number, percIpi: number | null, f: FiguraSt): number {
  const n = de(net);
  const comIpi = somar(n, multiplicar(n, porCento(nvl0(percIpi))));
  const { interno, externo } = fatores(f);
  return paraNumero(arredondar(subtrair(multiplicar(comIpi, interno), multiplicar(n, externo)), CASAS_DO_CALCULO));
}

/**
 * O NET (sem ST) de uma linha já calculada: o digitado (que é a `baseIpi` da conta, D19) ou o custo menos o ST de
 * entrada dele. É de onde parte a base do crédito de CBS e IBS (28/12/2026): a nota do fornecedor não a cobra
 * sobre o ST. Sai da linha, e não do ajuste, para nenhuma tela poder esquecer de passá-lo.
 */
export function netDaLinha(linha: Pick<LinhaCalculada, "vlUltPCompra" | "baseIpi">, f: FiguraSt): number {
  if (linha.baseIpi !== undefined) return linha.baseIpi;
  return paraNumero(subtrair(de(linha.vlUltPCompra), de(stEntradaDoCusto(linha.vlUltPCompra, f))));
}

/** O digitado, quando é um preço válido; senão `null` (a linha volta ao SQL). */
function digitadoValido(ajuste: AjusteDaLinha | undefined): number | null {
  const digitado = lerPreco(ajuste?.preco ?? "");
  return digitado === null || Number.isNaN(digitado) ? null : digitado;
}

/**
 * O custo, o NET e o ST de entrada de uma linha. Com NET digitado (`precoNet`) diferente do NET do
 * SQL, o ST usa o IPI
 * efetivo da linha (o do quadro, se trocado). Sem `precoNet`, o digitado é custo com ST — como
 * nas simulações salvas antes de 10/12/2026 —, e sem digitado vale o `VLULTPCOMPRA`.
 */
export function compraDaLinha(p: ProdutoSimulado, ajuste: AjusteDaLinha | undefined): CompraDaLinha {
  const digitado = digitadoValido(ajuste);
  if (digitado !== null && ajuste?.precoNet === true) {
    // O mesmo NET do SQL é a linha do SQL: com IPI, NET + ST do NET não volta ao custo (as duas
    // contas da 9815 não se desfazem uma na outra), e a linha "não simulada" mudaria de preço.
    const doSql = compraDaLinha(p, undefined);
    if (digitado === doSql.net) return doSql;
    // O IPI do quadro enquanto é digitado ("6,", "-") é NaN: vale o do SQL até ficar válido
    // (revisão final C1 — sem isso o quadro quebrava ao renderizar).
    const ipi = percentuaisEfetivos(p, ajuste).percIpi;
    const stEntrada = stEntradaDoNet(digitado, ipi !== null && Number.isFinite(ipi) ? ipi : p.percIpi, p);
    const custo = paraNumero(somar(de(digitado), de(stEntrada)));
    return { custo, net: digitado, stEntrada, netDigitado: true };
  }
  const custo = digitado ?? p.vlUltPCompra ?? 0;
  const stEntrada = stEntradaDoCusto(custo, p);
  return { custo, net: paraNumero(subtrair(de(custo), de(stEntrada))), stEntrada, netDigitado: false };
}

/**
 * O texto do campo NET da grade. Digitado como NET (`precoNet`) ou inválido: como foi digitado.
 * Simulação salva antes de 10/12/2026 (o digitado era custo COM ST): o NET equivalente, para o campo
 * dizer o mesmo que o quadro (revisão final I1). Sem digitado: vazio — o placeholder mostra o NET do SQL.
 */
export function textoDoNet(p: ProdutoSimulado, ajuste: AjusteDaLinha | undefined): string {
  const texto = ajuste?.preco ?? "";
  if (texto === "" || ajuste?.precoNet === true || digitadoValido(ajuste) === null) return texto;
  return String(compraDaLinha(p, ajuste).net).replace(".", ",");
}
