/**
 * sp61: alterar e cancelar o pré-pedido, no front (spec docs/superpowers/specs/2026-12-14-simulador-alterar-cancelar-pre-pedido-design.md).
 * Sem banco e sem rede: quando dá para alterar ou cancelar, o motivo do cancelamento, os textos, a
 * montagem do carrinho da alteração e "a alteração mudou?".
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp61_alterar_e_cancelar.mjs
 */
import {
  avisoDeCancelado, mensagemDaAlteracao, mensagemDeFalha, motivoDoCancelamento, motivoSemAlterar, motivoSemCancelar,
} from "@/lib/prePedido.ts";
import { alteracaoMudou, gradeDaAlteracaoMudou, montarAlteracao } from "@/lib/alteracaoDoPrePedido.ts";

let conferencias = 0;
let falhas = 0;
function eq(obtido, esperado, descricao) {
  conferencias++;
  const ok = Object.is(obtido, esperado) || JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(obtido)}`);
  }
}

// ── 1. Quando dá para alterar (D6, D14, D17, D18) ──
eq(motivoSemAlterar({ posicao: "L" }, []), null, "Liberado sem impedimento: altera");
eq(motivoSemAlterar({ posicao: "E" }, []), "Exportado: edite na 220", "Exportado: na 220");
eq(motivoSemAlterar({ posicao: "C" }, []), "Só pré-pedido liberado é alterado; este está cancelado.", "Cancelado");
const D17 = "Tem itens na filial 27, que você não acessa. Quem acessa todas as filiais pode alterar; ou cancele e grave de novo.";
eq(motivoSemAlterar({ posicao: "L" }, [D17]), D17, "impedimento da API");
eq(motivoSemAlterar({ posicao: "E" }, [D17]), "Exportado: edite na 220", "a posição vem antes do impedimento");

// ── 2. Quando dá para cancelar (D3) ──
eq(motivoSemCancelar({ posicao: "L" }), null, "Liberado cancela");
eq(motivoSemCancelar({ posicao: "E" }), null, "Exportado cancela");
eq(motivoSemCancelar({ posicao: "C" }), "Só pré-pedido liberado ou exportado é cancelado; este está cancelado.", "Cancelado não");
eq(motivoSemCancelar({ posicao: "D" }), "Só pré-pedido liberado ou exportado é cancelado; este está em digitação.", "D não");

// ── 3. O motivo (D5): aparado, 1 a 200 ──
eq(motivoDoCancelamento("  ").erro !== null, true, "só espaços: erro");
eq(motivoDoCancelamento("").erro !== null, true, "vazio: erro");
eq(motivoDoCancelamento("x".repeat(200)), { valor: "x".repeat(200), erro: null }, "200: ok");
eq(motivoDoCancelamento("x".repeat(201)).erro !== null, true, "201: erro");
eq(motivoDoCancelamento("  x  "), { valor: "x", erro: null }, "aparado");
eq(motivoDoCancelamento(`  ${"y".repeat(200)}  `).erro, null, "200 depois de aparar: ok");

// ── 4. Os textos ──
eq(avisoDeCancelado(44266), "Pré pedido 44266 cancelado com sucesso. LEMBRE-SE DE CANCELAR NO WINTHOR", "aviso da 9815 (D4)");
eq(mensagemDaAlteracao({ tipo: "gravado", codPrePedido: 44267, posicao: "L", substituido: 44266 }, 44266),
  "Pré-pedido 44267 gravado; o 44266 foi substituído.", "alteração gravada");
eq(mensagemDaAlteracao({ tipo: "gravado", codPrePedido: 44267, posicao: "A", substituido: 44266 }, 44266),
  "Pré-pedido 44267 gravado em análise (liberar exige o controle 30); o 44266 foi substituído.", "alteração em análise");
eq(mensagemDeFalha(409, "O pré-pedido 44266 mudou de posição (Exportado); nada foi cancelado.", "cancelamento"),
  "Não cancelou: O pré-pedido 44266 mudou de posição (Exportado); nada foi cancelado.", "falha do cancelamento");
eq(mensagemDeFalha(0, "", "cancelamento"),
  "A API não respondeu, e não dá para saber se cancelou. Consulte a lista de novo antes de tentar: ela mostra a posição real.",
  "cancelamento sem resposta");

// ── 5. O carrinho da alteração (D7, D8) ──
const itemDaLista = (codProd, codFilial, qtPedida, descricao = `P${codProd}`) => ({
  codFilial, codProd, descricao, prCompra: 1, prNet: 1, vlSt: 0, percIva: 0, percAliqInt: 0, percAliqExt: 0, qtPedida, vlIpi: 0, prFinal: 1,
});
const noCarrinho = (codProd, codFilial, qtd) => ({ chave: `${codFilial}|${codProd}`, codProd, codFilial, qtdComprada: qtd });
const pedidas = [];
const entrada = (codProd, codFilial, qtd) => {
  pedidas.push([codProd, codFilial, qtd]);
  if (codProd === 1) return { item: noCarrinho(1, codFilial, qtd), motivo: null };
  if (codProd === 2) return undefined;
  if (codProd === 3) return { item: null, motivo: "Sem preço novo calculado nesta filial (veja o quadro do produto)." };
  return undefined;
};
const m = montarAlteracao([itemDaLista(1, "7", 100), itemDaLista(1, "27", 5), itemDaLista(2, "7", 10), itemDaLista(3, "7", 4)], entrada);
eq(pedidas, [[1, "7", 100], [1, "27", 5], [2, "7", 10], [3, "7", 4]], "a quantidade gravada vai para a linha");
eq(m.itens.map((i) => i.chave), ["7|1", "27|1"], "mesmo produto em duas filiais: dois itens");
eq(m.quantidades, [{ codProd: 1, codFilial: "7", qtd: 100 }, { codProd: 1, codFilial: "27", qtd: 5 }], "quantidades da grade");
eq(m.naoVoltaram, [
  { codProd: 2, codFilial: "7", descricao: "P2", qtd: 10, motivo: "Não voltou na consulta." },
  { codProd: 3, codFilial: "7", descricao: "P3", qtd: 4, motivo: "Sem preço novo calculado nesta filial (veja o quadro do produto)." },
], "os que não voltaram, com o motivo (D8, Review Focus 5)");

// ── 6. A alteração mudou? (D12) ──
const carregado = [noCarrinho(1, "7", 100), noCarrinho(1, "27", 5)];
eq(alteracaoMudou(carregado, [noCarrinho(1, "27", 5), noCarrinho(1, "7", 100)], false), false, "iguais (outra ordem)");
eq(alteracaoMudou(carregado, [noCarrinho(1, "7", 90), noCarrinho(1, "27", 5)], false), true, "quantidade");
eq(alteracaoMudou(carregado, [...carregado, noCarrinho(9, "7", 1)], false), true, "item a mais");
eq(alteracaoMudou(carregado, [noCarrinho(1, "7", 100)], false), true, "item a menos");
eq(alteracaoMudou(carregado, carregado, true), true, "quadro mexido");

// ── 7. O modo alteração na tela (Task 7, D10, D12, D15) ──
{
  const { readFileSync, existsSync } = await import("node:fs");
  const raiz = new URL("../../../../client-new-kpi/", import.meta.url);
  const ler = (f) => (existsSync(new URL(f, raiz)) ? readFileSync(new URL(f, raiz), "utf8") : "");
  // Depois de gravar, o carrinho da alteração fica vazio dos dois lados: nada segura a saída.
  eq(alteracaoMudou([], [], false), false, "gravada (carregado e atual vazios): não segura a saída");
  const hook = ler("hooks/useAlteracaoDoPrePedido.ts");
  eq(hook !== "", true, "useAlteracaoDoPrePedido existe");
  eq(/localStorage|sessionStorage|indexedDB/.test(hook), false, "na alteração, nada vai ao navegador (Review Focus 4)");
  eq(/useState<\{ numero: number; carrinho: Carrinho;/.test(hook), true, "o carrinho da alteração é useState (preso ao número)");
  const pagina = ler("app/simulador-preco/page.tsx");
  eq(/<Suspense/.test(pagina) && /useSearchParams()/.test(pagina), true, "a página lê ?alterar= com Suspense");
  // D15: na alteração nada ia ao navegador. Desde 17/12/2026 o "Salvar simulação" saiu de vez (sp13).
  eq(/Salvar simula|localStorage/.test(pagina), false, "nada da simulação vai ao navegador, na alteração ou fora dela (D15)");
  const sair = ler("components/simulador-preco/QuadroSairDaAlteracao.tsx");
  eq(["Continuar editando", "Sair mesmo assim", "Desistir", "o que você mudou será perdido".slice(0, 0)].every((x) => sair.includes(x)), true, "os botões do quadro de sair (D11, D12)");
  eq(sair.includes("alterações não gravadas no pré-pedido"), true, "o texto de sair (spec 6.2)");
  eq(sair.includes("O que você mudou será perdido; o"), true, "o texto de desistir (spec 6.2)");
  // Revisão final (Important 1): a alteração carregada não volta a "carregando" nem a "impedido".
  eq(/usePrePedido\(baseId, numero, \{ fixo: true \}\)/.test(hook), true, "o pré-pedido da alteração não é relido no meio da edição");
  const umPre = ler("hooks/usePrePedido.ts");
  eq(/fixo[\s\S]{0,200}staleTime: Infinity/.test(umPre) && /refetchOnReconnect: !fixo/.test(umPre) && /refetchOnWindowFocus: !fixo/.test(umPre), true, "usePrePedido fixo: sem releitura");
  eq(/numero === null\s*\?\s*"fora"\s*:\s*fixa !== null && fixa\.numero === numero\s*\?\s*"pronto"/.test(hook), true, "carregada uma vez, fica \"pronto\" até sair (estado preso ao número)");
  const quadroGravar = ler("components/simulador-preco/QuadroPrePedido.tsx");
  eq(/const \[alteracaoFixa\] = useState\(alteracao\)/.test(quadroGravar) && /substitui: alteracaoFixa\.numero/.test(quadroGravar), true, "o substitui é preso quando o quadro abre");
  eq(/alteracaoAplicada !== null && \(alteracaoAplicada !== numeroAlteracao \|\| !modoAlteracao\)/.test(pagina), true, "fora do modo alteração, o que era dela some");
  // Revisão final (Important 2): gravar recarrega a lista e o pré-pedido.
  const gravarHook = ler("hooks/useGravarPrePedido.ts");
  eq(/onSettled: \(\) => cliente\.invalidateQueries\(\{ queryKey: \["simulador-preco", "pre-pedidos"\] \}\)/.test(gravarHook), true, "gravar invalida a lista de pré-pedidos");
}

// ── 8. O aviso de sair também conta a grade (Gabriel, 14/12/2026, depois da conferência em homologação) ──
// Uma qtd. digitada na grade e não levada ao carrinho se perdia sem aviso.
{
  const iniciais = { "7|1@234": { "7|66633": { qtdComprada: 1 } } };
  eq(gradeDaAlteracaoMudou(iniciais, iniciais, {}), false, "a grade como carregada: não mudou");
  eq(gradeDaAlteracaoMudou(iniciais, { "7|1@234": { "7|66633": { qtdComprada: 1 } } }, {}), false, "outro objeto, mesmos valores: não mudou");
  eq(gradeDaAlteracaoMudou(iniciais, { "7|1@234": { "7|66633": { qtdComprada: 2 } } }, {}), true, "qtd. digitada na grade: mudou");
  eq(gradeDaAlteracaoMudou(iniciais, { "7|1@234": { "7|66633": { qtdComprada: 1 }, "7|66636": { verbaPct: 5 } } }, {}), true, "edição noutra linha: mudou");
  eq(gradeDaAlteracaoMudou(iniciais, { "7|1@234": { "7|66633": { qtdComprada: 1 } }, "7|1@902": { "7|1": { netDigitado: 3 } } }, {}), true, "edição noutra consulta: mudou");
  eq(gradeDaAlteracaoMudou(iniciais, {}, {}), true, "a linha carregada voltou ao SQL: mudou");
  eq(gradeDaAlteracaoMudou(iniciais, { "7|1@234": {} }, {}), true, "a linha carregada apagada: mudou");
  eq(gradeDaAlteracaoMudou(iniciais, iniciais, { "7|1@234": { "234": { verbaTotal: 100 } } }), true, "total da negociação digitado: mudou");
  eq(gradeDaAlteracaoMudou(iniciais, iniciais, { "7|1@234": {} }), false, "totais vazios: não mudou");

  const { readFileSync } = await import("node:fs");
  const pagina = readFileSync(new URL("../../../../client-new-kpi/app/simulador-preco/page.tsx", import.meta.url), "utf8");
  eq(pagina.includes("gradeDaAlteracaoMudou(alteracao.ajustesIniciais, rascunhos, rascunhoTotais)"), true, "a página compara a grade com a carregada");
  eq(pagina.includes("}, [alteracaoNaoGravada]);") && pagina.includes("if (!alteracaoNaoGravada) return;"), true, "o aviso (link e beforeunload) usa carrinho OU grade");
}

// ── 9. O F5 pede o aviso do jeito que o Chrome mostra (Gabriel, 15/12/2026: "Atualizando a página ele só
//       deu reload"). Só preventDefault() com returnValue "" não abria a janela no Chrome dele; com um
//       texto não vazio, abriu. Os dois avisos do simulador usam a mesma função. ──
{
  const { readFileSync } = await import("node:fs");
  const { pedirAvisoDeSaida } = await import("@/lib/avisoDeSaida.ts");
  const evento = { prevenido: false, returnValue: undefined, preventDefault() { this.prevenido = true; } };
  const volta = pedirAvisoDeSaida(evento);
  eq(evento.prevenido, true, "chama o preventDefault (o jeito do padrão)");
  eq(typeof evento.returnValue === "string" && evento.returnValue.length > 0, true, "põe um texto NÃO vazio no returnValue (o jeito antigo)");
  eq(volta, evento.returnValue, "devolve o mesmo texto (o onbeforeunload antigo lê o retorno)");
  const pagina = readFileSync(new URL("../../../../client-new-kpi/app/simulador-preco/page.tsx", import.meta.url), "utf8");
  eq(pagina.includes('e.returnValue = ""'), false, "nenhum aviso da página põe returnValue vazio");
  eq(pagina.split('addEventListener("beforeunload", pedirAvisoDeSaida)').length - 1, 2, "os dois avisos (alteração e simulação) usam pedirAvisoDeSaida");
}

// ── 10. O preço negociado volta (Gabriel, 29/12/2026: "volte ao que o usuario escolheu"; spec
//       2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado, etapa A). O pré-pedido não diz se o NET
//       foi digitado: a conta do ST diz. No preço do sistema ele é sobre o custo; no digitado, sobre o NET. ──
{
  const { readFileSync } = await import("node:fs");
  const { comPrecoGravado, origemDoPreco, precosDiferentes, textoDoPreco } = await import("@/lib/alteracaoDoPrePedido.ts");
  const { compraDaLinha } = await import("@/lib/stEntrada.ts");
  const semSt = { percIva: 0, percAliqInt: 0, percAliqExt: 0 };
  // 27,68% de ST, o exemplo do gestor (65120 F25, sp49): (1 + 0,4705) × 18% − 0%… com ext 12%.
  const comSt = { percIva: 120.444444444, percAliqInt: 18, percAliqExt: 12 };
  const gravado = (prNet, vlSt, figura, vlIpi = 0) => ({ prNet, vlSt, vlIpi, ...figura });

  // Os dois pré-pedidos do Gabriel de 29/12/2026: o 44268 na F7 (NET 20 digitado, sem ST) e na F34.
  eq(origemDoPreco(gravado(20, 0, semSt), 19.182043), "digitado", "44268 F7: sem ST e diferente de hoje, volta o gravado");
  eq(origemDoPreco(gravado(16.48154, 2.7005, { percIva: 0, percAliqInt: 14.0784, percAliqExt: 0 }), 16.48154), "igual", "44268 F34: igual ao de hoje");
  // Com ST, as duas contas dão valores diferentes para o mesmo NET.
  eq(origemDoPreco(gravado(3.197064, 1.2237, comSt), 3.25), "sistema", "65120 F25 com ST de 1,2237: veio do sistema, e vale o de hoje (T2)");
  eq(origemDoPreco(gravado(3.197064, 0.8849, comSt), 3.25), "digitado", "o mesmo NET com ST de 0,8849: foi digitado (T3)");
  // Com IPI de 10%, o ST do digitado é sobre NET + IPI: (3 + 0,3) × 39,68% − 3 × 12% = 0,949440.
  eq(origemDoPreco(gravado(3, 0.9494, comSt, 0.3), 3.25), "digitado", "digitado com IPI");
  eq(origemDoPreco(gravado(3, 5, comSt), 3.25), "digitado", "não bate com nenhuma conta (9815): na dúvida, volta o gravado (T4)");
  eq(origemDoPreco(gravado(3.197064, 1.2237, comSt), 3.1970640001), "igual", "a 6ª casa decide: igual");

  // O ajuste da linha: o NET digitado como a pessoa digitaria, e a conta da linha com ele.
  const base = { reforma: { qtdComprada: 324, familia: 29 } };
  eq(comPrecoGravado(base, gravado(20, 0, semSt), 19.182043), { ...base, preco: "20", precoNet: true }, "o gravado entra como NET digitado, com a quantidade");
  eq(comPrecoGravado(base, gravado(3.197064, 0.8849, comSt), 3.25).preco, "3,197064", "com vírgula, sem perder casa");
  eq(comPrecoGravado(base, gravado(3.197064, 1.2237, comSt), 3.25), base, "o do sistema não vira edição: vale o de hoje");
  eq(comPrecoGravado(base, gravado(19.182043, 0, semSt), 19.182043), base, "igual ao de hoje: a linha abre sem preço editado");
  const produto = { vlUltPCompra: 19.182043, percIpi: 0, ...semSt };
  const linha = compraDaLinha(produto, comPrecoGravado(base, gravado(20, 0, semSt), 19.182043));
  eq([linha.net, linha.custo, linha.netDigitado], [20, 20, true], "44268 F7 alterado: NET 20 e custo 20, e vai à API como digitado");
  const comIcms = compraDaLinha({ vlUltPCompra: 4.6, percIpi: 0, ...comSt }, comPrecoGravado(base, gravado(3.197064, 0.8849, comSt), 3.326720));
  eq([comIcms.net, comIcms.custo], [3.197064, 4.082011], "com ST: o mesmo NET e o mesmo custo de quando foi gravado");

  // O aviso: só o que difere, na ordem do pré-pedido, dizendo qual ficou.
  const itens = [
    { ...itemDaLista(55044, "7", 324, "AMAC DOWNY"), ...gravado(20, 0, semSt) },
    { ...itemDaLista(55044, "34", 648, "AMAC DOWNY"), ...gravado(16.48154, 0, semSt) },
    { ...itemDaLista(65120, "25 ", 10, "SAB"), ...gravado(3.197064, 1.2237, comSt) },
    { ...itemDaLista(9, "7", 1, null), ...gravado(5, 0, semSt) },
  ];
  const hoje = { "55044|7": 19.182043, "55044|34": 16.48154, "65120|25": 3.25 };
  const lista = precosDiferentes(itens, (codProd, codFilial) => hoje[`${codProd}|${codFilial}`]);
  eq(lista, [
    { codProd: 55044, codFilial: "7", descricao: "AMAC DOWNY", gravado: 20, hoje: 19.182043, ficou: "gravado" },
    { codProd: 65120, codFilial: "25", descricao: "SAB", gravado: 3.197064, hoje: 3.25, ficou: "hoje" },
  ], "o aviso: só os diferentes; o que não voltou na consulta já tem o aviso dele");
  eq(textoDoPreco(lista[0]), "ficou o do pré-pedido, 20,0000 (hoje é 19,182043).", "o texto do que ficou com o gravado");
  eq(textoDoPreco(lista[1]), "o preço do sistema mudou de 3,197064 para 3,2500. Ficou o de hoje.", "o texto do que veio de hoje");
  eq(textoDoPreco({ ...lista[0], hoje: 0 }), "ficou o do pré-pedido, 20,0000 (hoje não há preço no cadastro).", "produto sem última compra");

  // Abrir e desistir sem mexer não pergunta nada: o preço que voltou já faz parte do carregado.
  const iniciais = { "7|1@29": { "7|55044": comPrecoGravado(base, gravado(20, 0, semSt), 19.182043) } };
  eq(gradeDaAlteracaoMudou(iniciais, structuredClone(iniciais), {}), false, "o preço que voltou não é alteração não gravada");
  eq(gradeDaAlteracaoMudou(iniciais, { "7|1@29": { "7|55044": base } }, {}), true, "apagar o NET para usar o de hoje é");

  // A ligação: o hook usa a regra e a página mostra o aviso.
  const ler = (f) => readFileSync(new URL(`../../../../client-new-kpi/${f}`, import.meta.url), "utf8");
  // A montagem saiu do hook para lib/montagemDaAlteracao.ts (30/12/2026), testada na sp113.
  const montagem = ler("lib/montagemDaAlteracao.ts");
  eq(/montarDaConsulta\(/.test(ler("hooks/useAlteracaoDoPrePedido.ts")) && /comPrecoGravado\(/.test(montagem) && /precosDiferentes\(/.test(montagem), true,
    "a montagem traz o preço gravado e a lista do aviso");
  eq(/precos=\{alteracao\.precos\}/.test(ler("app/simulador-preco/page.tsx")), true, "a página passa os preços diferentes à faixa");
  const faixa = ler("components/simulador-preco/FaixaDaAlteracao.tsx");
  eq(/textoDoPreco\(/.test(faixa) && /Ver todos/.test(faixa), true, "a faixa mostra o texto, e os demais atrás de Ver todos");
  // Numa janela baixa o aviso tirava as linhas da grade: recolhido, fica só o título, que nunca some.
  eq(/aberto \? "Recolher" : "Ver preços"/.test(faixa) && !/setAberto\(null\)|onFechar/.test(faixa), true, "o aviso recolhe até o título, e não some");
  eq(/alteracao\.precos\.length > 0 \? "min-h-\[28rem\] flex-1" : "min-h-0 flex-1"/.test(ler("app/simulador-preco/page.tsx")), true,
    "com o aviso aberto em janela baixa, a grade não encolhe até sumir: a página rola");
  eq(/apague o Custo NET da linha e adicione de novo ao carrinho/.test(faixa.replace(/\s+/g, " ")), true, "a faixa diz como usar o de hoje");
}

console.log(`${conferencias - falhas}/${conferencias} conferências ${falhas ? `— ${falhas} FALHA(S)` : "OK"}`);
process.exit(falhas ? 1 : 0);
