/**
 * dd5 — o cronômetro da apuração do dashboard (08/12/2026).
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/dd5_cronometro_da_apuracao.mjs
 *
 * O relógio era do componente: trocar de aba remontava o "Apurando" e ele voltava a 0:00 com a
 * apuração ainda correndo. Agora ele mora fora da tela e conta do início do PEDIDO.
 */
import {
  iniciarCronometro,
  terminarCronometro,
  lerCronometro,
  decorrido,
  formatarDuracaoCurta,
} from "../../../client-new-kpi/lib/dashboardDre/cronometro.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}

console.log("\n══ dd5 — cronômetro da apuração ══\n");

afirmar(lerCronometro() === null, "começa vazio");

iniciarCronometro("A", 1_000);
afirmar(lerCronometro()?.chave === "A" && lerCronometro()?.fim === null, "iniciado: guarda a chave e o início");
afirmar(decorrido(lerCronometro(), 43_500) === 42_500, "em andamento: conta do início do pedido até agora");

terminarCronometro("A", 61_000);
afirmar(lerCronometro()?.fim === 61_000, "terminado: guarda o fim");
afirmar(decorrido(lerCronometro(), 999_999) === 60_000, "terminado: a duração para de crescer");

// Um pedido velho que termina DEPOIS de um novo ter começado não pode parar o relógio do novo.
iniciarCronometro("B", 100_000);
terminarCronometro("A", 105_000);
afirmar(lerCronometro()?.chave === "B" && lerCronometro()?.fim === null, "o fim de um pedido antigo não para o novo");

// Reiniciar a mesma chave (Apurar de novo depois de um erro) recomeça a contagem.
iniciarCronometro("B", 200_000);
afirmar(lerCronometro()?.inicio === 200_000, "pedir de novo recomeça o relógio");

afirmar(formatarDuracaoCurta(0) === "0:00", "0:00");
afirmar(formatarDuracaoCurta(9_999) === "0:09", "arredonda para baixo: 0:09");
afirmar(formatarDuracaoCurta(62_000) === "1:02", "1:02");
afirmar(formatarDuracaoCurta(407_000) === "6:47", "a apuração mais longa medida: 6:47");

console.log(falhas === 0 ? `\n✓ dd5 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
