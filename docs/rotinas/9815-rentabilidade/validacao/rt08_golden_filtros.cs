#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt08 — os filtros por dimensão são os da 9815 (R44–R46) e entram na ordem e com o operador do fonte.
// Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt08/" (o build do `dotnet run` de arquivo é cacheado).
//
// O golden cobre três filtros: RCA no faturamento e na devolução com estoque (R44), fornecedor (R45) e produto (R46).
// O resto — a ordem dos 16 filtros, o `=` do pedido e da NF, o CFOP e o %ICMS só no faturamento e na devolução, o CFOP do FCont
// × o da tela, o ramo de estoque, o Exclusivo — não tem cenário medido: as asserções conferem o texto contra o que o
// UBase.pas escreve (as linhas estão citadas em cada bloco).
using System.Globalization;
using System.Text.RegularExpressions;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Domain.Entities;

CultureInfo.CurrentCulture = new CultureInfo("pt-BR");
// "Hoje" fixo, fora do mês de qualquer cenário com estoque (novembro/2026 ou antes): o estoque é o histórico (pchistest).
var hoje = new DateOnly(2026, 12, 21);
var cenarios = Cenarios.Carregar();
var epoca = new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

// ── golden ────────────────────────────────────────────────────────────────────────────────────
foreach (var chave in new[] { "R44", "R45", "R46" })
{
    var esperado = File.ReadAllText(Cenarios.ArquivoDaConsulta(chave));
    var pedido = PedidoRentabilidade.De(cenarios[chave]);
    if (pedido.Valor is null) { Console.WriteLine($"  FALHA {chave} pedido recusado: {pedido.Erro}"); falhas++; continue; }
    try
    {
        var montada = MontadorRentabilidade.Montar(pedido.Valor, AcessosDaRentabilidade.Total, Cenarios.PercentualDeDespesas(esperado), hoje);
        var (igual, relato) = Golden.Comparar(esperado, epoca.Aplicar(montada.Sql));
        Console.WriteLine($"  {(igual ? "ok   " : "FALHA")} {chave} {relato}");
        if (!igual) falhas++;
    }
    catch (Exception e) { Console.WriteLine($"  FALHA {chave} {e.GetType().Name}: {e.Message}"); falhas++; }
}

// ── apoio ─────────────────────────────────────────────────────────────────────────────────────
string Plano(string sql) => Regex.Replace(sql, @"\s+", " ").Trim();
// O SQL normalizado, partido nos ramos do UNION ALL: [0] devolução, [1] faturamento ou venda, [2] estoque (quando há).
// (O único "union" dentro dos ramos é o do cliente_especial, sem ALL.)
string[] Ramos(PedidoRentabilidade p, DateOnly? hojeOutro = null) =>
    Regex.Split(Plano(epoca.Aplicar(MontadorRentabilidade.Montar(p, AcessosDaRentabilidade.Total, 1m, hojeOutro ?? hoje).Sql)), @" union all ", RegexOptions.IgnoreCase);
PedidoRentabilidade Pedido(string chave, Dictionary<string, string>? filtros = null, Func<Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos.ApuracaoRentabilidadeDto, Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos.ApuracaoRentabilidadeDto>? ajuste = null)
{
    var dto = cenarios[chave];
    if (filtros is not null) dto = dto with { Filtros = filtros };
    if (ajuste is not null) dto = ajuste(dto);
    var r = PedidoRentabilidade.De(dto);
    return r.Valor ?? throw new InvalidOperationException($"{chave}: {r.Erro}");
}
int Ocorrencias(string texto, string trecho) => Regex.Matches(texto, Regex.Escape(trecho), RegexOptions.IgnoreCase).Count;
// Cada trecho aparece depois do anterior (a partir de "inicio"): a ordem fixa da 9815.
bool EmOrdem(string texto, string inicio, IEnumerable<string> trechos, out string falhou)
{
    var pos = texto.IndexOf(inicio, StringComparison.OrdinalIgnoreCase);
    falhou = pos < 0 ? $"não achou o início \"{inicio}\"" : "";
    if (pos < 0) return false;
    foreach (var t in trechos)
    {
        var i = texto.IndexOf(t, pos, StringComparison.OrdinalIgnoreCase);
        if (i < 0) { falhou = $"\"{t}\" não vem depois do anterior"; return false; }
        pos = i + t.Length;
    }
    return true;
}

