/**
 * sp86: o lugar das duas flags recentes (Gabriel, 18/12/2026).
 * - "Custo médio" vira um campo como os outros (rótulo em cima, controle da mesma altura), logo
 *   depois do Fornecedor: muda a consulta e vale no próximo Consultar, como a filial.
 * - "ICMS sobre a CBS (lei MG)" sai do formulário e vira uma coluna do quadro "Parâmetros", por
 *   cenário, depois do "Fator ICMS/ST" (Gabriel, 18/12/2026). Não é gravada.
 * - O Consultar continua no canto direito.
 * Sem banco.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp86_lugar_das_flags.mjs
 */
import { readFileSync } from "node:fs";

const ler = (c) => readFileSync(c, "utf8");
const filtros = ler("client-new-kpi/components/simulador-preco/FiltrosSimulador.tsx");
const quadro = ler("client-new-kpi/components/simulador-preco/QuadroDeCenarios.tsx");
const pagina = ler("client-new-kpi/app/simulador-preco/page.tsx");

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}

// ── 1. O Custo médio: um Campo, logo depois do Fornecedor e antes do Cenário ──
const iFornecedor = filtros.indexOf('rotulo="Fornecedor"');
const iCusto = filtros.indexOf('rotulo="Custo médio"');
const iCenario = filtros.indexOf("htmlFor={idCenario}");
ok(iCusto > 0, "o Custo médio é um <Campo rotulo=\"Custo médio\">, com o rótulo em cima como os outros");
ok(iFornecedor > 0 && iCusto > iFornecedor && iCusto < iCenario, "fica entre o Fornecedor e o Cenário da Reforma");
const blocoCusto = filtros.slice(iCusto, filtros.indexOf("</Campo>", iCusto));
ok(/<SelectComSeta/.test(blocoCusto), "o controle é o SelectComSeta dos outros campos (mesma altura)");
ok(!/\bh-7\b/.test(blocoCusto), "sem o select baixinho de 28 px");
ok(/FONTES_DO_CUSTO_MEDIO\.map/.test(blocoCusto) && /DICA_CUSTO_MEDIO/.test(blocoCusto), "as opções e a dica de sempre");

// ── 2. O ICMS sobre a CBS: uma coluna do quadro Parâmetros, POR CENÁRIO (Gabriel, 18/12/2026) ──
// Logo depois do "Fator ICMS/ST", com uma caixinha como a do "PIS/COFINS ativo". Não é gravada
// ("até segunda ordem"): começa ligada em todo cenário a cada vez que a tela abre (a D2 continua).
ok(!/type="checkbox"/.test(filtros) && !/onIcmsSobreCbs/.test(filtros), "o formulário não tem mais a caixinha do ICMS");
const ths = [...quadro.matchAll(/<th className=\{TH\}>([^<]*)<\/th>/g)].map((m) => m[1].trim());
const iFator = ths.indexOf("Fator ICMS/ST");
ok(iFator >= 0 && ths[iFator + 1] === "ICMS sobre a CBS (lei MG)", "a coluna vem logo depois do Fator ICMS/ST", JSON.stringify(ths));
ok(/onIcmsSobreCbs\(id, e\.target\.checked\)/.test(quadro), "cada cenário liga e desliga a sua");
ok(/disabled=\{!vale\}/.test(quadro), "desabilitada quando a lei não vale no cenário (fator 0)");
ok(/DICA_ICMS_SOBRE_CBS_NAO_VALE/.test(quadro) && /DICA_ICMS_SOBRE_CBS\b/.test(quadro) && /DICA_ICMS_SOBRE_CBS_2026/.test(quadro),
  "os hovers: quando vale, sem ICMS no cenário e no 2026");
ok(!/Crédito do fornecedor do Simples[\s\S]*ICMS sobre a CBS \(lei MG\)\s*<\/span>/.test(quadro), "o cartão de baixo saiu");
const blocoQuadro = pagina.slice(pagina.indexOf("<QuadroDeCenarios"), pagina.indexOf("/>", pagina.indexOf("<QuadroDeCenarios")));
ok(/icmsSobreCbsPorCenario=\{cenarios\.icmsSobreCbsPorCenario\}/.test(blocoQuadro) && /onIcmsSobreCbs=\{cenarios\.escolherIcmsSobreCbs\}/.test(blocoQuadro),
  "a página liga as flags ao quadro");
ok(/icmsSobreCbsLigada/.test(filtros) && /ICMS MG/.test(filtros), "o botão Parâmetros mostra \"ICMS MG\" quando a lei está ligada no cenário escolhido");

// A regra (lib/cenariosReforma.ts)
const c = await import("@/lib/cenariosReforma");
ok(c.icmsSobreCbsDoCenario("2027", {}) === true, "começa ligada");
ok(c.icmsSobreCbsDoCenario("2029", { "2027": false }) === true && c.icmsSobreCbsDoCenario("2027", { "2027": false }) === false,
  "desligar o 2027 não mexe no 2029");
ok(c.icmsSobreCbsDoCenario("2026", {}) === false, "o 2026 nunca (a lei começa em 2027)");
// Sem gravar: o hook não põe a flag no que vai ao banco.
const hook = ler("client-new-kpi/hooks/useCenariosReforma.ts");
const escolher = hook.slice(hook.indexOf("const escolherIcmsSobreCbs"), hook.indexOf("}, []);", hook.indexOf("const escolherIcmsSobreCbs")));
ok(escolher.length > 0 && !/mudar\(/.test(escolher) && !/gravar\(/.test(escolher), "a flag não vai ao banco (fora do mudar/gravar)");

// ── 3. O Consultar no canto direito ──
const iAcoes = filtros.indexOf('className="flex shrink-0 flex-wrap items-end justify-end gap-2"');
ok(iAcoes > iCusto && filtros.indexOf('type="submit"') > iAcoes, "o Consultar continua no bloco do canto direito");

console.log(falhas === 0
  ? `sp86: ${conferencias} conferências, todas passaram.`
  : `sp86: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
