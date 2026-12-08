/**
 * dd7 — o Dashboard DRE no menu: UMA entrada, com ícone próprio, ativa em todas as telas dele
 * (08/12/2026; antes eram duas, "Visão Executiva" e "Centros de Custo", com o ícone do DRE).
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/dd7_menu_do_dashboard.mjs
 */
import { MODULOS, telaDoMenuAtiva } from "../../../client-new-kpi/lib/navegacao.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}

console.log("\n══ dd7 — Dashboard DRE no menu ══\n");

const telas = MODULOS.flatMap((m) => m.telas);
const doDashboard = telas.filter((t) => t.href.startsWith("/dashboard-dre"));
afirmar(doDashboard.length === 1, "uma entrada só para o dashboard", doDashboard.map((t) => t.nome).join(", "));
const d = doDashboard[0];
afirmar(d?.nome === "Dashboard DRE", "chama-se Dashboard DRE", d?.nome);
afirmar(d?.icone === "dashboard" && telas.find((t) => t.href === "/dre-gerencial")?.icone === "dre",
  "ícone próprio, diferente do DRE Gerencial");

for (const caminho of ["/dashboard-dre", "/dashboard-dre/executiva", "/dashboard-dre/centros", "/dashboard-dre/centros/2201%7CSSS", "/dashboard-dre/investigacao"]) {
  afirmar(telaDoMenuAtiva(caminho, d), `ativa em ${caminho}`);
}
afirmar(!telaDoMenuAtiva("/dre-gerencial", d) && !telaDoMenuAtiva("/dashboard-dreX", d), "não ativa fora dele");
const dre = telas.find((t) => t.href === "/dre-gerencial");
afirmar(telaDoMenuAtiva("/dre-gerencial/detalhe/abc", dre) && !telaDoMenuAtiva("/dashboard-dre/executiva", dre),
  "o DRE Gerencial continua ativo nas subpáginas dele, e só nelas");

console.log(falhas === 0 ? `\n✓ dd7 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
