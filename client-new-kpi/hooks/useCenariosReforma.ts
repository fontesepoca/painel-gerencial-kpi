"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useSessao } from "@/hooks/useSessao";
import {
  CENARIO_PADRAO,
  CREDITO_SIMPLES_PADRAO,
  alterarCenario,
  alterarCreditoSimples,
  icmsSobreCbsDoCenario,
  lerCenarios,
  trechoDosCenarios,
  trechoVazio,
  voltarAoPadrao as voltarAoPadraoDe,
  type IdCenario,
  type IcmsSobreCbsPorCenario,
  type IdCenarioEditavel,
  type MudancasDoCenario,
  type MudancasDosCenarios,
} from "@/lib/cenariosReforma";
import { apiClient } from "@/services/apiClient";

/**
 * Os cenários da Reforma do simulador de preço, guardados por usuário no banco (27/11/2026) —
 * mesmo padrão do `useExibicao`, ver docs/plataforma/PREFERENCIAS.md. A regra mora em
 * `lib/cenariosReforma.ts`; aqui é a loja e a rede.
 *
 * O cenário ESCOLHIDO não é gravado: a tela abre sempre no 2026. Só as mudanças vão ao banco, e
 * só o que difere do que o banco já tem (o `JSON_MERGEPATCH` junta; `null` apaga).
 *
 * Base sem preferências no banco (`salvo: false`) ou leitura que falhou: o quadro funciona na
 * memória e `lembra` fica `false`, para a tela avisar. Nenhum dos dois mostra erro.
 */

const CAMINHO = "/api/preferencias/simulador-preco";

interface Estado {
  cenario: IdCenario;
  /** Por cenário desde 18/12/2026; só na memória (ver {@link IcmsSobreCbsPorCenario}). */
  icmsSobreCbs: IcmsSobreCbsPorCenario;
  mudancas: MudancasDosCenarios;
  lembra: boolean;
}

const ESTADO_INICIAL: Estado = { cenario: CENARIO_PADRAO, icmsSobreCbs: {}, mudancas: {}, lembra: true };

let estado: Estado = ESTADO_INICIAL;
/** O que o banco tem; `null` até a carga. */
let gravado: MudancasDosCenarios | null = null;
let carregadoPara: string | null = null;
/** As mudanças feitas antes da carga, reaplicadas por cima do que o banco trouxer. */
let pendentes: Array<(m: MudancasDosCenarios) => MudancasDosCenarios> = [];
const ouvintes = new Set<() => void>();

const avisar = () => {
  for (const ouvinte of ouvintes) ouvinte();
};
const inscrever = (ouvinte: () => void) => {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
};
const ler = () => estado;

/** Uma gravação de cada vez, para não chegarem fora de ordem. Falha segue a fila, sem mensagem. */
let fila: Promise<unknown> = Promise.resolve();

function gravar() {
  if (gravado === null) return;
  const trecho = trechoDosCenarios(estado.mudancas, gravado);
  gravado = estado.mudancas;
  if (trechoVazio(trecho)) return;
  fila = fila
    .then(() => apiClient.post<{ salvo?: boolean } | null>(CAMINHO, trecho))
    .then((resposta) => {
      if (resposta?.salvo === false && estado.lembra) {
        estado = { ...estado, lembra: false };
        avisar();
      }
    })
    .catch(() => undefined);
}

function mudar(operacao: (m: MudancasDosCenarios) => MudancasDosCenarios) {
  if (gravado === null) pendentes.push(operacao);
  estado = { ...estado, mudancas: operacao(estado.mudancas) };
  avisar();
  gravar();
}

function carregar(chave: string, documento: unknown, leu: boolean) {
  if (carregadoPara === chave) return;
  carregadoPara = chave;
  const doBanco = lerCenarios(documento);
  gravado = doBanco;
  const mudancas = pendentes.reduce((m, op) => op(m), doBanco);
  pendentes = [];
  estado = { ...estado, mudancas, lembra: leu };
  avisar();
  gravar();
}

