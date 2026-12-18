import type { AliquotaRtc, ParametrosDoCenario } from "@/types/simulador-preco";

/**
 * Os cinco cenários da Reforma e o que o comprador muda neles (27/11/2026, spec
 * 2026-11-27-simulador-calculadora-rtc, D10). Sem React e sem rede — é o que deixa a sp21 rodar
 * este módulo de verdade no Node. A loja com o `POST` mora em `hooks/useCenariosReforma.ts`.
 *
 * Só o que DIFERE do padrão vai ao banco (por campo): se o padrão mudar um dia, quem nunca
 * mexeu acompanha. Alíquotas em %, como a calculadora.
 */

export type IdCenario = "2026" | "2027" | "2029" | "2033" | "personalizado";
/** Os cenários que o comprador pode editar: o 2026 é o oficial, vem da calculadora. */
export type IdCenarioEditavel = Exclude<IdCenario, "2026">;

/** Ver {@link DefinicaoDoCenario.natureza}. */
export type NaturezaDoCenario = "oficial" | "referencia" | "estimativa";

export interface DefinicaoDoCenario {
  id: IdCenario;
  rotulo: string;
  /**
   * Como a tela marca o cenário (D17; 2027 em 30/11/2026): "oficial" = alíquotas da calculadora
   * da Receita; "referencia" = alíquota calculada pelo TCU, aguardando a resolução do Senado;
   * "estimativa" = números nossos (planilha v3).
   */
  natureza: NaturezaDoCenario;
  /** Os valores de partida; `null` no 2026, cujas alíquotas vêm da calculadora. */
  padrao: ParametrosDoCenario | null;
}

export const CENARIOS: ReadonlyArray<DefinicaoDoCenario> = [
  { id: "2026", rotulo: "2026 Oficial RFB", natureza: "oficial", padrao: null },
  {
    id: "2027",
    rotulo: "2027 Ref. TCU",
    natureza: "referencia",
    padrao: { cbs: 11.2, ibsUf: 0.05, ibsMun: 0.05, pisCofinsAtivo: false, fatorIcmsSt: 1 },
  },
  {
    id: "2029",
    rotulo: "2029 Transição",
    natureza: "estimativa",
    padrao: { cbs: 11.2, ibsUf: 1.4, ibsMun: 0.4, pisCofinsAtivo: false, fatorIcmsSt: 0.9 },
  },
  {
    id: "2033",
    rotulo: "2033 Pleno",
    natureza: "estimativa",
    padrao: { cbs: 8.8, ibsUf: 14, ibsMun: 3.7, pisCofinsAtivo: false, fatorIcmsSt: 0 },
  },
  {
    id: "personalizado",
    rotulo: "Personalizado",
    natureza: "estimativa",
    padrao: { cbs: 12.5, ibsUf: 1, ibsMun: 0.5, pisCofinsAtivo: false, fatorIcmsSt: 1 },
  },
];

/** % de crédito do fornecedor do Simples: um valor só, vale para os cinco cenários. */
export const CREDITO_SIMPLES_PADRAO = 20;
/** A tela abre sempre no 2026; o cenário escolhido não é guardado. */
export const CENARIO_PADRAO: IdCenario = "2026";

/**
 * A flag "ICMS sobre a CBS (lei MG)" vale neste cenário? (spec 2026-12-17-simulador-icms-sobre-cbs,
 * D4): a lei MG começa em 2027, então o 2026 nunca; e sem ICMS no cenário (fator ICMS/ST 0, o 2033)
 * não há ICMS sobre a CBS.
 */
export function icmsSobreCbsVale(cenario: IdCenario, p: ParametrosDoCenario): boolean {
  return cenario !== "2026" && p.fatorIcmsSt > 0;
}

/**
 * A flag "ICMS sobre a CBS (lei MG)" de cada cenário (Gabriel, 18/12/2026: uma coluna do quadro
 * Parâmetros, depois do Fator ICMS/ST). Só na memória, "até segunda ordem": a tela abre com todas
 * ligadas (a D2 da spec 2026-12-17 continua). Ausente = ligada.
 */
