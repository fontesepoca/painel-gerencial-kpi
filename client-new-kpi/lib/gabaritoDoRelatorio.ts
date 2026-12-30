/**
 * A TABELA GABARITO do Relatório Pré-Compra (spec 2026-12-17-simulador-tabela-gabarito): o que é cada
 * campo do papel e como se calcula, em linguagem de COMPRADOR. Nenhum nome de tabela do banco aqui: a
 * versão técnica é o docs/rotinas/simulador-preco/RELATORIO_PRE_COMPRA.md. Os dois convivem, e a sp78
 * garante que toda coluna que o papel imprime tem a sua linha aqui (e que o Furo não volta).
 *
 * O exemplo das contas é o produto 65118 na filial 7, em produção, 17/12/2026 (sp75). O do Fut e o do GROSS dep. são
 * com números redondos, e a sp78 os refaz com as contas do simulador (29/12/2026).
 *
 * O campo com outro nome na grade diz os dois nomes, e o da grade vai também nos `apelidos`, para a busca. A sp78 lê os
 * nomes do catálogo da grade: trocou lá, ela cobra a troca aqui.
 */

import { TEXTO_DA_COBERTURA, TEXTO_DA_COBERTURA_NO_RITMO, TEXTO_DO_GMES, TEXTO_DO_MES } from "@/lib/coberturaDoEstoque";

export type AbaDoGabarito = "cabecalho" | "colunas" | "resumo" | "contas" | "cores";

export const ABAS_DO_GABARITO: readonly { id: AbaDoGabarito; rotulo: string }[] = [
  { id: "cabecalho", rotulo: "Cabeçalho e produto" },
  { id: "colunas", rotulo: "Colunas" },
  { id: "resumo", rotulo: "Resumo do fornecedor" },
  { id: "contas", rotulo: "As contas" },
  { id: "cores", rotulo: "As cores" },
];

export interface CampoDoGabarito {
  /** A sigla como sai no papel. */
  campo: string;
  /** Quando a coluna tem dois campos, um em cima do outro. */
  linha: 1 | 2 | null;
  /** O nome sem abreviação. */
  significado: string;
  /** Como se lê ou como se calcula. */
  explicacao: string;
  aba: "cabecalho" | "colunas" | "resumo";
  /** Palavras a mais que a busca acha: o papel imprime o NOME do mês ("Nov"), não "(mês −1)"; e o nome na grade. */
  apelidos?: string;
}

const cab = (campo: string, significado: string, explicacao: string): CampoDoGabarito => ({
  campo,
  linha: null,
  significado,
  explicacao,
  aba: "cabecalho",
});
const col = (campo: string, linha: 1 | 2 | null, significado: string, explicacao: string): CampoDoGabarito => ({
  campo,
  linha,
  significado,
  explicacao,
  aba: "colunas",
});

const res = (campo: string, significado: string, explicacao: string, apelidos?: string): CampoDoGabarito => ({
  campo,
  linha: null,
  significado,
  explicacao,
  aba: "resumo",
  ...(apelidos ? { apelidos } : {}),
});

/** Os nomes que o papel imprime nas colunas dos meses passados (formatoDoPapel.rotulosDosMeses). */
const MESES = "Jan Fev Mar Abr Mai Jun Jul Ago Set Out Nov Dez";

