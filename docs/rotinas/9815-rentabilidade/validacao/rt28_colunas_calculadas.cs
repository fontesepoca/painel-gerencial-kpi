#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt28 — as colunas calculadas na API (ESPECIFICACAO_COLUNAS_CALCULADAS §4 e §5). Sem banco: o SQL é comparado com o do monitor do R56 e
// o repositório é falso. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt28/".
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

static string Em(ContaDaColuna? c) => c is null ? "(não lê)" : string.Join(" ", c.Itens.Select(i => i.Tipo == TipoDeItem.Contagem ? $"#{i.Valor}" : i.Valor));
static ItemDaConta Col(string v) => new(TipoDeItem.Coluna, v);
static ItemDaConta Cont(string v) => new(TipoDeItem.Contagem, v);
static ItemDaConta Num(string v) => new(TipoDeItem.Numero, v);
static ItemDaConta Op(string v) => new(TipoDeItem.Operador, v);

// ── A. O que já existe na TAB_GER_FORMULA (os 41 textos da consulta de 28/12/2026) ──────────────────────────
Console.WriteLine("A — as 41 fórmulas da Época");
{
    (string Texto, string Lida)[] existentes =
    [
        (" COUNT(DISTINCT CODCLI) ", "#CODCLI"), (" COUNT(DISTINCT CODPROD) ", "#CODPROD"), (" COUNT(DISTINCT NUMPED) ", "#NUMPED"),
        (" COUNT(DISTINCT CODSEC) ", "#CODSEC"), (" COUNT(DISTINCT NUMNOTA) ", "#NUMNOTA"), (" COUNT(DISTINCT CODMOTORISTA) ", "#CODMOTORISTA"),
        (" COUNT(DISTINCT CODFORNEC) ", "#CODFORNEC"), (" COUNT(DISTINCT CODCATEGORIA) ", "#CODCATEGORIA"),
        (" COUNT(DISTINCT CODRAMO) ", "#CODRAMO"), (" COUNT(DISTINCT CODRCA) ", "#CODRCA"),
        ("RECEITA_BRUTA - ABAT_DESC - DEVOLUCAO", "RECEITA_BRUTA - ABAT_DESC - DEVOLUCAO"),
        ("(RECEITA_LIQUIDA+VLST_LIQ)", "( RECEITA_LIQUIDA + VLST_LIQ )"),
        ("RECEITA_BRUTA - DEVOLUCAO - ABAT_DESC", "RECEITA_BRUTA - DEVOLUCAO - ABAT_DESC"),
        ("QDE - QDE_DEV", "QDE - QDE_DEV"), ("RECEITA_LIQUIDA + VLST_LIQ", "RECEITA_LIQUIDA + VLST_LIQ"),
        ("RECEITA_LIQUIDA + ABAT_DESC", "RECEITA_LIQUIDA + ABAT_DESC"), ("QDE - QDE_DEV - QDE_BNF", "QDE - QDE_DEV - QDE_BNF"),
        ("RECEITA_BRUTA - RECEITA_LIQUIDA", "RECEITA_BRUTA - RECEITA_LIQUIDA"), ("RECEITA_LIQUIDA + CMV_LIQ", "RECEITA_LIQUIDA + CMV_LIQ"),
        ("RECEITA_BRUTA - ( ABAT_DESC + DEVOLUCAO )", "RECEITA_BRUTA - ( ABAT_DESC + DEVOLUCAO )"), ("0.00", "0.00"), ("0", "0"),
        ("RECEITA_BRUTA - ( DEVOLUCAO + ABAT_DESC )", "RECEITA_BRUTA - ( DEVOLUCAO + ABAT_DESC )"),
        ("RECEITA_BRUTA - DEVOLUCAO", "RECEITA_BRUTA - DEVOLUCAO"), ("RECEITA_BRUTA - DEVOLUCAO -ABAT_DESC", "RECEITA_BRUTA - DEVOLUCAO - ABAT_DESC"),
        ("RECEITA_LIQUIDA / nullif(PESOBRUTO,0)", "RECEITA_LIQUIDA / pesobruto"), ("5+5", "5 + 5"),
        ("RECEITA_BRUTA / nullif(PESOBRUTO,0)", "RECEITA_BRUTA / pesobruto"), ("RECEITA_LIQUIDA - LIV_DEB", "RECEITA_LIQUIDA - liv_deb"),
        ("QDECX", "QDECX"), ("trunc(QDECX)", "TRUNC ( QDECX )"), ("LB", "LB"),
        ("( RECEITA_LIQUIDA - LB ) / QDE", "( RECEITA_LIQUIDA - LB ) / QDE"), ("20", "20"), ("QDE * 1.2", "QDE * 1.2"), ("QDE * 1.20", "QDE * 1.20"),
        ("DECODE(PESOBRUTO,0,0, RECEITA_BRUTA / PESOBRUTO)", "DECODE ( pesobruto , 0 , 0 , RECEITA_BRUTA / pesobruto )"),
        ("DECODE( PESOBRUTO,0,0, RECEITA_LIQUIDA / PESOBRUTO)", "DECODE ( pesobruto , 0 , 0 , RECEITA_LIQUIDA / pesobruto )"),
    ];
    Afirmar(existentes.Length == 38, "são 38 as que a web lê", $"({existentes.Length})");
    foreach (var (texto, lida) in existentes)
    {
        var conta = ContaDaColuna.DoTexto(texto);
        Afirmar(Em(conta) == lida, $"lê \"{texto}\"", conta is not null && Em(conta) == lida ? "" : $"→ {Em(conta)}");
        // Regravar não muda o sentido: o que se grava, lido de novo, é a mesma conta — e o segundo texto é igual ao primeiro.
        var regravada = ContaDaColuna.DosItens(conta?.Itens).Valor;
        Afirmar(regravada is not null && Em(ContaDaColuna.DoTexto(regravada.Texto)) == lida
            && ContaDaColuna.DosItens(ContaDaColuna.DoTexto(regravada.Texto)!.Itens).Valor!.Texto == regravada.Texto, "  e regrava igual", regravada?.Texto ?? "");
    }
    foreach (var texto in new string?[] { "(Venda_Liq+VLST_LIQ)", "SUM(QT*PUNIT)", "", null, "   " })
        Afirmar(ContaDaColuna.DoTexto(texto) is null, $"não lê \"{texto}\"");
}

