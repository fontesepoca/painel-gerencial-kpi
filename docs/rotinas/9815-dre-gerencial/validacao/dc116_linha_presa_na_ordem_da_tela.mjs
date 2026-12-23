/**
 * dc116 — A linha presa à outra, por cima da ordem que a pessoa salvou (22/12/2026).
 *
 * A INDENIZACAO DE MERC. VENC. E AVARIA fica SEMPRE logo abaixo da COMPRAS - RAT. A API já a
 * manda nesse lugar (dc115), mas a tela guarda no navegador a ordem que a pessoa arrastou, e
 * essa ordem venceria: quem já moveu qualquer linha um dia continuaria vendo a indenização no
 * lugar antigo. `aplicarOrdem` recoloca a linha presa por último.
 *
 * E NENHUM TOTAL MUDA POR CAUSA DISSO: se a pessoa levou a COMPRAS - RAT para outro bloco, a
 * indenização fica no bloco dela, porque acompanhar tiraria o valor do Sub-Total em silêncio.
 *
 * USO (da raiz)
 *   node --experimental-transform-types docs/rotinas/9815-dre-gerencial/validacao/dc116_linha_presa_na_ordem_da_tela.mjs
 */
import { aplicarOrdem, fixarLogoAbaixo, mover } from "../../../../client-new-kpi/lib/ordemLinhas.ts";

let falhas = 0;
let n = 0;
const eq = (obtido, esperado, texto) => {
  n++;
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  console.log(`  ${ok ? "ok   " : "FALHA"} ${texto}${ok ? "" : `\n        obtido   ${JSON.stringify(obtido)}\n        esperado ${JSON.stringify(esperado)}`}`);
  if (!ok) falhas++;
};

const linha = (chaveOrdem, extra = {}) => ({ chaveOrdem, descricao: chaveOrdem, calculada: false, ...extra });
const total = (chaveOrdem, papel) => linha(chaveOrdem, { calculada: true, papel });

// A ordem que a API manda.
const API = [
  total("LB", "lucro-bruto"), linha("COMPRAS"), linha("IND", { logoAbaixoDe: "COMPRAS" }), linha("CONTAB"), linha("ADM"),
  total("SUB", "sub-total"), total("RO", "resultado-operacional"), linha("RECFIN"), total("LL", "lucro-liquido"), linha("INFO"),
];
const chaves = (l) => l.map((x) => x.chaveOrdem);
const aplicar = (salva) => chaves(aplicarOrdem(API, salva));

console.log("\n══ dc116 — a linha presa, na ordem da tela ══\n");

eq(aplicar(null), chaves(API), "sem ordem salva: a da API");
eq(aplicar(["LB", "COMPRAS", "CONTAB", "ADM", "IND", "SUB", "RO", "RECFIN", "LL", "INFO"]), chaves(API),
  "ordem salva antes da mudança, com a indenização no fim: ela sobe para baixo da COMPRAS");
eq(aplicar(["LB", "ADM", "CONTAB", "COMPRAS", "IND", "SUB", "RO", "RECFIN", "LL", "INFO"]),
  ["LB", "ADM", "CONTAB", "COMPRAS", "IND", "SUB", "RO", "RECFIN", "LL", "INFO"],
  "a COMPRAS movida dentro do bloco leva a indenização junto");
eq(aplicar(["LB", "IND", "ADM", "CONTAB", "COMPRAS", "SUB", "RO", "RECFIN", "LL", "INFO"]),
  ["LB", "ADM", "CONTAB", "COMPRAS", "IND", "SUB", "RO", "RECFIN", "LL", "INFO"],
  "mesmo com a indenização salva antes dela");
eq(aplicar(["LB", "CONTAB", "ADM", "IND", "SUB", "RO", "RECFIN", "COMPRAS", "LL", "INFO"]),
  ["LB", "IND", "CONTAB", "ADM", "SUB", "RO", "RECFIN", "COMPRAS", "LL", "INFO"],
  "a COMPRAS em outro bloco: a indenização fica no bloco dela, no começo");
eq(aplicar(["LB", "COMPRAS", "CONTAB", "ADM", "SUB", "RO", "RECFIN", "LL", "IND", "INFO"]), chaves(API),
  "a indenização salva fora do bloco volta para baixo da COMPRAS");