/** Na ordem do papel: o cabeçalho da folha, o painel do produto, as colunas e a linha TOTAL. */
export const CAMPOS_DO_GABARITO: readonly CampoDoGabarito[] = [
  // ── O cabeçalho da folha ──
  cab("Contato", "Contato do fornecedor", "O representante do fornecedor, com os telefones do representante e do fabricante."),
  cab("Emissão", "Data e hora da emissão", "Quando o relatório foi gerado."),
  cab("Página", "Número da folha", "Página X de Y, contando o relatório inteiro. Cada fornecedor começa numa folha nova."),
  cab("Forn", "Fornecedor", "Código e nome do fornecedor dos produtos da folha."),
  cab("Pz Pgto", "Prazo de pagamento", "O plano de pagamento padrão do fornecedor."),
  cab("Frete", "Tipo de frete (CIF ou FOB)", "Duas caixas em branco para marcar à mão na negociação: CIF, o fornecedor paga o frete; FOB, nós pagamos."),
  cab("Cenário da reforma", "Cenário da Reforma Tributária", "O cenário escolhido no simulador, por exemplo 2026 Oficial RFB. Vale para toda a faixa Reforma da folha."),
  cab("Com / Sem ICMS sobre a CBS", "Qual conta da Reforma foi usada", "Sai no fim da linha do cenário. \"Com ICMS sobre a CBS (lei MG)\": a CBS entra na base do ICMS e do ST. \"Sem ICMS sobre a CBS\": não entra. Cada cenário tem a sua marca no quadro Parâmetros. No de 2026 sai sempre \"Sem\": a lei começa em 2027."),
  cab("Região", "Região de preço", "A região de preço da consulta. Uma só quando todas as filiais usam a mesma; senão, uma por filial (\"F7: 1 · F27: 83\")."),
  // ── O painel do produto, à esquerda das colunas ──
  cab("PesoBr", "Peso bruto", "Peso bruto da unidade, em quilos."),
  cab("Repos", "Tempo de reposição", "Quantos dias o fornecedor leva para repor."),
  cab("Cx", "Unidades por caixa", "Quantas unidades vêm na caixa de compra, do cadastro do produto. É a Qt unid. cx da grade."),
  cab("Palet", "Caixas por palete", "Normalmente, o total de caixas num palete. Em revisão: em alguns produtos o cadastro não é igual a Las × Alt."),
  cab("Alt", "Altura do palete, em camadas", "Quantas camadas o palete tem."),
  cab("Las", "Lastro do palete: caixas por camada", "Quantas caixas cabem numa camada."),
  cab("Pick", "Capacidade do picking", "Quanto cabe no endereço de separação do produto."),
  cab("Pis/Cof", "PIS e COFINS na entrada", "RET = retido; D/C = débito e crédito; ND = não definido na tributação de entrada."),

  // ── As colunas de cada filial ──
  col("Fil", null, "Filial", "Código da filial, em negrito, numa célula que ocupa as quatro linhas da filial (nomes, valores, nomes, valores). \"#2\" embaixo do número marca a mesma filial de novo, com outra tributação, como na grade."),
  col("ICMS", 1, "Situação do ICMS", "Como o ICMS do produto é tratado na filial, por exemplo ST."),
  col("%CKT", 2, "Percentual CKT", "O percentual CKT do produto na filial."),
  col("Ult.Pr", 1, "Último preço de compra", "O último preço de compra da filial."),
  col("Cla", 2, "Classe do produto", "A classe do produto na filial (ou a do produto, se a filial não tiver)."),
  { ...col("NET", 1, "Custo de compra sem o ST", "Ult.Pr − ST ult ent: o NET (sem ST) da grade, com 4 casas. Quando o comprador digita o NET na grade, sai o digitado, e ele aparece também em Compra › Preço, em azul."), apelidos: "NET (sem ST)" },
  col("ST ult ent", 2, "Valor do ST de entrada", "O ST em reais por unidade, com os percentuais da última entrada: a coluna ST entrada da grade. Já está dentro do custo de compra (Ult.Pr). Com um custo digitado na tela, é o ST desse custo. Não é o ST que soma no Fin."),
  col("Valor", 1, "Valor da última entrada", "O preço unitário da última nota de entrada."),
  col("Data", 2, "Data da última entrada", "A data da última nota de entrada."),
  col("Qde", 1, "Quantidade da última entrada", "Quantas unidades entraram na última nota."),
  col("C.Méd.F", 2, "Custo médio financeiro", "O custo médio financeiro do estoque. É a base da margem (MC)."),
  col("Atual", 1, "Venda do mês atual", `Quanto a filial vendeu neste mês, até ontem. ${TEXTO_DO_MES}`),
  col("P.Pend", 2, "Pedido pendente", "Quantidade já pedida ao fornecedor e ainda não entregue."),
  { ...col("(mês −1)", 1, "Venda do mês passado", `Sai com o nome do mês, por exemplo "Nov". ${TEXTO_DO_MES}`), apelidos: MESES },
  col("Tr:", 2, "Em trânsito", "Quantidade a caminho da filial."),
  { ...col("(mês −2)", 1, "Venda de dois meses atrás", `Sai com o nome do mês, por exemplo "Out". ${TEXTO_DO_MES}`), apelidos: MESES },
  col("G. Mês", 2, "Giro do mês", `${TEXTO_DO_GMES} Ver "As contas".`),
  { ...col("(mês −3)", null, "Venda de três meses atrás", `Sai com o nome do mês, por exemplo "Set". ${TEXTO_DO_MES}`), apelidos: MESES },
  col("Res", 1, "Estoque reservado", "Quantidade já reservada para pedidos de clientes."),
  { ...col("Cobe.R", 2, "Cobertura no ritmo do mês", `${TEXTO_DA_COBERTURA_NO_RITMO} "—" = antes do 5º dia útil ou filial sem calendário; "s/vnd" = nada vendido no mês até ontem. Na grade é a Meses de estoque pela venda deste mês. Ver "As contas".`), apelidos: "Meses de estoque pela venda deste mês" },
  col("Disp", 1, "Estoque disponível", "O que dá para vender hoje: estoque − reservado − bloqueado. Pode ser negativo."),
  col("Avar", 2, "Avaria", "Quantidade avariada ou indenizada."),
  { ...col("Cobe", 1, "Cobertura de estoque", `${TEXTO_DA_COBERTURA} "s/giro" = tem estoque e não vendeu nada nos três meses. Na grade é a Meses de estoque pela média de 3 meses. Ver "As contas".`), apelidos: "Meses de estoque pela média de 3 meses" },
  col("Venc", 2, "Estoque vencido", "Unidades com validade vencida nos endereços do depósito."),
  col("PV", 1, "Preço de venda", "O preço de venda da tabela da região da filial."),
  col("MC", 2, "Margem de contribuição", "(1 − C.Méd.F ÷ PV) × 100. Sai 100,00 quando o custo é zero."),
  col("P.Revista", 1, "Preço revista", "O preço revista da tabela de preço, na região da filial. O mesmo da grade. Sai \"-\" quando não está cadastrado."),
  col("P.Oferta", 2, "Preço oferta", "O preço da oferta que vale hoje para o produto, na filial e na região dela. Com mais de uma oferta, a de maior preço. Sai \"-\" quando não há oferta nessa região."),
  col("Fut", 1, "Preço futuro simulado, sem o ST", "O preço de venda antes da reforma, que o simulador calcula com o custo e os percentuais da tela. A verba e a bonificação não entram nele. Ver \"As contas\"."),
  { ...col("Fin", 2, "Preço final simulado, com o ST", "Fut + o ST de saída, da tabela de preço ou digitado no quadro. Na grade é o Preço antes reforma."), apelidos: "Preço antes reforma" },
  col("%IPI", 1, "Percentual do IPI", "A alíquota do IPI na entrada."),
  col("%ST", 2, "Percentual do ST de entrada", "O percentual do ST com o IVA e as alíquotas da última entrada: (1 + IVA) × alíquota interna − alíquota externa. O mesmo que a grade mostra embaixo da ST entrada."),
  col("%IVA", 1, "Percentual do IVA", "A margem de valor agregado do ST da última entrada."),
  col("Qde", 1, "Quantidade negociada (Compra)", "A quantidade negociada, sempre em unidades, mesmo quando foi digitada em caixas, camadas ou paletes. Em branco quando não há, para escrever à mão."),
  { ...col("Bonif", 2, "Unidades bonificadas (Compra)", "As unidades que vêm de graça, se houver. Na grade é a coluna Un. bonificadas."), apelidos: "Un. bonificadas Quantidade bonificada" },
  col("Preço", null, "Custo de compra negociado (Compra)", "O custo de compra digitado na grade, sem o ST."),
  { ...col("%", 1, "Verba total em percentual", "A soma da Verba %, do Sell in % e do Sell out % digitados. É só a soma: no preço, a verba entra sobre a base escolhida (NET ou GROSS), e o sell in e o sell out, sempre sobre o NET. Na grade é a Verba total %."), apelidos: "Verba % Sell in % Sell out % Verba total %" },
  col("R$", 2, "Verba em reais", "A verba fixa digitada, em reais por unidade."),
  { ...col("Alíquota Efetiva", 1, "CBS e IBS somados, em %", "A alíquota da CBS (Contribuição sobre Bens e Serviços) mais a do IBS (Imposto sobre Bens e Serviços) no cenário da reforma, já com a redução do produto. É a Alíquota efetiva da grade, que mostra também cada uma."), apelidos: "CBS % IBS %" },
  { ...col("CBS+IBS R$", 2, "CBS e IBS somados, em reais", "A CBS e o IBS da venda, em reais por unidade. Não é o crédito da compra, que fica na aba Custo da grade."), apelidos: "CBS R$ IBS R$" },
  { ...col("NET dep.", 1, "Preço líquido depois da reforma", "O preço sem os impostos da venda (CBS, IBS, ICMS, PIS, COFINS e ST): o custo líquido mais a margem. Na grade é o NET depois reforma. Ver \"As contas\"."), apelidos: "NET depois reforma" },
  { ...col("GROSS dep.", 2, "Preço bruto depois da reforma", "O preço novo, com todos os impostos da venda (CBS, IBS, ICMS, PIS, COFINS e ST). Na grade é o Preço sugerido sistema. Ver \"As contas\"."), apelidos: "Preço sugerido sistema" },
  col("Dif %", 1, "Diferença percentual", "(GROSS dep. − Fin) ÷ Fin: quanto o preço muda com a reforma. Negativa: a reforma barateia."),
  col("Dif R$", 2, "Diferença em reais", "GROSS dep. − Fin."),
  col("— (motivo)", null, "Por que a reforma não foi calculada", "No lugar das colunas da Reforma: Sem tributação RTC, Calculadora indisponível, Sem resposta da calculadora ou Inconsistência."),
  col("TOTAL", null, "A linha TOTAL do produto", "Soma as filiais, cada uma UMA vez (mesmo com #2): vendas, P.Pend, Tr:, G. Mês, Res, Disp, Avar, Venc. A compra (Qde e Bonif) soma todas as linhas. O nome de cada soma leva \"T.\" na frente: T.Disp é a soma do Disp. Cobe e Cobe.R não são soma, e saem sem o \"T.\": ver \"As contas\"."),
  col("Anotações", null, "Espaço para escrever à mão", "O espaço com linhas embaixo de cada produto. Também dá para escrever no painel do produto, embaixo dos dados, e nas colunas Compra e Verba, que saem brancas."),
  col("-", null, "Traço no lugar do zero", "Nos produtos e no TOTAL, o número que seria zero sai com um traço claro, para achar logo o que tem número. Compra e Verba sem nada digitado saem em branco, para escrever à mão."),

  // ── O resumo do fornecedor: depois do último produto de cada fornecedor ──
  res("TOTAL FORNECEDOR:", "A soma dos produtos impressos", "Logo depois do último produto: as mesmas colunas da linha TOTAL, somando todos os produtos do fornecedor que saíram no relatório. Sem Cobe e Cobe.R."),
  res("FIL", "Filial", "Em todos os blocos do resumo, uma linha por filial da consulta. O resumo olha o fornecedor INTEIRO nessas filiais, não só os produtos impressos."),
  res("RL(Fat)", "Receita líquida faturada", "Resumo Faturamento: o faturamento do fornecedor no mês, sem o checkout (CKT). Um bloco de colunas por mês: o atual e os três anteriores.", "faturamento receita"),
  res("CMV", "Custo da mercadoria vendida", "Resumo Faturamento e Resumo Impostos: o custo do que foi vendido no mês."),
  res("%LB", "Percentual de lucro bruto", "(Faturado − CMV) ÷ Faturado. Na linha de total do Resumo Faturamento, o lucro bruto do fornecedor inteiro. No Resumo Impostos, fica em branco nos subtotais e no total.", "margem"),
  res("Peso", "Peso vendido, em kg", "Resumo Faturamento: o peso de tudo o que foi vendido no mês."),
  res("RL/Kg", "Receita por quilo", "Resumo Faturamento: a receita do mês ÷ o peso vendido."),
  res("%CKT", "Percentual do checkout", "Resumo Faturamento: quanto o custo do checkout pesa sobre a venda do mês. Na linha de total fica em branco, como no relatório antigo."),
  res("VENCIDO", "Verbas vencidas", "Resumo de Verbas / Estoque: as verbas a receber do fornecedor que já venceram. (*) São as verbas do grupo, conforme o fornecedor principal.", "verba"),
  res("A Vencer", "Verbas a vencer", "Resumo de Verbas / Estoque: as verbas a receber que ainda não venceram.", "verba"),
  res("Custo Rep", "Estoque a custo de reposição", "Resumo de Verbas / Estoque: o estoque do fornecedor na filial, a custo de reposição."),
  res("Pr.Venda", "Estoque a preço de venda", "Resumo de Verbas / Estoque: o mesmo estoque, a preço de venda."),
  res("Meses R$", "Meses de estoque, em reais", "Estoque a preço de venda ÷ média da venda (com checkout) dos 3 meses fechados. É o número do relatório antigo, com 1 casa. Sem venda: s/venda.", "cobertura estoque"),
  res("Meses Qtd", "Meses de estoque, em quantidade", "Disponível ÷ (venda em unidades dos 3 meses fechados ÷ 3): a mesma conta da Cobe, para o fornecedor inteiro. No total, soma o disponível e a venda de todas as filiais antes de dividir. Soma unidades de embalagens diferentes, como a linha TOTAL FORNECEDOR. Sem venda: s/venda.", "cobertura estoque"),
  res("ICMS", "Tributação de ICMS", "Resumo Estoque e Resumo Impostos: o tipo de tributação dos produtos (por exemplo, ST ou D/C). Uma linha por combinação, com o subtotal da filial embaixo."),
  res("PIS/COFINS", "Tributação de PIS e Cofins", "Resumo Estoque: D/C quando os produtos têm débito e crédito de PIS e Cofins; RETIDO quando não. No Resumo Impostos é a coluna PIS/COF do começo da linha."),
  res("EST (Custo)", "Estoque a custo", "Resumo Estoque: o estoque daquela tributação, a custo de reposição."),
  res("EST (PVenda)", "Estoque a preço de venda", "Resumo Estoque: o estoque daquela tributação, a preço de venda."),
  res("TOTAL FORNECEDOR =>", "O total do bloco", "No fim do Resumo Estoque e do Resumo Impostos: a soma de todas as filiais."),
  res("%LB Min", "Lucro bruto mínimo", "Resumo Impostos: a margem mínima cadastrada para aquela tributação; sem cadastro, 12."),
  res("Faturado", "Valor faturado", "Resumo Impostos: o faturamento do mês naquela tributação, menos as devoluções. Um bloco por mês: o atual e os dois anteriores."),
  res("ST", "Substituição tributária", "Resumo Impostos: o ST faturado no mês."),
  res("%ST", "Percentual do ST", "Resumo Impostos: ST ÷ Faturado. Em branco nos subtotais e no total."),
  res("PIS/COF", "PIS do mês", "Resumo Impostos, dentro de cada mês: apesar do nome, só o PIS do mês, sem o Cofins, como no relatório antigo; nos produtos isentos, zero. A PIS/COF do começo da linha é outra: a tributação, D/C ou RETIDO."),
  res("%P/C", "Percentual do PIS", "Resumo Impostos: PIS/COF ÷ Faturado (só o PIS, como a coluna PIS/COF). Em branco nos subtotais e no total."),
  res("(continuação)", "Bloco partido entre folhas", "Quando o Resumo Estoque ou o Resumo Impostos não cabe numa folha, ele segue na próxima com o cabeçalho de novo. A quebra cai sempre entre filiais."),
  res("Sem movimento no período", "Bloco sem dados", "O fornecedor não teve faturamento, verba ou estoque naquele bloco nas filiais da consulta."),
];

