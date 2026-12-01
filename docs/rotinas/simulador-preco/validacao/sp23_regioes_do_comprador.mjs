/**
 * sp23: as regiões que o comprador pode escolher, e a consulta com a região escolhida (spec
 * docs/superpowers/specs/2026-11-30-simulador-escolher-regiao-design.md).
 *
 * Confere, nos módulos REAIS do front (lib/filtroSimulador.ts e lib/rascunhoSimulacao.ts):
 *   - a lista do seletor: as regiões distintas e ATIVAS do cadastro, em qualquer filial, mais a
 *     do vínculo da filial mesmo inativa — esta primeiro, depois as outras pelo número;
 *   - o texto de cada opção ("1 — MINAS GERAIS (seu vínculo)");
 *   - a região do vínculo escolhida de novo vira nula (= "a do vínculo"), para a chave do React
 *     Query não mudar à toa;
 *   - outra região é OUTRA consulta: a tabela da região antiga não aparece como a da nova;
 *   - a simulação guardada por filial|região, com a região escolhida.
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp23_regioes_do_comprador.mjs
 */
import {
  mesmaConsulta,
  regiaoNasOpcoes,
  regiaoParaPedido,
  regioesDoComprador,
  rotuloDaRegiao,
} from "@/lib/filtroSimulador.ts";
import { chaveDaConsulta } from "@/lib/rascunhoSimulacao.ts";

