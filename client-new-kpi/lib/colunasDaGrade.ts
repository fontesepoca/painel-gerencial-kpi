import { GRUPOS_RECOLHIVEIS, type GrupoRecolhivel } from "@/lib/gruposRecolhiveis";

/**
 * AS COLUNAS DA GRADE DO SIMULADOR e o que esconder (spec 2026-12-03-simulador-escolher-colunas;
 * Gabriel, 03/12/2026: o botão do canto da 9815, onde o comprador marca os campos que quer ver).
 *
 * `posicao` é o nth-child da célula na linha (1 = a coluna fixa do produto, que não entra aqui: o
 * Código não sai; o Nome e a Filial são partes dela, tratadas pela tela). A tela junta o que o
 * painel esconde com o que a setinha dos grupos encolhe (`posicoesEscondidas`) e gera um <style>
 * (`cssDasColunas`): as células continuam na página, e as faixas de cor por posição do globals.css
 * não mudam. Coluna nova na grade muda este catálogo, as faixas e `GRUPOS_RECOLHIVEIS` juntos.
 * Teste: sp32.
 */

export type GrupoDaGrade =
  | "identificacao"
  | "estoque"
  | "vendas"
  | "compra"
  | "entrada"
  | "custo"
  | "saida"
  | "preco"
  | "reforma";

export const GRUPOS_DA_GRADE: ReadonlyArray<{ id: GrupoDaGrade; titulo: string; primeira: number; ultima: number }> = [
  { id: "identificacao", titulo: "Identificação", primeira: 2, ultima: 6 },
  // Estoque com 5 desde 28/12/2026 (o Próx. venc. no fim): tudo depois dele andou mais 1.
  { id: "estoque", titulo: "Estoque", primeira: 7, ultima: 11 },
  // Vendas com 7 desde 17/12/2026 (G. Mês, Cob. e Cob. ritmo): tudo depois dela andou 3 posições.
  // Com 8 desde 18/12/2026 (o G. dia depois do G. Mês): tudo depois dela andou mais 1.
  { id: "vendas", titulo: "Vendas (un.)", primeira: 12, ultima: 19 },
  // Compra com 6 desde 03/12/2026 (verba % e base): tudo depois dela andou 2 posições. Com 7 no
  // mesmo dia (o 🛒 da linha, depois da verba R$/un): tudo depois dela andou mais 1.
  // Com 9 desde 10/12/2026 (o NET sem ST e o ST entrada depois do custo; spec 2026-12-10): tudo
  // depois dela andou mais 2.
  // Com 10 desde 18/12/2026 (o custo médio; spec 2026-12-18): tudo depois dela andou mais 1. Ele é o primeiro
  // desde 30/12/2026 (Gabriel): o custo com ST e o sem ST logo depois dele.
  // Com 11 desde 23/12/2026 (a Qt unid. cx, antes da Qtd. negociada): tudo depois dela andou mais 1.
  // Com 14 desde 28/12/2026 (o palete, depois da Qt unid. cx): tudo depois dela andou mais 3.
  // Com 15 no mesmo dia (as Caixas negociadas, antes da Qtd. negociada): tudo depois delas andou mais 1.
  // Com 17 no mesmo dia (as Camadas e os Paletes negociados, depois das Caixas): tudo depois delas andou mais 2.
  { id: "compra", titulo: "Compra", primeira: 20, ultima: 39 },
  { id: "entrada", titulo: "Entrada", primeira: 40, ultima: 45 },
  // Custo com 4 desde 28/12/2026 (saiu a Base CBS, entraram o IBS e a verba): tudo depois dele andou mais 1.
  { id: "custo", titulo: "Custo", primeira: 46, ultima: 49 },
  { id: "saida", titulo: "Saída", primeira: 50, ultima: 55 },
  // A Reforma antes do Preço desde 29/12/2026 (Gabriel). 9 colunas: saiu o GROSS, que é o Preço sugerido sistema na
  // aba Preço, e entrou a Alíquota efetiva.
  { id: "reforma", titulo: "Reforma", primeira: 56, ultima: 64 },
  // Preço com 5 desde 29/12/2026 (o Preço sugerido sistema, por último).
  { id: "preco", titulo: "Preço", primeira: 65, ultima: 69 },
];