export type IcmsSobreCbsPorCenario = { [id in IdCenarioEditavel]?: boolean };

/** A flag do cenário: ligada se o comprador não desligou; o 2026 nunca (a lei começa em 2027). */
export function icmsSobreCbsDoCenario(id: IdCenario, porCenario: IcmsSobreCbsPorCenario): boolean {
  return id !== "2026" && porCenario[id] !== false;
}

export type MudancasDoCenario = Partial<ParametrosDoCenario>;
export type MudancasDosCenarios = {
  [id in IdCenarioEditavel]?: MudancasDoCenario;
} & { creditoSimples?: number };

/** O corpo do `POST`: `null` apaga a chave no banco (JSON_MERGEPATCH). */
export type TrechoDosCenarios = {
  cenarios: {
    [id in IdCenarioEditavel]?: Record<string, number | boolean | null> | null;
  } & { creditoSimples?: number | null };
};

const IDS_EDITAVEIS: readonly IdCenarioEditavel[] = ["2027", "2029", "2033", "personalizado"];
const CAMPOS: readonly (keyof ParametrosDoCenario)[] = [
  "cbs",
  "ibsUf",
  "ibsMun",
  "pisCofinsAtivo",
  "fatorIcmsSt",
];

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

const ehNumeroEntre = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

function padraoDe(id: IdCenarioEditavel): ParametrosDoCenario {
  const padrao = CENARIOS.find((c) => c.id === id)?.padrao;
  if (!padrao) throw new Error(`Cenário sem padrão: ${id}`);
  return padrao;
}

function lerCenario(valor: unknown): MudancasDoCenario {
  const lido: Record<string, number | boolean> = {};
  if (!ehObjeto(valor)) return lido;
  for (const campo of CAMPOS) {
    const v = valor[campo];
    if (campo === "pisCofinsAtivo") {
      if (typeof v === "boolean") lido[campo] = v;
    } else if (campo === "fatorIcmsSt") {
      if (ehNumeroEntre(v, 0, 1)) lido[campo] = v;
    } else if (ehNumeroEntre(v, 0, 100)) lido[campo] = v;
  }
  return lido as MudancasDoCenario;
}

/**
 * O que o banco tem dos cenários, só o que é válido. O documento é do banco, e o banco guarda
 * o que já foi verdade: chave desconhecida (inclusive a "2026"), valor de outro tipo, NaN ou fora
 * da faixa são ignorados campo a campo — voltam ao padrão, sem quebrar a tela.
 */
export function lerCenarios(documento: unknown): MudancasDosCenarios {
  if (!ehObjeto(documento)) return {};
  const secao = documento.cenarios;
  if (!ehObjeto(secao)) return {};

  const lido: MudancasDosCenarios = {};
  for (const id of IDS_EDITAVEIS) {
    const campos = lerCenario(secao[id]);
    if (Object.keys(campos).length > 0) lido[id] = campos;
  }
  if (ehNumeroEntre(secao.creditoSimples, 0, 100)) lido.creditoSimples = secao.creditoSimples;
  return lido;
}

/**
 * Os parâmetros do cenário. No 2026 vêm da própria `aliquota` (calculadora; tributo ausente conta
 * zero), com PIS/COFINS ligado e fator 1. Nos demais, o padrão com as mudanças do comprador.
 */
export function parametrosDoCenario(
  id: IdCenario,
  mudancas: MudancasDosCenarios,
  aliquota: AliquotaRtc,
): ParametrosDoCenario {
  if (id === "2026") {
    return {
      cbs: aliquota.cbs?.aliquota ?? 0,
      ibsUf: aliquota.ibsUf?.aliquota ?? 0,
      ibsMun: aliquota.ibsMun?.aliquota ?? 0,
      pisCofinsAtivo: true,
      fatorIcmsSt: 1,
    };
  }
  return { ...padraoDe(id), ...mudancas[id] };
}