// ── B. O texto que se grava ───────────────────────────────────────────────────────────────────────────────
Console.WriteLine("\nB — o texto gravado");
{
    string Texto(params ItemDaConta[] itens) => ContaDaColuna.DosItens(itens) is { Sucesso: true } r ? r.Valor!.Texto : "(recusa)";
    Afirmar(Texto(Cont("CODCLI")) == " COUNT(DISTINCT CODCLI) ", "a contagem é o texto do monitor do R56, com o espaço antes");
    // As duas contas que a 9815 faz sobre o texto para achar a contagem (UBase.pas:12735 e 16178).
    foreach (var c in CatalogoDaConta.Contagens)
    {
        var t = Texto(Cont(c.Campo));
        Afirmar(t[..6].Trim() == "COUNT" && t.Substring(16, t.IndexOf(')') + 1 - 17).Trim() == c.Campo, $"a 9815 acha {c.Campo} em \"{t}\"");
    }
    Afirmar(CatalogoDaConta.Contagens.Count == 25 && CatalogoDaConta.Colunas.Count == 20, "25 contagens e 20 colunas");

    Afirmar(Texto(Col("RECEITA_LIQUIDA"), Op("/"), Col("pesobruto")) == "RECEITA_LIQUIDA / NULLIF(PESOBRUTO, 0)", "a divisão sai protegida");
    Afirmar(Texto(Col("LB"), Op("/"), Op("("), Col("QDE"), Op("-"), Col("QDE_DEV"), Op(")")) == "LB / NULLIF(QDE - QDE_DEV, 0)", "divisor composto");
    var composta = ContaDaColuna.DoTexto("LB / NULLIF(QDE - QDE_DEV, 0)");
    Afirmar(Em(composta) == "LB / ( QDE - QDE_DEV )", "e volta com os parênteses, sem mudar de sentido", Em(composta));
    Afirmar(Texto(Col("LB"), Op("*"), Op("-"), Op("-"), Num("1")) == "LB * - - 1", "dois sinais nunca viram comentário (--)");
    Afirmar(Em(ContaDaColuna.DoTexto("QDE * NULLIF(LB, 0)")) == "QDE * NULLIF ( LB , 0 )", "NULLIF fora de um divisor fica à vista");
    Afirmar(Em(ContaDaColuna.DoTexto("QDE / NULLIF(LB, 5)")) == "QDE / NULLIF ( LB , 5 )", "NULLIF com outro valor também");
    Afirmar(Em(ContaDaColuna.DoTexto(" receita_liquida\r\n +  Vlst_Liq\t")) == "RECEITA_LIQUIDA + VLST_LIQ", "espaço, linha e caixa não importam");

    ContaDaColuna Conta(params ItemDaConta[] itens) => ContaDaColuna.DosItens(itens).Valor!;
    Afirmar(!Conta(Cont("CODCLI")).SoNaWeb && !Conta(Col("LB")).SoNaWeb, "contagem sozinha e conta sem contagem: as duas telas");
    var venda = Conta(Col("RECEITA_LIQUIDA"), Op("/"), Cont("CODCLI"), Op("+"), Cont("CODPROD"), Op("*"), Cont("CODCLI"));
    Afirmar(venda.SoNaWeb && venda.Contagens.SequenceEqual(["CODCLI", "CODPROD"]), "contagem numa conta: só na web, e cada campo uma vez");
    Afirmar(Em(ContaDaColuna.DoTexto(venda.Texto)) == "RECEITA_LIQUIDA / #CODCLI + #CODPROD * #CODCLI", "e a web a lê de volta", venda.Texto);
}

