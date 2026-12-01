/**
 * sp24: a bonificação e a verba TOTAIS da negociação (spec 2026-12-01-simulador-totais-da-
 * negociacao; Gabriel, 01/12/2026) — a divisão feita por `client-new-kpi/lib/totaisDaNegociacao.ts`.
 *
 * Participam os produtos da MESMA família de fornecedor (`codFornecPrinc ?? codFornec`), na mesma
 * filial e região (os ajustes de uma consulta), com qtd. negociada > 0. A divisão é pela
 * quantidade: bonificação = total × negociada ÷ Σ negociadas; verba = total ÷ Σ negociadas.
 * Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp24_totais_da_negociacao.mjs
 */
import {
  camposComTotais,
  camposEfetivosDaConsulta,
  familiaDoProduto,
  resumoDaFamilia,
  trocarTotais,
} from "@/lib/totaisDaNegociacao.ts";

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

/** Um ajuste de linha só com os campos da Reforma. */
const aj = (reforma) => ({ reforma });

// ── 1. O exemplo da spec: A 100, B 100, C 50; 30 un e R$ 500 ────────────────────
{
  const ajustes = {
    A: aj({ qtdComprada: 100, familia: 815 }),
    B: aj({ qtdComprada: 100, familia: 815, qtdBonificada: 99, verbaFixa: 7 }),
    C: aj({ qtdComprada: 50, familia: 815 }),
  };
  const totais = { 815: { bonificacao: 30, verba: 500 } };

  eq(camposComTotais("A", ajustes, totais).qtdBonificada, 12, "exemplo: A recebe 12 un");
  eq(camposComTotais("B", ajustes, totais).qtdBonificada, 12, "exemplo: B recebe 12 un (o digitado é ignorado)");
  eq(camposComTotais("C", ajustes, totais).qtdBonificada, 6, "exemplo: C recebe 6 un");
  eq(camposComTotais("A", ajustes, totais).verbaFixa, 2, "exemplo: verba R$ 2,00/un em A");
  eq(camposComTotais("B", ajustes, totais).verbaFixa, 2, "exemplo: verba R$ 2,00/un em B (o digitado é ignorado)");
  eq(camposComTotais("C", ajustes, totais).verbaFixa, 2, "exemplo: verba R$ 2,00/un em C");
  eq(camposComTotais("A", ajustes, totais).qtdComprada, 100, "exemplo: a negociada continua a do produto");
  eq(
    resumoDaFamilia(ajustes, 815, totais[815]),
    {
      produtos: 3,
      somaNegociadas: 250,
      bonificacaoTotal: 30,
      verbaTotal: 500,
      bonificacaoInformada: true,
      verbaInformada: true,
    },
    "exemplo: o resumo da família",
  );
}

// ── 2. Totais vazios: cada produto como foi digitado, e o total é a soma ─────────
{
  const ajustes = {
    A: aj({ qtdComprada: 100, familia: 815, qtdBonificada: 10, verbaFixa: 1.5 }),
    B: aj({ qtdComprada: 50, familia: 815, qtdBonificada: 2.5, verbaFixa: 0.1 }),
    C: aj({ qtdComprada: 30, familia: 815 }),
  };
  eq(camposComTotais("A", ajustes, {}), ajustes.A.reforma, "vazio: os campos do produto, o mesmo objeto");
  eq(camposComTotais("C", ajustes, { 815: {} }).qtdBonificada, undefined, "vazio: sem bonificada, continua sem");
  eq(
    resumoDaFamilia(ajustes, 815, undefined),
    {
      produtos: 3,
      somaNegociadas: 180,
      // 10 + 2,5
      bonificacaoTotal: 12.5,
      // 1,5 × 100 + 0,1 × 50 = 155
      verbaTotal: 155,
      bonificacaoInformada: false,
      verbaInformada: false,
    },
    "vazio: os totais são as somas",
  );
  // Os dois totais são independentes: só a verba informada; a bonificação segue a soma.
  const soVerba = { 815: { verba: 360 } };
  eq(camposComTotais("A", ajustes, soVerba).qtdBonificada, 10, "só verba: a bonificada de A continua a digitada");
  eq(camposComTotais("A", ajustes, soVerba).verbaFixa, 2, "só verba: 360 ÷ 180 = 2");
  const r = resumoDaFamilia(ajustes, 815, soVerba[815]);
  eq([r.bonificacaoTotal, r.bonificacaoInformada, r.verbaTotal, r.verbaInformada], [12.5, false, 360, true], "só verba: resumo");
}

// ── 3. Produto sem negociada fica fora ──────────────────────────────────────────
{
  const ajustes = {
    A: aj({ qtdComprada: 100, familia: 815 }),
    Z: aj({ qtdBonificada: 4, verbaFixa: 3, familia: 815 }),
    Y: { preco: "12", reforma: { familia: 815 } },
  };
  const totais = { 815: { bonificacao: 30, verba: 500 } };
  eq(camposComTotais("A", ajustes, totais).qtdBonificada, 30, "sem negociada fora: A leva o total inteiro");
  eq(camposComTotais("A", ajustes, totais).verbaFixa, 5, "sem negociada fora: 500 ÷ 100");
  eq(camposComTotais("Z", ajustes, totais), ajustes.Z.reforma, "sem negociada: os campos do produto, sem parte do total");
  eq(camposComTotais("Y", ajustes, totais), ajustes.Y.reforma, "só família: nada muda");
  eq(camposComTotais("X", ajustes, totais), undefined, "linha sem ajuste: undefined");
  eq(resumoDaFamilia(ajustes, 815, totais[815]).produtos, 1, "sem negociada: não conta no resumo");
  eq(resumoDaFamilia(ajustes, 815, undefined).bonificacaoTotal, 0, "sem negociada: a bonificada dele não entra na soma");
}