eq(aplicar(["LB", "COMPRAS", "SUB"]), chaves(API), "ordem salva incompleta: as que faltam entram no lugar delas");

console.log("");
const semCompras = API.filter((l) => l.chaveOrdem !== "COMPRAS");
eq(chaves(aplicarOrdem(semCompras, ["LB", "CONTAB", "ADM", "IND", "SUB", "RO", "RECFIN", "LL", "INFO"])),
  ["LB", "CONTAB", "ADM", "IND", "SUB", "RO", "RECFIN", "LL", "INFO"],
  "sem a COMPRAS na apuração, a ordem salva vale como está");
const soltas = API.map((l) => ({ ...l, logoAbaixoDe: undefined }));
const salvaLivre = ["LB", "CONTAB", "ADM", "COMPRAS", "SUB", "IND", "RO", "RECFIN", "LL", "INFO"];
eq(chaves(aplicarOrdem(soltas, salvaLivre)), salvaLivre, "sem linha presa (outra análise, outra base): nada muda");

console.log("\n  arrastando");
const arrastar = (de, para) => chaves(fixarLogoAbaixo(API, mover(API, de, para)));
eq(arrastar(4, 2), ["LB", "COMPRAS", "IND", "ADM", "CONTAB", "SUB", "RO", "RECFIN", "LL", "INFO"],
  "soltar uma conta entre as duas a põe abaixo da indenização");
eq(arrastar(1, 3), chaves(API), "a COMPRAS solta logo abaixo da indenização não sai do lugar");
eq(arrastar(1, 4), ["LB", "CONTAB", "COMPRAS", "IND", "ADM", "SUB", "RO", "RECFIN", "LL", "INFO"],
  "a COMPRAS uma conta abaixo: as duas descem");
eq(chaves(API)[2], "IND", "a lista original não é alterada");

// As calculadas também se movem (10/11/2026). O bloco da linha presa é o do TOTAL que a recebe, e
// não o da calculada mais próxima: o ST, a RECEITA BRUTA e os outros não somam bloco nenhum.
console.log("\n  as calculadas se movem");
const COM_ST = [total("ST", "st"), ...API];
const ordemComSt = (salva) => chaves(aplicarOrdem(COM_ST, salva));
eq(ordemComSt(["LB", "ST", "COMPRAS", "IND", "CONTAB", "ADM", "SUB", "RO", "RECFIN", "LL", "INFO"]),
  ["LB", "ST", "COMPRAS", "IND", "CONTAB", "ADM", "SUB", "RO", "RECFIN", "LL", "INFO"],
  "o ST levado para cima da COMPRAS não solta a indenização");
eq(ordemComSt(["LB", "COMPRAS", "ST", "IND", "CONTAB", "ADM", "SUB", "RO", "RECFIN", "LL", "INFO"]),
  ["LB", "COMPRAS", "IND", "ST", "CONTAB", "ADM", "SUB", "RO", "RECFIN", "LL", "INFO"],
  "o ST solto entre as duas fica abaixo da indenização");
eq(aplicar(["LB", "COMPRAS", "IND", "CONTAB", "SUB", "ADM", "RO", "RECFIN", "LL", "INFO"]),
  ["LB", "COMPRAS", "IND", "CONTAB", "SUB", "ADM", "RO", "RECFIN", "LL", "INFO"],
  "o Sub-Total uma linha acima: as duas continuam juntas");
eq(aplicar(["LB", "SUB", "COMPRAS", "IND", "CONTAB", "ADM", "RO", "RECFIN", "LL", "INFO"]),
  ["LB", "IND", "SUB", "COMPRAS", "CONTAB", "ADM", "RO", "RECFIN", "LL", "INFO"],
  "o Sub-Total acima da COMPRAS: a indenização continua somando nele");
eq(aplicar(["COMPRAS", "IND", "CONTAB", "LB", "ADM", "SUB", "RO", "RECFIN", "LL", "INFO"]),
  ["COMPRAS", "CONTAB", "LB", "IND", "ADM", "SUB", "RO", "RECFIN", "LL", "INFO"],
  "o LUCRO BRUTO abaixo da COMPRAS: a indenização fica no bloco do Sub-Total");

console.log(falhas === 0 ? `\n✓ dc116 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