// ── C. O que não passa ────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("\nC — o que é recusado");
{
    foreach (var texto in new[]
    {
        "LB) FROM DUAL --", "LB /* x */", "LB; DROP TABLE X", "(SELECT 1 FROM DUAL)", "LB || 'x'", "COUNT(CODCLI)", "COUNT(DISTINCT CPF)", "COUNT(DISTINCT CODCLI",
        "LB +", "+", "( LB", "LB )", "LB QDE", "LB (QDE)", "1.2.3", ".", "1234567890123456", "1E5", "LB / ", "TRUNC(LB, 2)", "NULLIF(LB)", "DECODE(LB, 0)", "TRUNC LB",
        "PERC_PART", "PUNIT_MED", "vlestoque", "LB - -- 1", "'1'", "\"LB\"", "CASE WHEN LB > 0 THEN 1 END",
    })
        Afirmar(ContaDaColuna.DoTexto(texto) is null, $"não lê {texto}", Em(ContaDaColuna.DoTexto(texto)) is "(não lê)" ? "" : Em(ContaDaColuna.DoTexto(texto)));

    string? Erro(params ItemDaConta[]? itens) => ContaDaColuna.DosItens(itens) is { Falha: true } r ? r.Erro : null;
    Afirmar(Erro(null) == "Monte a conta da coluna." && Erro() == "Monte a conta da coluna.", "conta vazia");
    foreach (var ruim in new[] { Col("CPF"), Col("(SELECT 1)"), Cont("CPF"), Cont("CODCLI) ) FROM DUAL"), Num("1,5"), Num("-1"), Num("1;2"), Num(""), Num("²"), Op("||"), Op(";"), new(TipoDeItem.Funcao, "SUM"), new((TipoDeItem)99, "LB"), new(TipoDeItem.Coluna, null!) })
        Afirmar(Erro(ruim)?.StartsWith("A conta tem uma parte que não existe", StringComparison.Ordinal) == true, $"recusa {ruim.Tipo} \"{ruim.Valor}\"");
    Afirmar(Erro([null!]) is not null, "recusa parte nula");
    Afirmar(Erro(Col("LB"), Op("+")) == "A conta está incompleta: confira os operadores e os parênteses.", "conta incompleta");
    var longa = Enumerable.Range(0, 40).SelectMany(i => i == 0 ? new[] { Col("RECEITA_LIQUIDA") } : [Op("+"), Col("RECEITA_LIQUIDA")]).ToArray();
    Afirmar(Erro(longa)?.Contains("400 letras") == true, "passa de 400 letras");
    Afirmar(Erro([.. Enumerable.Repeat(Op("("), 5000)])?.Contains("partes demais") == true, "5.000 parênteses não estouram a pilha");
    Afirmar(ContaDaColuna.DoTexto(new string('(', 399)) is null, "nem no texto gravado");
    // Cabe no limite de partes, mas o texto não: cada divisão ganha um NULLIF ao ser escrita.
    var divisoes = Enumerable.Range(0, 5).SelectMany(_ => new[] { Op("/"), Num("1") });
    ItemDaConta[] funda = [.. Enumerable.Repeat(Op("("), 90), Num("1"), .. divisoes, .. Enumerable.Repeat(Op(")"), 90)];
    Afirmar(Erro(funda)?.Contains("partes demais") == true, "o que a web não leria de volta não é gravado");
}