// ── Foco da revisão nº 2: "197, 197,," é UM `IN (197)` por ramo ───────────────────────────────
var sujo = Pedido("R45", new() { ["fornecedor"] = "197, 197,," });
var partes = Ramos(sujo);
Afirmar(partes.Length == 2 && Ocorrencias(partes[0], "PROD.codfornec IN (197)") == 1 && Ocorrencias(partes[1], "PROD.codfornec IN (197)") == 1
    && !Plano(string.Join(" ", partes)).Contains("197,"), "\"197, 197,,\" gera um único IN (197) em cada ramo");
// O filtro vale mesmo sem a dimensão marcada (R45 agrupa por RCA e filtra o fornecedor).
Afirmar(!sujo.Agrupamentos.Any(d => d.Chave == "fornecedor"), "o filtro entra sem o agrupamento marcado");

// ── a ordem fixa da 9815 e o operador de cada filtro (UBase.pas:14128-14176, 14910-14963, 13237-13302) ─────
var todos = new Dictionary<string, string>
{
    ["rca"] = "14", ["ga"] = "13", ["gg"] = "12", ["cidade"] = "11", ["rota"] = "10", ["regiao"] = "9", ["praca"] = "8",
    ["cliente"] = "7", ["clienteprinc"] = "6", ["fornecedor"] = "5", ["fornecprinc"] = "4", ["comprador"] = "3",
    ["ramo"] = "2", ["produto"] = "1", ["nf"] = "20", ["pedido"] = "10", ["icms"] = "12,5", ["cfop"] = "5102",   // de propósito fora de ordem
};
var tudo = Ramos(Pedido("R01", todos));
Afirmar(EmOrdem(tudo[0], "NFE.DTENT <= ", ["MV.numped = 10", "NFE.numnota = 20", "PROD.codprod IN (1)", "CLI.codatv1 IN (2)", "COMPR.matricula IN (3)",
        "FORN.codfornecprinc IN (4)", "PROD.codfornec IN (5)", "CLI.codcliprinc IN (6)", "CLI.CODCLI IN (7)", "CLI.codpraca IN (8)",
        "MV.numregiao IN (9)", "PCA.rota IN (10)", "CLI.codcidade IN (11)", "GA.codgerente IN (12)", "GA.CODSUPERVISOR IN (13)",
        "NFE.CODUSURDEVOL IN (14)", "MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)", "MV.CODFISCAL IN (5102)", "MV.percicm IN (12.5)"], out var f1),
    "devolução: ordem da 9815, CFOP e %ICMS da tela depois do CFOP fixo", f1);
Afirmar(EmOrdem(tudo[1], "NFS.DTSAIDA <= ", ["NFS.numped = 10", "NFS.numnota = 20", "PROD.codprod IN (1)", "CLI.codatv1 IN (2)", "COMPR.matricula IN (3)",
        "FORN.codfornecprinc IN (4)", "PROD.codfornec IN (5)", "CLI.codcliprinc IN (6)", "CLI.CODCLI IN (7)", "CLI.codpraca IN (8)",
        "MV.numregiao IN (9)", "PCA.rota IN (10)", "CLI.codcidade IN (11)", "GA.codgerente IN (12)", "GA.CODSUPERVISOR IN (13)",
        "RCA.CODUSUR IN (14)", "MV.CODFISCAL IN (5102)", "MV.percicm IN (12.5)"], out var f2),
    "faturamento: ordem da 9815, CFOP e %ICMS por último", f2);

var vendaTudo = Ramos(Pedido("R02", todos));
Afirmar(EmOrdem(vendaTudo[1], "PED.DATA <= ", ["PED.numped = 10", "ped.numnota = 20", "PROD.codprod IN (1)", "CLI.codatv1 IN (2)", "COMPR.matricula IN (3)",
        "FORN.codfornecprinc IN (4)", "PROD.codfornec IN (5)", "CLI.codcliprinc IN (6)", "CLI.CODCLI IN (7)", "CLI.codpraca IN (8)",
        "PED.numregiao IN (9)", "PCA.rota IN (10)", "CLI.codcidade IN (11)", "GA.codgerente IN (12)", "GA.CODSUPERVISOR IN (13)",
        "PED.CodUsur IN (14)"], out var f3), "venda: ordem da 9815, com PED.numregiao e PED.CodUsur", f3);
