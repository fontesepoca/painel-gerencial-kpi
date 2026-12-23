/** A comparação do rt27, sem API e sem banco: o `rt27_autoteste.mjs` prova que ela pega uma diferença. */
import fs from "node:fs";
import * as XLSX from "../../../../client-new-kpi/node_modules/xlsx/xlsx.mjs";
import { normalizarChave, tolerancia } from "./_rt14_comparar.mjs";

XLSX.set_fs(fs);

/**
 * As 14 métricas da comparativa da 9815 que valem como referência: no R51, novembro é igual ao da linear homologada (R01) nos 275
 * RCAs. As outras quatro (LB, % LB, % MKP e % Part) têm outra conta lá, de propósito: DIVERGENCIAS nº 5.
 */
export const METRICAS_DA_9815 = {
  "Receita Bruta": "RECEITA_BRUTA", "Qde Ven/Fat": "QDE", "Abatimento/Desconto": "ABAT_DESC", "% Desconto": "Perc_Desc",
  "Devolução": "DEVOLUCAO", "Qde Devolução": "QDE_DEV", "% Devolução": "Perc_Dev", "Receita Líquida": "RECEITA_LIQUIDA",
  "CMV": "CMV", "CMV Dev.": "CMV_DEV", "CMV Liq.": "CMV_LIQ", "Prazo Médio": "PzMedio", "Bonificação": "liv_deb", "Peso Bruto": "pesobruto",
};

/** Uma banda da exportação da comparativa: `código do RCA → { chave da métrica: valor }`. */
export function lerBanda(arquivo, banda) {
  const livro = XLSX.readFile(arquivo);
  const linhas = XLSX.utils.sheet_to_json(livro.Sheets[livro.SheetNames[0]], { header: 1, raw: true, defval: null });
  const inicio = linhas[0].indexOf(banda);
  if (inicio < 0) throw new Error(`Sem a banda "${banda}" em ${arquivo}.`);
  const colunas = Object.entries(METRICAS_DA_9815).map(([titulo, chave]) => {
    const i = linhas[1].indexOf(titulo, inicio);
    if (i < 0 || i >= inicio + 18) throw new Error(`Sem a coluna "${titulo}" na banda "${banda}".`);
    return [chave, i];
  });
  const codigo = linhas[1].indexOf("CODRCA");
  return new Map(linhas.slice(2).filter((l) => l[codigo] !== null && String(l[codigo]).trim() !== "")
    .map((l) => [normalizarChave(l[codigo]), Object.fromEntries(colunas.map(([chave, i]) => [chave, Number(l[i] ?? 0)]))]));
}

const quantosTextos = (r) => r.colunas.filter((c) => c.tipo === "texto").length;
const zerada = (valores) => valores.every((v) => Number(v ?? 0) === 0);
const iguais = (a, b, coluna) => (a === null || b === null ? a === b : Math.abs(Number(a) - Number(b)) <= tolerancia(coluna));

/** Os dois períodos de um comparativo, cada um no formato da linear: `{ linhas: Map(chave → métricas), rodape, percentualDespesas }`. */
export function lados(comparativo) {
  const n = quantosTextos(comparativo);
  const chave = (l) => JSON.stringify(l.slice(0, n));
  const montar = (metricas, fonte, rodape) => ({
    linhas: new Map(comparativo.linhas.map((l, i) => [chave(l), metricas(l, i)])),
    rodape, percentualDespesas: fonte.percentualDespesas, estoqueApuradoEm: fonte.estoqueApuradoEm,
  });
  const c = comparativo.comparacao;
  return {
    principal: montar((l) => l.slice(n), comparativo, comparativo.rodape.slice(n)),
    comparado: montar((_, i) => c.linhas[i], c, c.rodape),
  };
}

/** Um lado do comparativo contra a apuração linear do mesmo período: linhas, células, rodapé, %Despesas e data do estoque. */
export function contraALinear(lado, linear) {
  const n = quantosTextos(linear);
  const metricas = linear.colunas.slice(n);
  const difs = [];
  const visto = new Set();
  for (const l of linear.linhas) {
    const chave = JSON.stringify(l.slice(0, n));
    visto.add(chave);
    const web = lado.linhas.get(chave);
    if (!web) { difs.push(`falta a linha ${chave}`); continue; }
    metricas.forEach((c, i) => { if (!iguais(web[i], l[n + i], c)) difs.push(`${chave} · ${c.rotulo}: ${web[i]} no comparativo, ${l[n + i]} na linear`); });
  }
  for (const [chave, valores] of lado.linhas) if (!visto.has(chave) && !zerada(valores)) difs.push(`${chave} não existe na linear e não está zerada`);
  metricas.forEach((c, i) => { if (!iguais(lado.rodape[i], linear.rodape[n + i], c)) difs.push(`rodapé · ${c.rotulo}: ${lado.rodape[i]} no comparativo, ${linear.rodape[n + i]} na linear`); });
  if (lado.percentualDespesas !== linear.percentualDespesas) difs.push(`%Despesas: ${lado.percentualDespesas} no comparativo, ${linear.percentualDespesas} na linear`);
  if (lado.estoqueApuradoEm !== linear.estoqueApuradoEm) difs.push(`estoque de: ${lado.estoqueApuradoEm} no comparativo, ${linear.estoqueApuradoEm} na linear`);
  return { difs, linhas: linear.linhas.length, celulas: linear.linhas.length * metricas.length };
}

/** Um lado do comparativo por RCA contra a banda da 9815. Quem está zerado de um lado só pode faltar no outro. */
export function contraABanda(lado, colunas, banda) {
  const metricas = colunas.filter((c) => c.tipo !== "texto");
  const porCodigo = new Map([...lado.linhas].map(([chave, valores]) => [normalizarChave(JSON.parse(chave)[0]), valores]));
  const difs = [];
  let celulas = 0;
  for (const [rca, ref] of banda) {
    const web = porCodigo.get(rca);
    if (!web) { if (!zerada(Object.values(ref))) difs.push(`falta o RCA ${rca}`); continue; }
    for (const [chave, valor] of Object.entries(ref)) {
      const i = metricas.findIndex((c) => c.chave === chave);
      if (i < 0) { difs.push(`a web não mandou ${chave}`); continue; }
      celulas++;
      if (!iguais(web[i], valor, metricas[i])) difs.push(`RCA ${rca} · ${metricas[i].rotulo}: web ${web[i]}, 9815 ${valor}`);
    }
  }
  for (const [rca, valores] of porCodigo) if (!banda.has(rca) && !zerada(valores)) difs.push(`o RCA ${rca} não está na 9815 e não está zerado`);
  return { difs, linhas: banda.size, celulas };
}