// ── D. O SQL com contagem ─────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("\nD — o SQL da apuração");
{
    var epoca = new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };
    var hoje = new DateOnly(2026, 12, 21);
    var r01 = Cenarios.Carregar()["R01"];
    ConsultaMontada Montar(ApuracaoRentabilidadeDto dto, AcessosDaRentabilidade? a = null, OpcoesDaMontagem? o = null) =>
        MontadorRentabilidade.Montar(PedidoRentabilidade.De(dto).Valor!, a ?? AcessosDaRentabilidade.Total, hoje, o ?? new OpcoesDaMontagem(33.516m, false, ""));

    // O R56 é o R01 com a contagem de clientes (FORM_2466) e uma conta (FORM_2469), que na web é feita na tela.
    var monitor = File.ReadAllText($"{Cenarios.Pasta}/referencia-oficial/R56/monitor.txt").ReplaceLineEndings("\n");
    var inicio = monitor.IndexOf(" select \n        '' as Rank,", StringComparison.Ordinal);
    var esperado = monitor[inicio..monitor.IndexOf("\n\nElapsed time", inicio, StringComparison.Ordinal)]
        .Replace(" , ( RECEITA_LIQUIDA - CMV_LIQ) as FORM_2469\n", "").Replace("FORM_2466", "CONT_CODCLI");
    var comContagem = Montar(r01 with { Contagens = ["codcli"] });
    var (igual, relato) = Golden.Comparar(esperado, epoca.Aplicar(comContagem.Sql));
    Afirmar(igual, "R56: o SQL da 9815 com a contagem de clientes", relato);
    Afirmar(comContagem.Colunas[^1] is { Chave: "CONT_CODCLI", Rotulo: "Clientes", Tipo: TipoDeColuna.Quantidade, Casas: 0 }, "a contagem é a última coluna");

    // Que ele é o de antes, letra por letra, quem prova são os golden tests rt05 a rt08.
    Afirmar(!Montar(r01).Sql.Contains("CONT_") && Montar(r01 with { Contagens = [] }).Sql == Montar(r01).Sql, "sem contagem, o SQL não muda");

    var duas = Montar(r01 with { Contagens = ["CODPROD", "CODCLI", "CODPROD"] });
    Afirmar(duas.Colunas.TakeLast(2).Select(c => c.Chave).SequenceEqual(["CONT_CODCLI", "CONT_CODPROD"]), "repetida entra uma vez, na ordem do catálogo");
    Afirmar(duas.Sql.Split("COUNT(DISTINCT CODPROD)").Length == 2, "e é contada uma vez no SQL");

    // Com o LB_DE calculado na API, a lista do SELECT externo termina sem vírgula: a contagem tem de vir logo depois.
    var semLbDe = Montar(r01 with { Contagens = ["CODCLI"] }, null, new OpcoesDaMontagem(null, true, "")).Sql;
    Afirmar(System.Text.RegularExpressions.Regex.IsMatch(semLbDe, @"QDECX\s+, CONT_CODCLI\s+FROM"), "com o %Desp em paralelo, sem vírgula dupla nem faltando");

    var comEstoque = Montar(r01 with { Agrupamentos = ["produto"], Contagens = ["CODPROD"] });
    Afirmar(comEstoque.TemEstoque && comEstoque.Colunas[^1].Chave == "CONT_CODPROD"
        && System.Text.RegularExpressions.Regex.IsMatch(comEstoque.Sql, @"as CONT_CODPROD\s+, sum\(nvl\(VLCUSTOREP,0\)\) as vlestoque"), "com estoque, a contagem vem antes dele");
    foreach (var c in CatalogoDaConta.Contagens)
        Afirmar(Montar(r01 with { Agrupamentos = ["produto"], Contagens = [c.Campo] }).Sql.Contains($"( COUNT(DISTINCT {c.Campo}) ) as CONT_{c.Campo}"), $"conta {c.Campo}");

    var recusa = PedidoRentabilidade.De(r01 with { Contagens = ["CPF"] });
    Afirmar(recusa.Falha && recusa.Erro == "Contagem desconhecida: \"CPF\".", "campo fora da lista é recusado");
    Afirmar(PedidoRentabilidade.De(r01 with { Contagens = [null!] }).Falha, "campo nulo também");

    // O rodapé: distintos não se somam.
    Coluna[] colunas = [new("CODRCA", "RCA", TipoDeColuna.Texto, 0, null), CatalogoDeColunas.Metricas[0], CatalogoDaConta.ColunaDa(CatalogoDaConta.Contagens[0])];
    var rodape = RodapeDaRentabilidade.Calcular(colunas, [["1", 10m, 91m], ["2", 5m, 32m]]);
    Afirmar(rodape is [null, 15m, null], "a contagem não tem total", string.Join(" | ", rodape.Select(v => v ?? "null")));
}