export interface ContaDoGabarito {
  nome: string;
  conta: string;
  exemplo: string;
  porque: string;
}

export const CONTAS_DO_GABARITO: readonly ContaDoGabarito[] = [
  {
    nome: "Venda do mês",
    conta: "O que saiu na filial no mês, pela data da nota, menos o que o cliente devolveu.",
    exemplo: "Set 876 · Out 1.392 · Nov 2.988 · Dez até ontem 1.524.",
    porque: "É a mesma fonte da rotina antiga e bate unidade por unidade com o movimento do estoque.",
  },
  {
    nome: "Disp",
    conta: "Estoque − reservado − bloqueado.",
    exemplo: "11.355.",
    porque: "É o que dá para vender hoje: o reservado já tem dono e o bloqueado não sai.",
  },
  {
    nome: "G. Mês",
    conta: "(mês −1 + mês −2 + mês −3) ÷ 3, só meses fechados.",
    exemplo: "(876 + 1.392 + 2.988) ÷ 3 = 1.752 por mês.",
    porque: "O mês atual fica de fora porque ainda está pela metade: puxaria a média para baixo.",
  },
  {
    nome: "Cobe",
    conta: "Disp ÷ G. Mês, em meses.",
    exemplo: "11.355 ÷ 1.752 = 6,5 meses.",
    porque: "A medida estável: quanto o estoque dura no ritmo normal dos últimos 3 meses.",
  },
  {
    nome: "Ritmo",
    conta: "Venda do mês até ontem ÷ dias úteis passados × dias úteis do mês.",
    exemplo: "1.524 ÷ 12 × 21 = 2.667 por mês.",
    porque: "Conta dias úteis, para o fim de semana não derrubar a projeção. Só a partir do 5º dia útil, para dois dias bons no começo do mês não dispararem a conta.",
  },
  {
    nome: "Cobe.R",
    conta: "Disp ÷ Ritmo, em meses.",
    exemplo: "11.355 ÷ 2.667 = 4,3 meses.",
    porque: "Mostra o agora que a média esconde: aqui o produto vende acima da média, e o estoque acaba antes do que a Cobe sugere.",
  },
  {
    nome: "TOTAL",
    conta: "Cobe: soma dos Disp ÷ soma dos G. Mês. Cobe.R: soma dos Disp ÷ soma dos ritmos, só as filiais que já têm ritmo (\"—\" se nenhuma tem). Primeiro soma, depois divide. Disp negativo conta como zero nas duas coberturas (a coluna Disp do TOTAL soma o número como está).",
    exemplo: "Filiais com Disp 300 e 100, G. Mês 100 e 100: 400 ÷ 200 = 2,0 meses.",
    porque: "Não é a média das coberturas: assim uma filial pequena com 30 meses não distorce o total. Cada filial conta uma vez.",
  },
  {
    // O preço antes e depois da reforma (Gabriel, 29/12/2026, ao perguntar de onde vem o Fut).
    nome: "Fut e Fin",
    conta: "Fut: custo da conta ÷ (1 − (margem + ICMS + PIS + COFINS + CBS da venda) ÷ 100). Fin: Fut + ST. O custo da conta é o custo de compra + IPI + frete − os créditos de ICMS, PIS, COFINS e CBS da compra.",
    exemplo: "Com números redondos: custo da conta 7,00, margem 20% e ICMS 10%: 7,00 ÷ 0,70 = 10,00 de Fut. Com ST de 1,00, o Fin é 11,00.",
    porque: "É o preço antes da reforma. Muda com o custo e os percentuais trocados na tela; a verba e a bonificação não mudam o Fut nem o Fin, só o GROSS dep.",
  },
  {
    nome: "GROSS dep.",
    conta: "NET dep.: custo líquido + margem. GROSS dep.: NET dep. + ICMS + PIS + COFINS + CBS + IBS + ST. O custo líquido já desconta os créditos de CBS e IBS da compra e a verba.",
    exemplo: "No mesmo exemplo, com custo líquido 7,00: 7,00 + 2,00 de margem = 9,00 de NET dep. Mais ICMS 1,00, CBS 0,0810 (0,9%), IBS 0,0090 (0,1%) e ST 1,00: GROSS dep. 11,09. Contra o Fin: Dif +0,09, ou 0,82%.",
    porque: "É o preço depois da reforma, o Preço sugerido sistema da grade. A CBS e o IBS são somados por fora, sobre o NET dep.; no Fut, a CBS ainda vai por dentro do preço.",
  },
  {
    // A coluna da grade (18/12/2026, spec 2026-12-18-simulador-custo-medio): o papel continua no C.Méd.F.
    nome: "Custo médio",
    conta: "Na grade, a flag \"Custo médio\" escolhe: Custo médio do estoque = o C.Méd.F do papel (o custo médio do estoque da filial); 3 últimas entradas = (qtd × custo de cada nota) somados ÷ qtd somada, das 3 últimas notas de compra da filial. O papel mostra sempre o C.Méd.F.",
    exemplo: "C.Méd.F 75,05; as 3 últimas notas a 81,05 cada: média 81,05.",
    porque: "O C.Méd.F mistura o estoque antigo com as compras novas e demora a mostrar um aumento; as 3 últimas entradas mostram o custo de compra de agora. Nenhuma conta (MC, preço) usa a coluna.",
  },
  {
    // A coluna da grade (18/12/2026, spec 2026-12-18-simulador-giro-diario): a conta do GiroDia da 9815.
    nome: "G. dia",
    conta: "Só na grade: (venda líquida dos 3 meses fechados + deste mês até ontem) ÷ dias úteis da filial do 1º dia de 3 meses atrás até hoje (o calendário do Winthor), em 2 casas. Sem dia útil, 0. No TOTAL, a soma do G. dia de cada filial.",
    exemplo: "Em 15/12, filial 7: 876 + 1.392 + 2.988 + 1.524 = 6.780 ÷ 74 dias úteis = 91,62 por dia.",
    porque: "É o GiroDia que a 9815 calcula e não imprime. Os dias contam até hoje e a venda só até ontem: no meio do dia o número sai um pouco menor, como na 9815.",
  },
];