/** As 68 colunas depois da do produto, na ordem da grade. Os nomes são os do cabeçalho. */
export const COLUNAS_DA_GRADE: ReadonlyArray<{ id: string; rotulo: string; grupo: GrupoDaGrade; posicao: number }> = (
  [
    ["identificacao", "curvaAbc", "Curva ABC"],
    ["identificacao", "classeComissao", "CL. comiss."],
    ["identificacao", "classeTrib", "Classe Trib"],
    ["identificacao", "cst", "CST"],
    ["identificacao", "ncm", "NCM · Trib"],
    ["estoque", "estoqueGer", "Estoque ger."],
    ["estoque", "qtReserv", "QT reserv."],
    ["estoque", "qtBloq", "QT bloq."],
    ["estoque", "estoqueDisp", "Estoque disp."],
    // A validade mais próxima do que há em estoque (28/12/2026, spec 2026-12-28-simulador-proximo-vencimento).
    ["estoque", "proxVencimento", "Próx. venc."],
    // Os meses das vendas mudam com o calendário: o painel troca estes nomes por Set/26 … Dez/26.
    // Do mais antigo ao corrente (Gabriel, 03/12/2026): QTVENDMES3, 2, 1 e QTVENDMES.
    ["vendas", "vendasMes3", "Mês −3"],
    ["vendas", "vendasMes2", "Mês −2"],
    ["vendas", "vendasMes1", "Mês −1"],
    ["vendas", "vendasMes0", "Mês corrente"],
    // O giro e as duas coberturas (spec 2026-12-17-simulador-giro-e-cobertura; Gabriel, 17/12/2026).
    ["vendas", "giroMes", "G. Mês"],
    // O giro médio diário, a conta da 9815 (18/12/2026, spec 2026-12-18-simulador-giro-diario).
    ["vendas", "giroDia", "G. dia"],
    // "Meses de estoque" (Gabriel, 30/12/2026): a cobertura dos 3 meses fechados e a do ritmo do mês. No papel segue "Cobe".
    ["vendas", "cobertura", "Meses de estoque pela média de 3 meses"],
    ["vendas", "coberturaRitmo", "Meses de estoque pela venda deste mês"],
    // O custo médio, só leitura, da fonte da flag (18/12/2026, spec 2026-12-18-simulador-custo-medio). Antes do custo
    // com ST e do sem ST desde 30/12/2026 (Gabriel).
    ["compra", "custoMedio", "Custo médio"],
    ["compra", "custoCompra", "Custo de compra"],
    // O NET digitável e o ST de entrada, só leitura (10/12/2026, spec 2026-12-10-simulador-custo-net-e-st-entrada).
    ["compra", "custoNet", "NET (sem ST)"],
    ["compra", "stEntrada", "ST entrada"],
    // As unidades por caixa do cadastro (Gabriel, 23/12/2026), só leitura, ao lado da quantidade.
    ["compra", "qtUnitCx", "Qt unid. cx"],
    // O palete do cadastro da filial (Gabriel, 28/12/2026), só leitura: caixas por palete = lastro × altura.
    ["compra", "qtTotPal", "Cx por palete"],
    ["compra", "lastroPal", "Lastro"],
    ["compra", "alturaPal", "Altura"],
    // A mesma quantidade em caixas (Gabriel, 28/12/2026): digitar um lado preenche o outro.
    ["compra", "caixasNegociadas", "Caixas negociadas"],
    // E em camadas e paletes (Gabriel, 28/12/2026, pela planilha de pedidos da P&G).
    ["compra", "camadasNegociadas", "Camadas negociadas"],
    ["compra", "paletesNegociados", "Paletes negociados"],
    ["compra", "qtdNegociada", "Qtd. negociada"],
    ["compra", "qtdBonificada", "Un. bonificadas"], // era "Qtd. bonificada" até 29/12/2026 (Gabriel)
    // Verba % e a base dela (NET/GROSS), 03/12/2026 (spec 2026-12-03-simulador-verba-percentual-na-grade).
    ["compra", "verbaPct", "Verba %"],
    // O sell in, o sell out e a soma dos três, só leitura (30/12/2026, spec 2026-12-30-simulador-sell-in-e-sell-out).
    ["compra", "sellInPct", "Sell in %"],
    ["compra", "sellOutPct", "Sell out %"],
    ["compra", "verbaTotalPct", "Verba total %"],
    ["compra", "baseVerba", "Base da verba"],
    ["compra", "verba", "Verba (R$/un)"],
    // O 🛒 da linha (Gabriel, 03/12/2026): adiciona a filial ao carrinho sem abrir o quadro.
    ["compra", "carrinho", "Carrinho (🛒)"],
    ["entrada", "ipi", "IPI"],
    ["entrada", "icmsEnt", "ICMS"],
    ["entrada", "pisEnt", "PIS"],
    ["entrada", "cofinsEnt", "COFINS"],
    ["entrada", "frete", "Frete FOB"],
    ["entrada", "totalEntrada", "Totalizador"],
    // Os créditos de CBS e IBS e a verba, as linhas do quadro (28/12/2026, spec 2026-12-28-simulador-
    // impostos-iguais-ao-quadro). A Base CBS saiu: é o Totalizador da Entrada.
    ["custo", "cbs", "CBS"],
    ["custo", "ibsCredito", "IBS"],
    ["custo", "verbaAbatida", "Verba"],
    ["custo", "totalCusto", "Totalizador"],
    ["saida", "margem", "Margem"],
    ["saida", "icmsSaida", "ICMS"],
    ["saida", "pisSaida", "PIS"],
    ["saida", "cofinsSaida", "COFINS"],
    ["saida", "indice", "Índice"],
    ["saida", "cmv", "CMV"],
    ["reforma", "situacaoRfb", "Situação RFB"],
    // A alíquota efetiva antes do valor de cada tributo (Gabriel, 14/12/2026).
    ["reforma", "cbsPct", "CBS %"],
    ["reforma", "cbsReforma", "CBS (R$)"],
    ["reforma", "ibsPct", "IBS %"],
    ["reforma", "ibs", "IBS (R$)"],
    // A soma das duas alíquotas (Gabriel, 29/12/2026): é a que fica com a Reforma encolhida.
    ["reforma", "aliquotaEfetiva", "Alíquota efetiva"],
    ["reforma", "net", "NET depois reforma"],
    ["reforma", "difValor", "Dif. (R$)"],
    ["reforma", "difPct", "Dif. (%)"],
    ["preco", "st", "ST"],
    ["preco", "precoAntes", "Preço antes reforma"],
    // Só leitura (Gabriel, 23/12/2026), para comparar com os preços ao lado.
    ["preco", "precoOferta", "Preço oferta"],
    ["preco", "precoRevista", "Preço revista"],
    // Era o GROSS depois reforma, na Reforma: o mesmo número. A última da grade, com o revista à esquerda (Gabriel,
    // 29/12/2026).
    ["preco", "precoSugerido", "Preço sugerido sistema"],
  ] as const
).map(([grupo, id, rotulo], i) => ({ id, rotulo, grupo, posicao: i + 2 }));