// ── E. As colunas da pessoa ───────────────────────────────────────────────────────────────────────────────
Console.WriteLine("\nE — as colunas de quem está logado");
{
    var repo = new TabelaFalsa();
    repo.Linhas.AddRange([
        (4893, new FormulaGravada { CodFormula = 2466, CodRotina = 9815, Formula = " COUNT(DISTINCT CODCLI) ", NomeCampo = "Clientes ", Ativo = "S" }),
        (4893, new FormulaGravada { CodFormula = 2470, CodRotina = -9815, Formula = "RECEITA_LIQUIDA / NULLIF(COUNT(DISTINCT CODCLI), 0)", NomeCampo = "Venda/cliente", Ativo = "S" }),
        (4893, new FormulaGravada { CodFormula = 2471, CodRotina = 9815, Formula = "(Venda_Liq+VLST_LIQ)", NomeCampo = null, Ativo = null }),
        (144, new FormulaGravada { CodFormula = 2472, CodRotina = 9815, Formula = "LB", NomeCampo = "de outro", Ativo = "S" }),
    ]);
    var r = await new ColunasCalculadasService(repo, new BaseFalsa(true)).ListarAsync(4893);
    Afirmar(r.Disponivel && r.Calculadas.Select(c => c.Codigo).SequenceEqual([2466, 2470, 2471]), "só as dela, na ordem do código");
    Afirmar(r.Calculadas[0] is { Nome: "Clientes", Ativa: true, SoNaWeb: false, TextoOriginal: null, Itens: [{ Tipo: "contagem", Valor: "CODCLI" }] }, "a contagem da 9815");
    Afirmar(r.Calculadas[1] is { SoNaWeb: true, Itens: [{ Tipo: "coluna" }, { Tipo: "operador", Valor: "/" }, { Tipo: "contagem" }] }, "a que só a web entende");
    Afirmar(r.Calculadas[2] is { Nome: "", Ativa: false, Itens: null, TextoOriginal: "(Venda_Liq+VLST_LIQ)" }, "a que a web não lê vem com o texto; ATIVO nulo é desativada");
    Afirmar(r.Colunas.Count == 20 && r.Contagens.Count == 25, "o que uma conta pode usar");
    Afirmar(r.Colunas.Where(c => c.PrecisaDeCusto).Select(c => c.Chave).SequenceEqual(["CMV", "CMV_DEV", "CMV_LIQ", "LB", "PERC_LB", "MKP"]), "as seis que pedem o acesso 15");

    var desligada = await new ColunasCalculadasService(repo, new BaseFalsa(false)).ListarAsync(4893);
    Afirmar(desligada is { Disponivel: false, Calculadas.Count: 0 } && repo.Leituras == 1, "base sem a tabela: nada, e sem consultar");
    Afirmar(!new BaseConfigurada("x", "X", "", new RegrasDaBase()).ColunasCalculadas && !new OpcaoDeBase().ColunasCalculadas, "a chave nasce desligada");
}