export interface CorDoGabarito {
  onde: string;
  cor: string;
  quando: string;
  /** Os tons do papel (globals.css, .rpc-*), para a amostra da impressão. Vazio = sem cor. A sp78 confere. */
  tons: readonly string[];
}

export const CORES_DO_GABARITO: readonly CorDoGabarito[] = [
  { onde: "Fundo da Fil", cor: "a cor da filial", quando: "Sempre a mesma, em qualquer consulta: 7 azul-céu, 12 amarelo, 24 lilás, 25 verde-limão, 27 rosa e 34 turquesa. As outras filiais também têm cor fixa (cinza, areia ou uma destas).", tons: ["#e7f6fe", "#fff3d0", "#f6f0ff", "#ecfad5", "#feeff4", "#dafcf9", "#f2f3f7", "#f8f2eb"] },
  { onde: "Fundo da linha, 1º produto da folha", cor: "a mesma cor, bem clara", quando: "O resto da linha da filial leva a cor dela quase branca, para o olho seguir a linha sem disputar com os números.", tons: ["#f8fcff", "#fffcf2", "#fcfbff", "#fafef3", "#fffbfc", "#f5fefd", "#fbfcfd", "#fdfbf9"] },
  { onde: "Fundo da linha, 2º produto da folha", cor: "um pouco mais forte", quando: "Para o segundo produto não se confundir com o primeiro.", tons: ["#f1fafe", "#fff8e3", "#faf6ff", "#f4fce6", "#fef5f8", "#e9fdfb", "#f7f8fa", "#fbf7f3"] },
  { onde: "TOTAL, Compra, Verba e Anotações", cor: "sem cor", quando: "O TOTAL não é de uma filial; os outros esperam a escrita à mão.", tons: [] },
  { onde: "Nome das colunas", cor: "cinza", quando: "Em cada filial e no TOTAL, o nome sai pequeno e cinza, em cima do seu valor, que é preto. No alto do produto ficam só os grupos (Estoque, Compra, Verba…).", tons: ["#5b636d"] },
  { onde: "Cobe e Cobe.R", cor: "vermelho", quando: "Menos de 1 mês de estoque: risco de faltar.", tons: ["#a01208"] },
  { onde: "Cobe e Cobe.R", cor: "âmbar", quando: "Mais de 3 meses, ou \"s/giro\": estoque parado. Cada cobertura com a sua cor.", tons: ["#7a4504"] },
  { onde: "Fut e Fin", cor: "verde / vermelho", quando: "Abaixo / acima do PV de hoje.", tons: ["#0f5f3c", "#a01208"] },
  { onde: "Dif % e Dif R$", cor: "verde / vermelho", quando: "A reforma barateia / encarece.", tons: ["#0f5f3c", "#a01208"] },
  { onde: "Compra e Verba", cor: "azul", quando: "O número que o comprador digitou.", tons: ["#1a44c0"] },
];

/** Minúscula e sem acento, para a busca achar "disponivel" em "disponível". */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * A busca do painel: procura no campo e no significado, em TODAS as abas de campos (o comprador pode
 * estar numa aba e buscar o campo de outra). Vazia: nada, e a tela volta à aba escolhida.
 */
export function buscarCampos(busca: string): readonly CampoDoGabarito[] {
  const b = normalizar(busca.trim());
  if (b === "") return [];
  return CAMPOS_DO_GABARITO.filter((c) => normalizar(`${c.campo} ${c.significado} ${c.apelidos ?? ""}`).includes(b));
}
