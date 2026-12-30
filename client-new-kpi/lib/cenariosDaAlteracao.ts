import {
  CENARIOS,
  CENARIO_PADRAO,
  CREDITO_SIMPLES_PADRAO,
  alterarCenario,
  alterarCreditoSimples,
  icmsSobreCbsDoCenario,
  icmsSobreCbsValeNoCenario,
  type IcmsSobreCbsPorCenario,
  type IdCenario,
  type IdCenarioEditavel,
  type MudancasDoCenario,
  type MudancasDosCenarios,
} from "@/lib/cenariosReforma";
import type { TermoDoPedido } from "@/types/termo";

/**
 * Os cenários da Reforma DENTRO da alteração do pré-pedido (spec 2026-12-29, T10): abrem com os parâmetros gravados no
 * termo, e o que a pessoa mudar vale só ali. Os Parâmetros salvos do comprador ficam por baixo, só lidos: valem no
 * cenário que nem o termo nem a pessoa tocaram. Puro; quem guarda é o `useState` da alteração. Teste: sp113.
 */
export interface CenariosLocais {
  cenario: IdCenario;
  /** Por cenário, o que difere do padrão. Vazio (`{}`) = o padrão, por cima do que o comprador tem salvo. */
  mudancas: { [id in IdCenarioEditavel]?: MudancasDoCenario };
  /** Ausente = o do comprador. */
  creditoSimples?: number;
  icmsSobreCbs: IcmsSobreCbsPorCenario;
}

/** Sem termo gravado: o cenário padrão, com os Parâmetros do comprador. */
export const CENARIOS_LOCAIS: CenariosLocais = Object.freeze({ cenario: CENARIO_PADRAO, mudancas: {}, icmsSobreCbs: {} }) as CenariosLocais;

const conhecido = (id: string): IdCenario | null => CENARIOS.find((c) => c.id === id)?.id ?? null;

/** Os cenários como o termo os gravou. A tela abre no do primeiro termo; no mesmo cenário duas vezes, vale o primeiro. */
export function cenariosDoTermo(termos: readonly Pick<TermoDoPedido, "cenario">[]): CenariosLocais {
  const r: CenariosLocais = { cenario: CENARIO_PADRAO, mudancas: {}, icmsSobreCbs: {} };
  const vistos = new Set<IdCenario>();
  for (const { cenario: c } of termos) {
    const id = conhecido(c.id);
    if (id === null) continue;
    if (vistos.size === 0) r.cenario = id;
    if (r.creditoSimples === undefined && c.creditoSimples !== null) r.creditoSimples = c.creditoSimples;
    if (vistos.has(id)) continue;
    vistos.add(id);
    if (id === "2026") continue;
    if (c.parametros) r.mudancas[id] = alterarCenario({}, id, c.parametros)[id] ?? {};
    // Desligada só quando ela valeria: no cenário sem ICMS (2033) o termo grava "não" de qualquer jeito.
    if (!c.icmsSobreCbs && icmsSobreCbsValeNoCenario(id, { [id]: r.mudancas[id] ?? {} })) r.icmsSobreCbs[id] = false;
  }
  return r;
}

/** O que vale na alteração: o dela por cima do que o comprador tem salvo. */
export function cenariosDaAlteracao(doComprador: MudancasDosCenarios, local: CenariosLocais) {
  let mudancas: MudancasDosCenarios = { ...doComprador };
  for (const [chave, valor] of Object.entries(local.mudancas) as [IdCenarioEditavel, MudancasDoCenario][]) {
    if (Object.keys(valor).length === 0) delete mudancas[chave];
    else mudancas[chave] = valor;
  }
  const creditoSimples = local.creditoSimples ?? doComprador.creditoSimples ?? CREDITO_SIMPLES_PADRAO;
  mudancas = alterarCreditoSimples(mudancas, creditoSimples);
  return {
    cenario: local.cenario,
    mudancas,
    creditoSimples,
    icmsSobreCbs: icmsSobreCbsDoCenario(local.cenario, local.icmsSobreCbs),
    icmsSobreCbsPorCenario: local.icmsSobreCbs,
  };
}

/** As mudanças do quadro Parâmetros e dos filtros, na alteração: devolvem os cenários locais novos, e nada vai ao banco. */
export const mudarNaAlteracao = {
  escolher: (l: CenariosLocais, id: IdCenario): CenariosLocais => ({ ...l, cenario: id }),
  alterar: (doComprador: MudancasDosCenarios, l: CenariosLocais, id: IdCenarioEditavel, parcial: MudancasDoCenario): CenariosLocais => ({
    ...l,
    mudancas: { ...l.mudancas, [id]: alterarCenario(cenariosDaAlteracao(doComprador, l).mudancas, id, parcial)[id] ?? {} },
  }),
  creditoSimples: (l: CenariosLocais, valor: number): CenariosLocais => ({ ...l, creditoSimples: valor }),
  icmsSobreCbs: (l: CenariosLocais, id: IdCenarioEditavel, ligada: boolean): CenariosLocais => {
    const { [id]: _antes, ...resto } = l.icmsSobreCbs;
    return { ...l, icmsSobreCbs: ligada ? resto : { ...resto, [id]: false } };
  },
  /** O ↺ do quadro: o padrão da tela, e não o do comprador. No cenário, religa a flag da lei, como fora da alteração. */
  voltarAoPadrao: (l: CenariosLocais, alvo: IdCenarioEditavel | "creditoSimples"): CenariosLocais =>
    alvo === "creditoSimples"
      ? mudarNaAlteracao.creditoSimples(l, CREDITO_SIMPLES_PADRAO)
      : { ...mudarNaAlteracao.icmsSobreCbs(l, alvo, true), mudancas: { ...l.mudancas, [alvo]: {} } },
};