Afirmar(!vendaTudo[1].Contains("CODFISCAL IN (5102)", StringComparison.OrdinalIgnoreCase) && !vendaTudo[1].Contains("percicm IN", StringComparison.OrdinalIgnoreCase)
    && vendaTudo[0].Contains("CODFISCAL IN (5102)") && vendaTudo[0].Contains("percicm IN (12.5)"),
    "CFOP e %ICMS só no faturamento e na devolução (a venda não os tem)");

// Pedido e NF: um código = "=" (o campo da 9815 é único); dois ou mais = IN (extensão da web).
var um = Ramos(Pedido("R01", new() { ["pedido"] = "10", ["nf"] = "20" }));
Afirmar(Ocorrencias(um[0], "MV.numped = 10") == 1 && Ocorrencias(um[1], "NFS.numped = 10") == 1 && Ocorrencias(um[0], "NFE.numnota = 20") == 1
    && Ocorrencias(um[1], "NFS.numnota = 20") == 1, "pedido e NF com um código: =");
var varios = Ramos(Pedido("R01", new() { ["pedido"] = "10, 11", ["nf"] = "20,21" }));
Afirmar(Ocorrencias(varios[0], "MV.numped IN (10,11)") == 1 && Ocorrencias(varios[1], "NFS.numnota IN (20,21)") == 1, "pedido e NF com dois: IN");

// ── CFOP do FCont × o da tela: o campo é um só (UBase.pas:22687 preenche, 23733-23738 edita) ───────
var lista = "5102,5502,5114,5115,5403,6403,5405,5117,5119,5922,6108,6922,6102,6114,6115,6117,6119,6404";
var fcontSemTela = Ramos(Pedido("R08"));
Afirmar(Ocorrencias(fcontSemTela[0], $"MV.CODFISCAL IN ({lista})") == 1 && Ocorrencias(fcontSemTela[1], $"MV.CODFISCAL IN ({lista})") == 1, "FCont sem CFOP na tela: a lista de saída");
var fcontComTela = Ramos(Pedido("R08", new() { ["cfop"] = "5102, 5405" }));
Afirmar(Ocorrencias(fcontComTela[0], "MV.CODFISCAL IN (5102,5405)") == 1 && Ocorrencias(fcontComTela[1], "MV.CODFISCAL IN (5102,5405)") == 1
    && !string.Join(" ", fcontComTela).Contains("5502"), "FCont com CFOP na tela: o da tela ocupa a posição e a lista não entra");
var semFcont = Ramos(Pedido("R01", new() { ["cfop"] = "5102" }));
Afirmar(Ocorrencias(semFcont[1], "MV.CODFISCAL IN (5102)") == 1 && semFcont[1].Contains("MV.CODFISCAL IN (5102,5502,5114") && semFcont[0].Contains("MV.CODFISCAL IN (1202,1411"),
    "sem FCont o CFOP da tela se soma aos CFOPs fixos");

// ── o ramo de estoque (UBase.pas:16409-16474): produto, comprador, fornecedor e fornecedor principal; CFOP por subconsulta ───
var comEstoque = Ramos(Pedido("R44", new()
{
    ["produto"] = "44621, 4929", ["comprador"] = "3", ["fornecedor"] = "197", ["fornecprinc"] = "4",
    ["rca"] = "3381", ["pedido"] = "10", ["nf"] = "20", ["cliente"] = "7", ["ramo"] = "2", ["regiao"] = "9",
}));
Afirmar(comEstoque.Length == 3, "produto no agrupamento mostra o estoque (3 ramos)");
var est = comEstoque.Length == 3 ? comEstoque[2] : "";
Afirmar(Ocorrencias(est, "PROD.codprod IN (44621,4929)") == 1, "estoque filtra produto");
Afirmar(Ocorrencias(est, "COMPR.matricula IN (3)") == 1, "estoque filtra comprador");
Afirmar(Ocorrencias(est, "PROD.codfornec IN (197)") == 1, "estoque filtra fornecedor");
Afirmar(Ocorrencias(est, "FORN.codfornecprinc IN (4)") == 1, "estoque filtra fornecedor principal");
Afirmar(!est.Contains("3381") && !est.Contains("numped") && !est.Contains("numnota") && !est.Contains("CODCLI IN") && !est.Contains("codatv1") && !est.Contains("numregiao"),
    "estoque não recebe RCA, pedido, NF, cliente, ramo nem região");