/** As que já vêm desmarcadas no painel quando a tela abre (Gabriel, 29/12/2026). */
export const OCULTAS_NO_INICIO: readonly string[] = ["situacaoRfb"];

/** Quantas a PESSOA escondeu: o aviso do botão de colunas não conta as que já vêm assim. */
export function escondidasPelaPessoa(ocultas: ReadonlySet<string>): number {
  return [...ocultas].filter((id) => !OCULTAS_NO_INICIO.includes(id)).length;
}

/** As posições escondidas: as desmarcadas no painel e, de cada grupo encolhido, todas menos a que fica. */
export function posicoesEscondidas(
  ocultas: ReadonlySet<string>,
  recolhidos: ReadonlySet<GrupoRecolhivel>,
): ReadonlySet<number> {
  const escondidas = new Set<number>();
  for (const c of COLUNAS_DA_GRADE) if (ocultas.has(c.id)) escondidas.add(c.posicao);
  for (const g of GRUPOS_RECOLHIVEIS) {
    if (!recolhidos.has(g.id)) continue;
    const ultima = g.primeira + g.colunas - 1;
    const fica = g.fica === "primeira" ? g.primeira : g.fica === "ultima" ? ultima : g.fica;
    for (let p = g.primeira; p <= ultima; p++) if (p !== fica) escondidas.add(p);
  }
  return escondidas;
}