// ── 4. Famílias diferentes não se misturam; ajuste sem família fica fora ─────────
{
  const ajustes = {
    A: aj({ qtdComprada: 100, familia: 815 }),
    B: aj({ qtdComprada: 100, familia: 900 }),
    S: aj({ qtdComprada: 100, qtdBonificada: 8 }),
  };
  const totais = { 815: { bonificacao: 30 }, 900: { bonificacao: 10 } };
  eq(camposComTotais("A", ajustes, totais).qtdBonificada, 30, "famílias: A só com a 815");
  eq(camposComTotais("B", ajustes, totais).qtdBonificada, 10, "famílias: B só com a 900");
  eq(camposComTotais("S", ajustes, totais), ajustes.S.reforma, "sem família guardada: como digitado");
  eq(resumoDaFamilia(ajustes, 815, totais[815]).somaNegociadas, 100, "famílias: a soma só da 815");
}

// ── 5. Principal + vinculado: uma família só ────────────────────────────────────
{
  eq(familiaDoProduto({ codFornec: 815, codFornecPrinc: null }), 815, "família: sem principal, o próprio fornecedor");
  eq(familiaDoProduto({ codFornec: 1234, codFornecPrinc: 815 }), 815, "família: o vinculado é da família do principal");
  eq(familiaDoProduto({ codFornec: 815, codFornecPrinc: 815 }), 815, "família: o principal apontando para si mesmo");
  eq(familiaDoProduto({ codFornec: null, codFornecPrinc: null }), null, "família: sem fornecedor, sem família");
  eq(familiaDoProduto({ codFornec: null }), null, "família: produto novo (sem o campo)");

  const ajustes = {
    P: aj({ qtdComprada: 150, familia: familiaDoProduto({ codFornec: 815, codFornecPrinc: null }) }),
    V: aj({ qtdComprada: 50, familia: familiaDoProduto({ codFornec: 1234, codFornecPrinc: 815 }) }),
  };
  const totais = { 815: { bonificacao: 20, verba: 100 } };
  eq(camposComTotais("P", ajustes, totais).qtdBonificada, 15, "principal + vinculado: 20 × 150 ÷ 200");
  eq(camposComTotais("V", ajustes, totais).qtdBonificada, 5, "principal + vinculado: 20 × 50 ÷ 200");
  eq(camposComTotais("V", ajustes, totais).verbaFixa, 0.5, "principal + vinculado: 100 ÷ 200");
}

// ── 6. Fracionado: 10 un para 3 × 100 → 3,333… ─────────────────────────────────
{
  const ajustes = {
    A: aj({ qtdComprada: 100, familia: 7 }),
    B: aj({ qtdComprada: 100, familia: 7 }),
    C: aj({ qtdComprada: 100, familia: 7 }),
  };
  const totais = { 7: { bonificacao: 10, verba: 1 } };
  const a = camposComTotais("A", ajustes, totais);
  eq(a.qtdBonificada, 3.3333333333, "fracionado: 10 ÷ 3, em 10 casas (a única aproximação, para virar number)");
  eq(a.verbaFixa, 0.0033333333, "fracionado: 1 ÷ 300 = 0,00333…, em 10 casas");
  eq(camposComTotais("C", ajustes, totais).qtdBonificada, 3.3333333333, "fracionado: C também 3,333…");
  // Sem arredondar no meio: 10 × 100 ÷ 300 (e não 10 ÷ 300 arredondado × 100).
  const desigual = { A: aj({ qtdComprada: 1, familia: 7 }), B: aj({ qtdComprada: 2, familia: 7 }) };
  eq(camposComTotais("B", desigual, { 7: { bonificacao: 1 } }).qtdBonificada, 0.6666666667, "fracionado: 1 × 2 ÷ 3");
}

// ── 7. A grade: os campos efetivos de cada linha, sem trocar o objeto de quem não muda ──
{
  const ajustes = {
    A: aj({ qtdComprada: 100, familia: 815 }),
    B: { preco: "10" },
    C: aj({ qtdComprada: 50, familia: 900, verbaFixa: 1 }),
  };
  const efetivos = camposEfetivosDaConsulta(ajustes, { 815: { bonificacao: 4 } });
  eq(efetivos.A.qtdBonificada, 4, "grade: A com a parte da 815");
  eq(efetivos.B, undefined, "grade: B sem reforma");
  eq(efetivos.C === ajustes.C.reforma, true, "grade: C sem total, o mesmo objeto (o memo da linha não redesenha)");
}

// ── 8. trocarTotais: guarda só o que foi informado ─────────────────────────────
{
  const antes = { 815: { bonificacao: 30 } };
  eq(trocarTotais(antes, 815, { bonificacao: 30, verba: 500 }), { 815: { bonificacao: 30, verba: 500 } }, "trocar: acrescenta a verba");
  eq(trocarTotais(antes, 815, {}), {}, "trocar: os dois vazios apagam a família");
  eq(trocarTotais(antes, 815, { bonificacao: undefined, verba: undefined }), {}, "trocar: undefined apaga");
  eq(trocarTotais(antes, 900, { verba: 1 }), { 815: { bonificacao: 30 }, 900: { verba: 1 } }, "trocar: outra família ao lado");
  eq(antes, { 815: { bonificacao: 30 } }, "trocar: a entrada não é alterada");
  // Zero é um total informado (o comprador pode zerar a bonificação de todos).
  eq(trocarTotais({}, 815, { bonificacao: 0 }), { 815: { bonificacao: 0 } }, "trocar: zero é guardado");
}

console.log(falhas === 0
  ? `sp24: ${conferencias} conferências, todas passaram.`
  : `sp24: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