let conferencias = 0;
let falhas = 0;
function eq(obtido, esperado, descricao) {
  conferencias++;
  const a = JSON.stringify(obtido);
  const b = JSON.stringify(esperado);
  if (a !== b) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${b}, veio ${a}`);
  }
}

const v = (codFilial, numRegiao, nomeRegiao, ativa) => ({ codFilial, numRegiao, nomeRegiao, ativa });

// O cadastro da matrícula 5476 (parecido com o que o banco mostrou): a região 1 em várias filiais.
const cadastro = [
  v("7", 1, "MINAS GERAIS", true),
  v("12", 1, "MINAS GERAIS", true),
  v("24", 33, "BAHIA", true),
  v("25", 40, "GOIAS", false),
  v("27", 3, "RIO DE JANEIRO", true),
  v("34", 50, null, false),
];

// ── regioesDoComprador ─────────────────────────────────────────────────────────
eq(
  regioesDoComprador(cadastro, "7"),
  [
    { numRegiao: 1, nome: "MINAS GERAIS", vinculo: true },
    { numRegiao: 3, nome: "RIO DE JANEIRO", vinculo: false },
    { numRegiao: 33, nome: "BAHIA", vinculo: false },
  ],
  "filial 7: o vínculo (1) primeiro, depois as ativas pelo número, sem repetir a 1, sem as inativas",
);
eq(
  regioesDoComprador(cadastro, "27"),
  [
    { numRegiao: 3, nome: "RIO DE JANEIRO", vinculo: true },
    { numRegiao: 1, nome: "MINAS GERAIS", vinculo: false },
    { numRegiao: 33, nome: "BAHIA", vinculo: false },
  ],
  "filial 27: o vínculo (3) primeiro mesmo tendo número maior que a 1",
);
eq(
  regioesDoComprador(cadastro, "25"),
  [
    { numRegiao: 40, nome: "GOIAS", vinculo: true },
    { numRegiao: 1, nome: "MINAS GERAIS", vinculo: false },
    { numRegiao: 3, nome: "RIO DE JANEIRO", vinculo: false },
    { numRegiao: 33, nome: "BAHIA", vinculo: false },
  ],
  "filial 25: o vínculo inativo (40) aparece, e só ele das inativas",
);
eq(
  regioesDoComprador(cadastro, "34")[0],
  { numRegiao: 50, nome: null, vinculo: true },
  "vínculo sem linha na PCREGIAO: aparece, sem nome",
);
eq(regioesDoComprador(cadastro, "07")[0]?.numRegiao, 1, "filial \"07\" é a 7");
eq(regioesDoComprador(cadastro, ""), [], "sem filial: nenhuma região");
eq(regioesDoComprador(cadastro, "99"), [], "filial sem vínculo: nenhuma região");
eq(
  regioesDoComprador([v("7", 1, "MINAS GERAIS", true)], "7"),
  [{ numRegiao: 1, nome: "MINAS GERAIS", vinculo: true }],
  "comprador de uma região só: uma opção",
);
eq(regioesDoComprador([], "7"), [], "sem vínculos: nenhuma região");

// ── rotuloDaRegiao ─────────────────────────────────────────────────────────────
eq(rotuloDaRegiao({ numRegiao: 1, nome: "MINAS GERAIS", vinculo: true }), "1 — MINAS GERAIS (seu vínculo)", "a do vínculo");
eq(rotuloDaRegiao({ numRegiao: 33, nome: "BAHIA", vinculo: false }), "33 — BAHIA", "outra");
eq(rotuloDaRegiao({ numRegiao: 50, nome: null, vinculo: true }), "50 (seu vínculo)", "sem nome");

// ── regiaoParaPedido: a do vínculo é nula ───────────────────────────────────────
eq(regiaoParaPedido(1, 1), null, "escolher a do vínculo = nula (a do vínculo)");
eq(regiaoParaPedido(3, 1), 3, "outra região vai no pedido");
eq(regiaoParaPedido(null, 1), null, "nada escolhido = nula");
eq(regiaoParaPedido(3, null), 3, "sem vínculo conhecido: vai como veio (o servidor decide)");

// ── regiaoNasOpcoes: a escolhida que saiu da lista volta ao vínculo (revisão, 30/11/2026) ──
const opcoes7 = regioesDoComprador(cadastro, "7"); // 1 (vínculo), 3, 33
eq(regiaoNasOpcoes(3, opcoes7), 3, "a escolhida está nas opções: fica");
eq(regiaoNasOpcoes(null, opcoes7), null, "nada escolhido: nula");
eq(regiaoNasOpcoes(1, opcoes7), null, "a do vínculo: nula");
eq(regiaoNasOpcoes(40, opcoes7), null, "não está nas opções (ficou inativa): nula, a do vínculo");
const inativada = cadastro.map((x) => (x.numRegiao === 3 ? { ...x, ativa: false } : x));
eq(
  regiaoNasOpcoes(3, regioesDoComprador(inativada, "7")),
  null,
  "os vínculos vieram de novo e a 3 ficou inativa: volta ao vínculo",
);
eq(regiaoNasOpcoes(3, []), null, "sem opções (vínculos carregando ou sem filial): nula");

// ── mesmaConsulta: a região faz parte da consulta ──────────────────────────────
const f = (codFilial, fornecedores, numRegiao) => ({ filiais: [codFilial], fornecedores, numRegiao });
eq(mesmaConsulta(f("7", [], null), f("7", [], null)), true, "mesma filial, sem região escolhida");
eq(mesmaConsulta(f("7", [], null), f("7", [], 3)), false, "trocar de região é outra consulta");
eq(mesmaConsulta(f("7", [], 3), f("7", [], 33)), false, "duas regiões escolhidas diferentes");
eq(mesmaConsulta(f("7", [], 3), f("7", [], 3)), true, "a mesma região escolhida");
eq(mesmaConsulta({ filiais: ["7"], fornecedores: [] }, f("7", [], null)), true, "campo ausente = nulo");
eq(mesmaConsulta(f("7", [1, 2], null), f("7", [1], null)), false, "fornecedores diferentes");
eq(mesmaConsulta(f("7", [], null), f("12", [], null)), false, "filiais diferentes");
eq(mesmaConsulta({ filiais: ["7", "27"], fornecedores: [] }, { filiais: ["7"], fornecedores: [] }), false, "várias filiais: outra lista é outra consulta (01/12/2026)");

// ── a simulação guardada: filial|região, com a região que VEIO na resposta ─────
eq(chaveDaConsulta("7", 3), "7|3", "filial 7 com a região 3 escolhida: 7|3");
eq(chaveDaConsulta("7", 1), "7|1", "a mesma filial no vínculo: 7|1 — cada região com as suas edições");

console.log(falhas === 0
  ? `sp23: ${conferencias} conferências, todas passaram.`
  : `sp23: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