const DO_GRUPO = Object.fromEntries(GRUPOS_DA_GRADE.map((g) => [g.id, g])) as Record<
  GrupoDaGrade,
  (typeof GRUPOS_DA_GRADE)[number]
>;

/** O `colSpan` do título do grupo. Zero: o grupo inteiro está escondido, e o título some junto. */
export function colunasAVistaDoGrupo(grupo: GrupoDaGrade, escondidas: ReadonlySet<number>): number {
  const g = DO_GRUPO[grupo];
  let n = 0;
  for (let p = g.primeira; p <= g.ultima; p++) if (!escondidas.has(p)) n++;
  return n;
}

/** As colunas à vista na linha inteira, com a do produto — o `colSpan` das linhas que cruzam a tabela. */
export function totalAVista(escondidas: ReadonlySet<number>): number {
  return 1 + COLUNAS_DA_GRADE.length - escondidas.size;
}

/**
 * O <style> da grade: `display:none` nas posições escondidas (cabeçalho e corpo) e, onde a primeira
 * coluna de um grupo sumiu, a divisória forte de início de bloco na primeira à vista. O prefixo
 * `.tabela-rolagem` dá especificidade acima das regras de divisória do globals.css. Por isso o título repete aqui a
 * linha de baixo de 2px do `th.col-bloco` de lá: box-shadow não soma entre regras (sp32). No corpo, `--linha-da-celula` é
 * a linha branca da coluna verde (sp110); nas outras, nada. Vazio = nada escondido.
 */
export function cssDasColunas(escondidas: ReadonlySet<number>): string {
  if (escondidas.size === 0) return "";
  const pos = [...escondidas].sort((a, b) => a - b);
  const regras = [
    pos
      .map((p) => `.tabela-rolagem .tabela-simulador thead tr:nth-child(2) > th:nth-child(${p}), .tabela-rolagem .tabela-simulador tbody > tr > td:nth-child(${p})`)
      .join(",\n") + " { display: none; }",
  ];
  for (const g of GRUPOS_DA_GRADE) {
    if (!escondidas.has(g.primeira)) continue;
    let p = g.primeira;
    while (p <= g.ultima && escondidas.has(p)) p++;
    if (p > g.ultima) continue;
    regras.push(
      `.tabela-rolagem .tabela-simulador thead tr:nth-child(2) > th:nth-child(${p}) { box-shadow: inset 2px 0 0 var(--divisor-bloco), inset 0 -2px 0 var(--text-muted); }`,
      `.tabela-rolagem .tabela-simulador tbody > tr > td:nth-child(${p}) { box-shadow: inset 2px 0 0 var(--divisor-bloco), inset 0 -1px 0 var(--linha-da-celula, transparent); }`,
    );
  }
  return regras.join("\n");
}

/** Um conjunto NOVO com as colunas marcadas (`mostrar`) ou desmarcadas — uma ou um grupo inteiro. */
export function alternarColunas(ocultas: ReadonlySet<string>, ids: readonly string[], mostrar: boolean): ReadonlySet<string> {
  const novo = new Set(ocultas);
  for (const id of ids) {
    if (mostrar) novo.delete(id);
    else novo.add(id);
  }
  return novo;
}
