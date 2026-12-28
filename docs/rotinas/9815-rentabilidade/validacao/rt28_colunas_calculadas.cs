#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt28 — as colunas calculadas na API (ESPECIFICACAO_COLUNAS_CALCULADAS §4 e §5). Sem banco. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt28/".
using Epoca.Kpi.Api.Application.Features.Rentabilidade;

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

Console.WriteLine(falhas == 0 ? "\nrt28: tudo ok" : $"\nrt28: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