Afirmar(EmOrdem(est, "EST.DATA = ", ["PROD.codprod IN (44621,4929)", "COMPR.matricula IN (3)", "PROD.codfornec IN (197)", "FORN.codfornecprinc IN (4)", "dep.tipomerc NOT IN"], out var f4),
    "estoque: ordem do fonte (produto, comprador, fornecedor, fornecedor principal, tipo de mercadoria)", f4);
Afirmar(est.Contains("DEP.codepto <> 16"), "estoque sem FCont exclui o departamento da base");

var f5 = "";
var estCfop = Ramos(Pedido("R44", new() { ["cfop"] = "5102, 5405" }));
Afirmar(estCfop.Length == 3 && EmOrdem(estCfop[2], "dep.tipomerc NOT IN",
        ["AND PROD.codprod IN ( select codprod from PCMOV where CODFISCAL IN (5102,5405) and codfilial IN ('7')",
         "AND PCMOV.DTMOV >= To_Date('01/11/2026','dd/mm/yyyy')", "AND PCMOV.DTMOV <= To_Date('30/11/2026','dd/mm/yyyy')"], out f5),
    "CFOP da tela no estoque: subconsulta no PCMOV, com o período do pedido", f5);
var estFCont = Ramos(Pedido("R44", ajuste: d => d with { FCont = true, Filtros = new Dictionary<string, string>() }));
Afirmar(estFCont.Length == 3 && estFCont[2].Contains($"CODFISCAL IN ({lista}) and codfilial IN ('7')"), "FCont sem CFOP na tela: a lista de saída vai na subconsulta do estoque");
Afirmar(estFCont.Length == 3 && !estFCont[2].Contains("DEP.codepto <>"), "FCont não exclui o departamento no estoque (UBase.pas:16427-16432)");

// ── data e tabela do estoque (UBase.pas:16217-16222, 16405-16409, 16442-16443) ───────────────────────
// EST.DATA é o último dia do mês da data final, sem zero à esquerda; no mês corrente a 9815 lê pcest e não escreve a data.
// A projeção do ramo (DATA, DIASEM…) e o PCMOV seguem as datas do pedido, com zero à esquerda (16346-16357, 16468-16471).
PedidoRentabilidade ComFim(DateOnly fim, string chave = "R44") => Pedido(chave, new(), d => d with { Inicio = new DateOnly(fim.Year, fim.Month, 1), Fim = fim, Filtros = new Dictionary<string, string>() });
string[] RamosCom(DateOnly fim, DateOnly h, string chave = "R44") => Ramos(ComFim(fim, chave), h);
var e1 = RamosCom(new(2026, 9, 15), new(2026, 12, 21));
Afirmar(e1.Length == 3 && e1[2].Contains("pchistest est") && e1[2].Contains("EST.DATA = To_Date('30/9/2026','dd/mm/yyyy')") && !e1[2].Contains("pcest est"),
    "fim 15/09/2026: pchistest e '30/9/2026' (sem zero à esquerda)");
Afirmar(e1.Length == 3 && e1[2].Contains("To_Date('15/09/2026','dd/mm/yyyy') as DATA"), "a projeção do estoque segue a data do pedido: '15/09/2026'");
var e2 = RamosCom(new(2026, 2, 28), new(2026, 12, 21));
Afirmar(e2.Length == 3 && e2[2].Contains("EST.DATA = To_Date('28/2/2026','dd/mm/yyyy')"), "fim 28/02/2026: '28/2/2026'");
var e3 = RamosCom(new(2024, 2, 10), new(2026, 12, 21));
Afirmar(e3.Length == 3 && e3[2].Contains("EST.DATA = To_Date('29/2/2024','dd/mm/yyyy')"), "fim 10/02/2024 (bissexto): '29/2/2024'");
var e4 = RamosCom(new(2026, 12, 10), new(2026, 12, 21));
Afirmar(e4.Length == 3 && e4[2].Contains("pcest est") && !e4[2].Contains("pchistest") && !e4[2].Contains("EST.DATA"), "fim 10/12/2026, hoje 21/12/2026: pcest e nenhum EST.DATA");
var e5 = RamosCom(new(2025, 12, 10), new(2026, 12, 21));
Afirmar(e5.Length == 3 && e5[2].Contains("pchistest est") && e5[2].Contains("EST.DATA = To_Date('31/12/2025'"), "mesmo mês de outro ano não é o mês corrente: pchistest");
var e6 = Ramos(Pedido("R44", new() { ["cfop"] = "5102" }, d => d with { Fim = new(2026, 9, 15), Inicio = new(2026, 9, 1) }), new(2026, 12, 21));
Afirmar(e6.Length == 3 && e6[2].Contains("PCMOV.DTMOV >= To_Date('01/09/2026'") && e6[2].Contains("PCMOV.DTMOV <= To_Date('15/09/2026'") && e6[2].Contains("EST.DATA = To_Date('30/9/2026'"),
    "o DTMOV do CFOP segue as datas do pedido; só o EST.DATA usa o último dia do mês");