export interface CenariosReforma {
  cenario: IdCenario;
  escolher: (id: IdCenario) => void;
  mudancas: MudancasDosCenarios;
  alterar: (id: IdCenarioEditavel, parcial: MudancasDoCenario) => void;
  alterarCreditoSimples: (valor: number) => void;
  voltarAoPadrao: (alvo: IdCenarioEditavel | "creditoSimples") => void;
  creditoSimples: number;
  /**
   * A flag "ICMS sobre a CBS (lei MG)" do cenário ESCOLHIDO (spec 2026-12-17; por cenário desde
   * 18/12/2026). Começa ligada (a lei) e, como o cenário escolhido, não vai ao banco nem ao navegador.
   */
  icmsSobreCbs: boolean;
  /** A flag de cada cenário, para a coluna do quadro Parâmetros. */
  icmsSobreCbsPorCenario: IcmsSobreCbsPorCenario;
  escolherIcmsSobreCbs: (id: IdCenarioEditavel, ligada: boolean) => void;
  /** `false` quando a base não guarda preferências ou a leitura falhou: a tela avisa. */
  lembra: boolean;
}

export function useCenariosReforma(): CenariosReforma {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;
  const matricula = usuario?.matricula;
  const atual = useSyncExternalStore(inscrever, ler, () => ESTADO_INICIAL);

  // Lê uma vez por base e matrícula. Falha na leitura: carrega vazio e `lembra` = false.
  useEffect(() => {
    if (!baseId || matricula === undefined) return;
    const chave = `${baseId}:${matricula}`;
    if (carregadoPara === chave) return;

    let viva = true;
    apiClient
      .get<unknown>(CAMINHO)
      .then((salvo) => ({ salvo, leu: true }))
      .catch(() => ({ salvo: {} as unknown, leu: false }))
      .then(({ salvo, leu }) => {
        if (viva) carregar(chave, salvo, leu);
      });
    return () => {
      viva = false;
    };
  }, [baseId, matricula]);

  const escolher = useCallback((id: IdCenario) => {
    estado = { ...estado, cenario: id };
    avisar();
  }, []);
  // Fora do `mudar()`: a flag não vai ao banco (spec 2026-12-17, D2; Gabriel, 18/12/2026: "não gravar,
  // até segunda ordem"). Guarda só o desligado; ligar volta ao padrão.
  const escolherIcmsSobreCbs = useCallback((id: IdCenarioEditavel, ligada: boolean) => {
    const { [id]: _antes, ...resto } = estado.icmsSobreCbs;
    estado = { ...estado, icmsSobreCbs: ligada ? resto : { ...resto, [id]: false } };
    avisar();
  }, []);
  const alterar = useCallback(
    (id: IdCenarioEditavel, parcial: MudancasDoCenario) => mudar((m) => alterarCenario(m, id, parcial)),
    [],
  );
  const alterarCredito = useCallback(
    (valor: number) => mudar((m) => alterarCreditoSimples(m, valor)),
    [],
  );
  const voltarAoPadrao = useCallback((alvo: IdCenarioEditavel | "creditoSimples") => {
    // O ↺ do cenário também religa a flag da lei (o padrão), sem ir ao banco.
    if (alvo !== "creditoSimples" && estado.icmsSobreCbs[alvo] === false) {
      const { [alvo]: _antes, ...resto } = estado.icmsSobreCbs;
      estado = { ...estado, icmsSobreCbs: resto };
    }
    mudar((m) => voltarAoPadraoDe(m, alvo));
  }, []);

  return {
    cenario: atual.cenario,
    escolher,
    icmsSobreCbs: icmsSobreCbsDoCenario(atual.cenario, atual.icmsSobreCbs),
    icmsSobreCbsPorCenario: atual.icmsSobreCbs,
    escolherIcmsSobreCbs,
    mudancas: atual.mudancas,
    alterar,
    alterarCreditoSimples: alterarCredito,
    voltarAoPadrao,
    creditoSimples: atual.mudancas.creditoSimples ?? CREDITO_SIMPLES_PADRAO,
    lembra: atual.lembra,
  };
}