/**
 * {@link icmsSobreCbsVale} para quem não tem uma alíquota na mão (a caixinha dos filtros, o
 * cabeçalho do relatório): o cenário escolhido com as mudanças do comprador. O 2026 nunca vale.
 */
export function icmsSobreCbsValeNoCenario(id: IdCenario, mudancas: MudancasDosCenarios): boolean {
  return id !== "2026" && icmsSobreCbsVale(id, { ...padraoDe(id), ...mudancas[id] });
}

/**
 * Aplica uma mudança a um cenário e devolve as mudanças novas. O que ficar igual ao padrão sai
 * (só o que difere é guardado); cenário sem diferença nenhuma some. `undefined` num campo
 * também o devolve ao padrão.
 */
export function alterarCenario(
  mudancas: MudancasDosCenarios,
  id: IdCenarioEditavel,
  parcial: MudancasDoCenario,
): MudancasDosCenarios {
  const padrao = padraoDe(id);
  const novo: Record<string, number | boolean> = { ...mudancas[id] };
  for (const campo of CAMPOS) {
    if (!(campo in parcial)) continue;
    const v = parcial[campo];
    if (v === undefined || v === padrao[campo]) delete novo[campo];
    else novo[campo] = v;
  }
  const resto = { ...mudancas };
  if (Object.keys(novo).length === 0) delete resto[id];
  else resto[id] = novo as MudancasDoCenario;
  return resto;
}

/** Muda o % do Simples; igual ao padrão, deixa de ser guardado. */
export function alterarCreditoSimples(mudancas: MudancasDosCenarios, valor: number): MudancasDosCenarios {
  const resto = { ...mudancas };
  if (valor === CREDITO_SIMPLES_PADRAO) delete resto.creditoSimples;
  else resto.creditoSimples = valor;
  return resto;
}

/** Devolve um cenário (ou o % do Simples) ao padrão. */
export function voltarAoPadrao(
  mudancas: MudancasDosCenarios,
  alvo: IdCenarioEditavel | "creditoSimples",
): MudancasDosCenarios {
  const resto = { ...mudancas };
  delete resto[alvo];
  return resto;
}

/**
 * O corpo do `POST` para ir de `antes` (o que o banco tem) a `depois`: os campos que mudaram
 * com o valor novo, e `null` onde o campo — ou o cenário inteiro, ou o % do Simples — voltou ao
 * padrão. Sem `antes`, é só o que `depois` guarda. Mesmo `antes` e `depois`: trecho vazio.
 */
export function trechoDosCenarios(
  depois: MudancasDosCenarios,
  antes: MudancasDosCenarios = {},
): TrechoDosCenarios {
  const cenarios: TrechoDosCenarios["cenarios"] = {};

  for (const id of IDS_EDITAVEIS) {
    const a: Record<string, number | boolean> = { ...antes[id] };
    const d: Record<string, number | boolean> = { ...depois[id] };
    if (Object.keys(d).length === 0) {
      if (Object.keys(a).length > 0) cenarios[id] = null;
      continue;
    }
    const diff: Record<string, number | boolean | null> = {};
    for (const campo of CAMPOS) {
      const novo = d[campo];
      if (novo === undefined) {
        if (a[campo] !== undefined) diff[campo] = null;
      } else if (a[campo] !== novo) diff[campo] = novo;
    }
    if (Object.keys(diff).length > 0) cenarios[id] = diff;
  }

  if (depois.creditoSimples === undefined) {
    if (antes.creditoSimples !== undefined) cenarios.creditoSimples = null;
  } else if (antes.creditoSimples !== depois.creditoSimples) {
    cenarios.creditoSimples = depois.creditoSimples;
  }

  return { cenarios };
}

/** O trecho não leva nada (nada a gravar). */
export const trechoVazio = (t: TrechoDosCenarios): boolean => Object.keys(t.cenarios).length === 0;