// ── Exclusivo do fornecedor principal: um botão que preenche o filtro (UBase.pas:20264-20310) ───────
var exclusivo = PedidoRentabilidade.De(cenarios["R26"] with { FornecedorExclusivo = true }).Valor!;
try { MontadorRentabilidade.Montar(exclusivo, AcessosDaRentabilidade.Total, 1m, hoje); Afirmar(false, "Exclusivo não resolvido é recusado pelo montador"); }
catch (InvalidOperationException e) { Afirmar(e.Message.Contains("Exclusivo"), "Exclusivo não resolvido é recusado pelo montador", e.Message); }
var resolvido = exclusivo.ComExclusivoResolvido(["12", "15"]);
var rExcl = Ramos(resolvido);
Afirmar(!resolvido.FornecedorExclusivo && Ocorrencias(rExcl[0], "FORN.codfornecprinc IN (12,15)") == 1 && Ocorrencias(rExcl[1], "FORN.codfornecprinc IN (12,15)") == 1
    && rExcl.Length == 3 && Ocorrencias(rExcl[2], "FORN.codfornecprinc IN (12,15)") == 1, "Exclusivo resolvido: IN com os fornecedores da tabela, nos três ramos (o R26 mostra estoque)");
var rVazio = Ramos(exclusivo.ComExclusivoResolvido([]));
Afirmar(!string.Join(" ", rVazio).Contains("codfornecprinc IN"), "tabela vazia (R27 na Época): sem filtro, o mesmo SQL do R26");
Afirmar(Golden.Comparar(File.ReadAllText(Cenarios.ArquivoDaConsulta("R26")), epoca.Aplicar(MontadorRentabilidade.Montar(exclusivo.ComExclusivoResolvido([]), AcessosDaRentabilidade.Total, Cenarios.PercentualDeDespesas(File.ReadAllText(Cenarios.ArquivoDaConsulta("R26"))), hoje).Sql)).Igual,
    "tabela vazia: igual ao golden do R26 (R27 saiu igual ao R26)");
var substitui = Ramos(PedidoRentabilidade.De(cenarios["R26"] with { FornecedorExclusivo = true, Filtros = new Dictionary<string, string> { ["fornecprinc"] = "99" } }).Valor!.ComExclusivoResolvido(["12"]));
Afirmar(!string.Join(" ", substitui).Contains("(99)") && substitui[0].Contains("FORN.codfornecprinc IN (12)"), "o botão substitui o texto do campo (edFiltroRentCodFornPri.Text :=)");
try { exclusivo.ComExclusivoResolvido(["1);--"]); Afirmar(false, "código do Exclusivo com SQL é recusado"); }
catch (ArgumentException) { Afirmar(true, "código do Exclusivo com SQL é recusado"); }

// ── o pedido pode ser montado sem passar pelo De(): o filtro entra no SQL por texto, então o montador confere ─────
void Recusa(string oque, Dictionary<string, IReadOnlyList<string>> filtros)
{
    try { MontadorRentabilidade.Montar(Pedido("R01") with { Filtros = filtros }, AcessosDaRentabilidade.Total, 1m, hoje); Afirmar(false, oque); }
    catch (ArgumentException) { Afirmar(true, oque); }
}
Recusa("código com SQL é recusado", new() { ["fornecedor"] = ["1);--"] });
Recusa("%ICMS com SQL é recusado", new() { ["icms"] = ["1) or (1=1"] });
Recusa("filtro de dimensão sem filtro é recusado", new() { ["filial"] = ["7"] });
Recusa("filtro de chave desconhecida é recusado", new() { ["xyz"] = ["7"] });
Recusa("filtro sem códigos é recusado", new() { ["fornecedor"] = [] });

Console.WriteLine(falhas == 0 ? "\nrt08: tudo ok" : $"\nrt08: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