// ── F. Criar, mudar e excluir ─────────────────────────────────────────────────────────────────────────────
Console.WriteLine("\nF — o que se grava");
{
    static List<ItemDaContaDto?> Itens(params ItemDaConta[] itens) => [.. itens.Select(ItemDaContaDto.De)];
    (ColunasCalculadasService Servico, TabelaFalsa Tabela) Montar(bool ligada = true)
    {
        var tabela = new TabelaFalsa();
        tabela.Linhas.Add((144, new FormulaGravada { CodFormula = 2466, CodRotina = 9815, Formula = "LB", NomeCampo = "de outro", Ativo = "S" }));
        return (new ColunasCalculadasService(tabela, new BaseFalsa(ligada)), tabela);
    }
    var (s, tabela) = Montar();

    var clientes = await s.CriarAsync(4893, new(" Clientes ", Itens(Cont("CODCLI"))));
    Afirmar(clientes.Valor is { Codigo: 2467, Nome: "Clientes", Ativa: true, SoNaWeb: false }, "o código é o próximo da tabela inteira");
    Afirmar(tabela.Linhas[^1] is (4893, { CodRotina: 9815, Formula: " COUNT(DISTINCT CODCLI) ", NomeCampo: "Clientes", Ativo: "S" }), "gravada como a 9815 grava");
    var porCliente = await s.CriarAsync(4893, new("Venda ÷ cliente, média", Itens(Col("RECEITA_LIQUIDA"), Op("/"), Cont("CODCLI"))));
    Afirmar(porCliente.Valor is { Codigo: 2468, SoNaWeb: true } && tabela.Linhas[^1].Linha is { CodRotina: -9815, Formula: "RECEITA_LIQUIDA / NULLIF(COUNT(DISTINCT CODCLI), 0)" }, "com contagem dentro vai no -9815");

    tabela.CodigosTomados = 3;
    var disputada = await s.CriarAsync(4893, new("x", Itens(Col("QDE"))));
    Afirmar(disputada.Valor?.Codigo == 2472, "código tomado no meio do caminho: pega o próximo", $"({disputada.Valor?.Codigo})");
    tabela.CodigosTomados = 5;
    Afirmar((await s.CriarAsync(4893, new("x", Itens(Col("QDE"))))).TipoErro == Epoca.Kpi.Api.Application.Common.ResultErrorType.Conflito, "cinco vezes seguidas: desiste e avisa");

    foreach (var (nome, erro) in new (string?, string)[]
    {
        (null, "Dê um nome à coluna."), ("  ", "Dê um nome à coluna."), (new string('ã', 31), "O nome vai até 30 letras."), ("a\nb", "O nome tem uma quebra de linha ou tabulação."),
        ("Venda − custo", "O banco não guarda o caractere \"−\". Troque-o no nome."), ("Top 😀", "O banco não guarda o caractere \"😀\". Troque-o no nome."),
    })
        Afirmar((await s.CriarAsync(4893, new(nome, Itens(Col("QDE"))))).Erro == erro, $"nome \"{nome?.ReplaceLineEndings("\\n")}\": {erro}");
    Afirmar((await s.CriarAsync(4893, new(new string('ã', 30), Itens(Col("QDE"))))).Sucesso, "30 letras com acento cabem");
    var antes = tabela.Linhas.Count;
    Afirmar((await s.CriarAsync(4893, new("x", [new("coluna", "LB) FROM DUAL --")]))).Falha && (await s.CriarAsync(4893, new("x", [new("sql", "1")]))).Falha
        && (await s.CriarAsync(4893, new("x", [new("0", "LB")]))).Falha && (await s.CriarAsync(4893, new("x", [null]))).Falha && (await s.CriarAsync(4893, new("x", null))).Falha, "parte que não é da lista");
    Afirmar(tabela.Linhas.Count == antes, "nada recusado chega à tabela");

    // Mudar: só o que veio, e só na linha da pessoa.
    var renomeada = await s.AlterarAsync(4893, 2467, new(Nome: "Positivação"));
    Afirmar(renomeada.Valor is { Nome: "Positivação", Ativa: true } && tabela.De(2467) is { Formula: " COUNT(DISTINCT CODCLI) ", CodRotina: 9815 }, "renomear não mexe na fórmula");
    Afirmar((await s.AlterarAsync(4893, 2467, new(Ativa: false))).Valor is { Ativa: false, Nome: "Positivação" } && tabela.De(2467).Ativo == "N", "desligar");
    await s.AlterarAsync(4893, 2467, new(Itens: Itens(Col("QDE"), Op("/"), Cont("CODCLI"))));
    Afirmar(tabela.De(2467) is { CodRotina: -9815, Ativo: "N", NomeCampo: "Positivação" }, "passou a usar contagem numa conta: sai da 9815");
    await s.AlterarAsync(4893, 2467, new(Itens: Itens(Col("QDE"))));
    Afirmar(tabela.De(2467) is { CodRotina: 9815, Formula: "QDE" }, "deixou de usar: volta");
    Afirmar((await s.AlterarAsync(4893, 2467, new())).Erro == "Nada a mudar na coluna.", "corpo vazio");

    tabela.Linhas.Add((4893, new FormulaGravada { CodFormula = 3000, CodRotina = 9815, Formula = "SUM(QT*PUNIT)", NomeCampo = "velha", Ativo = "N" }));
    Afirmar((await s.AlterarAsync(4893, 3000, new(Ativa: true))).Erro == "A web não lê esta conta: só dá para excluí-la." && tabela.De(3000).Ativo == "N", "a que a web não lê não pode ser ligada");
    tabela.Linhas.Add((4893, new FormulaGravada { CodFormula = 3001, CodRotina = 9815, Formula = "QDE / COUNT(DISTINCT CODCLI)", NomeCampo = "à mão", Ativo = "N" }));
    Afirmar((await s.AlterarAsync(4893, 3001, new(Ativa: true))).Sucesso && tabela.De(3001).CodRotina == -9815, "ligar uma que derrubaria a 9815 a tira de lá");

    // Ligar põe a conta no SQL da 9815: a antiga vai no formato que ela executa. Renomear e desligar não tocam no texto.
    tabela.Linhas.Add((4893, new FormulaGravada { CodFormula = 3002, CodRotina = 9815, Formula = "( RECEITA_LIQUIDA - LB ) / QDE", NomeCampo = "antiga", Ativo = "N" }));
    await s.AlterarAsync(4893, 3002, new(Nome: "renomeada"));
    Afirmar(tabela.De(3002).Formula == "( RECEITA_LIQUIDA - LB ) / QDE", "renomear uma antiga não mexe no texto");
    Afirmar((await s.AlterarAsync(4893, 3002, new(Ativa: true))).Sucesso && tabela.De(3002) is { Ativo: "S", Formula: "(RECEITA_LIQUIDA - LB) / NULLIF(QDE, 0)" }, "ligar uma antiga protege a divisão", $"({tabela.De(3002).Formula})");
    tabela.Linhas.Add((4893, new FormulaGravada { CodFormula = 3003, CodRotina = 9815, Formula = "COUNT(DISTINCT CODPROD)", NomeCampo = "sem o espaço", Ativo = "N" }));
    Afirmar((await s.AlterarAsync(4893, 3003, new(Ativa: true))).Sucesso && tabela.De(3003).Formula == " COUNT(DISTINCT CODPROD) ", "e põe o espaço da contagem");
    tabela.Linhas.Add((4893, new FormulaGravada { CodFormula = 3004, CodRotina = 9815, Formula = "LB" + string.Concat(Enumerable.Repeat("/QDE", 60)), NomeCampo = "comprida", Ativo = "N" }));
    Afirmar((await s.AlterarAsync(4893, 3004, new(Ativa: true))).Falha && tabela.De(3004).Ativo == "N", "a que não cabe no formato seguro não é ligada");

    // Duas contagens iguais ligadas: a 9815 põe o campo duas vezes no SELECT de dentro, e a apuração da pessoa cai (ORA-00918).
    var (u, iguais) = Montar();
    const string Repetida = "Já há uma coluna ligada que conta Clientes, e a 9815 não aceita duas iguais.";
    await u.CriarAsync(4893, new("Clientes", Itens(Cont("CODCLI"))));
    Afirmar((await u.CriarAsync(4893, new("Positivação", Itens(Cont("CODCLI"))))).Erro == Repetida && iguais.Linhas.Count == 2, "criar a mesma contagem: recusada");
    Afirmar((await u.CriarAsync(4893, new("Mix", Itens(Cont("CODPROD"))))).Sucesso, "outra contagem entra");
    Afirmar((await u.CriarAsync(4893, new("por cliente", Itens(Col("QDE"), Op("/"), Cont("CODCLI"))))).Sucesso, "e uma conta que usa a mesma: a 9815 não a vê");
    Afirmar((await u.CriarAsync(144, new("Clientes", Itens(Cont("CODCLI"))))).Sucesso, "a de outra pessoa não conta");
    Afirmar((await u.AlterarAsync(4893, 2468, new(Itens: Itens(Cont("CODCLI"))))).Erro == Repetida && iguais.De(2468).Formula == " COUNT(DISTINCT CODPROD) ", "editar outra para a mesma contagem: recusada");
    Afirmar((await u.AlterarAsync(4893, 2467, new(Nome: "Positivação"))).Sucesso && (await u.AlterarAsync(4893, 2467, new(Ativa: true))).Sucesso, "ela mesma não conta");
    await u.AlterarAsync(4893, 2467, new(Ativa: false));
    Afirmar((await u.AlterarAsync(4893, 2468, new(Itens: Itens(Cont("CODCLI"))))).Sucesso, "com a primeira desligada, pode");
    Afirmar((await u.AlterarAsync(4893, 2467, new(Ativa: true))).Erro == Repetida && iguais.De(2467).Ativo == "N", "e aí ligar a primeira: recusada");
    Afirmar((await u.AlterarAsync(4893, 2467, new(Itens: Itens(Cont("CODCLI"))))).Sucesso, "editar a desligada não atrapalha ninguém");

    foreach (var (matricula, codigo) in new[] { (4893, 2466), (144, 2467), (4893, 9999) })
        Afirmar((await s.AlterarAsync(matricula, codigo, new(Nome: "roubada"))).TipoErro == Epoca.Kpi.Api.Application.Common.ResultErrorType.NaoEncontrado
            && (await s.ExcluirAsync(matricula, codigo)).TipoErro == Epoca.Kpi.Api.Application.Common.ResultErrorType.NaoEncontrado, $"a matrícula {matricula} não alcança a fórmula {codigo}");
    Afirmar(tabela.De(2466).NomeCampo == "de outro" && tabela.De(2467).NomeCampo == "Positivação", "e elas continuam como estavam");
    Afirmar((await s.ExcluirAsync(4893, 2467)).Valor == 2467 && tabela.Linhas.All(l => l.Linha.CodFormula != 2467), "excluir tira da tabela");

    var (desligada, intocada) = Montar(ligada: false);
    Afirmar((await desligada.CriarAsync(4893, new("x", Itens(Col("QDE"))))).Falha && (await desligada.AlterarAsync(144, 2466, new(Ativa: false))).Falha
        && (await desligada.ExcluirAsync(144, 2466)).Falha && intocada.De(2466).Ativo == "S" && intocada.Leituras == 0, "base sem colunas calculadas: não grava nem lê");

    // Os binds são posicionais: a ordem no SQL é a dos Add do repositório.
    static string[] Binds(string sql) => [.. System.Text.RegularExpressions.Regex.Matches(sql, @":(\w+)").Select(m => m.Groups[1].Value)];
    Afirmar(Binds(ColunasCalculadasQueries.Inserir).SequenceEqual(["codigo", "matricula", "rotina", "formula", "nome", "ativo"]), "binds do INSERT");
    Afirmar(Binds(ColunasCalculadasQueries.Alterar).SequenceEqual(["nome", "formula", "rotina", "ativo", "codigo", "matricula"]), "binds do UPDATE");
    Afirmar(Binds(ColunasCalculadasQueries.Excluir).SequenceEqual(["codigo", "matricula"]), "binds do DELETE");
    foreach (var sql in new[] { ColunasCalculadasQueries.Listar, ColunasCalculadasQueries.Alterar, ColunasCalculadasQueries.Excluir })
        Afirmar(sql.Contains("CODROTINA IN (9815, -9815)") && sql.Contains(":matricula"), "só as da pessoa e só as duas rotinas");
}

