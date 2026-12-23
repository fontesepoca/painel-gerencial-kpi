/**
 * rt24 — duas apurações uma depois da outra, contra as mesmas duas ao mesmo tempo (ESPECIFICACAO_COMPARATIVO §4.4).
 *
 * Mede, com a API de HOJE, o que a comparação de períodos ganharia com `PeriodosEmParalelo`. Roda ANTES da implementação.
 *
 *   $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"
 *   node docs/rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs
 *   node docs/rotinas/9815-rentabilidade/validacao/rt24_sequencia_ou_junto.mjs --por rca
 *
 * ESTE SCRIPT FALA COM A API REAL, e a API fala com o Oracle da base escolhida. Quem o roda é o Gabriel.
 *
 * Novembro e outubro/2026, filial 7, por Fornecedor principal (uns 4 minutos; por RCA, uns 8). Uma passada de aquecimento, que não
 * conta, e depois sequência, junto, junto, sequência: a ordem espelhada impede que o cache ou a hora favoreçam um lado.
 *
 * Só recomenda ligar se o PIOR tempo junto ganhar do MELHOR em sequência por 20% ou mais. Confere também que as quatro passadas
 * deram o mesmo total: medir duas apurações diferentes não mediria nada.
 */
import { PEDIDO_BASE, apurar, entrar, s1 } from "./_apurar.mjs";

const por = process.argv.includes("--por") ? process.argv[process.argv.indexOf("--por") + 1] : "fornecprinc";
const novembro = { ...PEDIDO_BASE, agrupamentos: [por], inicio: "2026-11-01", fim: "2026-11-30" };
const outubro = { ...novembro, inicio: "2026-10-01", fim: "2026-10-31" };

const cronometrar = async (tarefa) => {
  const t0 = performance.now();
  const [a, b] = await tarefa();
  return { total: (performance.now() - t0) / 1000, partes: [a.segundos, b.segundos], rodapes: JSON.stringify([a, b].map((r) => soReceita(r.resultado))) };
};
const soReceita = (r) => r.rodape[r.colunas.findIndex((c) => c.chave === "RECEITA_LIQUIDA")]?.toFixed(2);
const sequencia = () => cronometrar(async () => [await apurar(novembro), await apurar(outubro)]);
const junto = () => cronometrar(() => Promise.all([apurar(novembro), apurar(outubro)]));

await entrar();
console.log(`rt24 — novembro e outubro/2026, filial 7, por ${por}\n`);
const passadas = { sequência: [], junto: [] };
try {
  for (const [nome, medir] of [["aquecimento", sequencia], ["sequência", sequencia], ["junto", junto], ["junto", junto], ["sequência", sequencia]]) {
    const p = await medir();
    passadas[nome]?.push(p);
    console.log(`${nome.padEnd(12)} ${s1(p.total).padStart(7)} s   (novembro ${s1(p.partes[0])} · outubro ${s1(p.partes[1])})`);
  }
} catch (e) {
  console.error(`\n✗ parou: ${e.message}`);
  process.exit(1);
}

const todas = [...passadas.sequência, ...passadas.junto];
if (new Set(todas.map((p) => p.rodapes)).size !== 1) {
  console.error("\n✗ as passadas deram totais diferentes: os dados mudaram no meio da medição. Rode de novo.");
  process.exit(1);
}
const media = (l) => l.reduce((s, p) => s + p.total, 0) / l.length;
const ganho = 100 * (1 - media(passadas.junto) / media(passadas.sequência));
const seguro = Math.max(...passadas.junto.map((p) => p.total)) <= 0.8 * Math.min(...passadas.sequência.map((p) => p.total));
console.log(`\nMédia: ${s1(media(passadas.sequência))} s em sequência, ${s1(media(passadas.junto))} s junto: ${s1(ganho)}% ${ganho >= 0 ? "a menos" : "a mais"}.`);
console.log(seguro
  ? "O pior tempo junto ganhou do melhor em sequência por 20% ou mais: vale ligar o PeriodosEmParalelo."
  : "O ganho não é claro: o PeriodosEmParalelo continua desligado.");