Console.WriteLine(falhas == 0 ? "\nrt28: tudo ok" : $"\nrt28: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;

sealed class BaseFalsa(bool ligada) : IBaseAtual
{
    public BaseConfigurada Base { get; } = new("teste", "Base de teste", "", new RegrasDaBase(), colunasCalculadas: ligada);
}

/// <summary>A TAB_GER_FORMULA em memória, com a matrícula de cada linha.</summary>
sealed class TabelaFalsa : IColunasCalculadasRepository
{
    public List<(int Matricula, FormulaGravada Linha)> Linhas { get; } = [];
    public int Leituras { get; private set; }
    /// <summary>Quantos dos próximos códigos outra pessoa grava antes.</summary>
    public int CodigosTomados { get; set; }

    public FormulaGravada De(int codigo) => Linhas.Single(l => l.Linha.CodFormula == codigo).Linha;

    public Task<IReadOnlyList<FormulaGravada>> ListarAsync(int matricula, CancellationToken cancellationToken)
    {
        Leituras++;
        return Task.FromResult<IReadOnlyList<FormulaGravada>>([.. Linhas.Where(l => l.Matricula == matricula).Select(l => l.Linha).OrderBy(l => l.CodFormula)]);
    }

    public Task<int> ProximoCodigoAsync(CancellationToken cancellationToken) => Task.FromResult(Linhas.Max(l => l.Linha.CodFormula) + 1);

    public Task<bool> InserirAsync(int matricula, FormulaGravada formula, CancellationToken cancellationToken)
    {
        if (CodigosTomados > 0)
        {
            CodigosTomados--;
            Linhas.Add((1, formula with { NomeCampo = "de outra pessoa" }));
            return Task.FromResult(false);
        }
        Linhas.Add((matricula, formula));
        return Task.FromResult(true);
    }

    public Task<bool> AlterarAsync(int matricula, int codigo, MudancaDaFormula m, CancellationToken cancellationToken)
    {
        var i = Linhas.FindIndex(l => l.Matricula == matricula && l.Linha.CodFormula == codigo);
        if (i < 0) return Task.FromResult(false);
        var l = Linhas[i].Linha;
        Linhas[i] = (matricula, l with { NomeCampo = m.NomeCampo ?? l.NomeCampo, Formula = m.Formula ?? l.Formula, CodRotina = m.CodRotina ?? l.CodRotina, Ativo = m.Ativo ?? l.Ativo });
        return Task.FromResult(true);
    }

    public Task<bool> ExcluirAsync(int matricula, int codigo, CancellationToken cancellationToken) =>
        Task.FromResult(Linhas.RemoveAll(l => l.Matricula == matricula && l.Linha.CodFormula == codigo) > 0);
}
