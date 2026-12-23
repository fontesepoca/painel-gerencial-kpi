#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt09 — os acessos da 9815 no montador (tarefa 9; ESPECIFICACAO §3.4, LEVANTAMENTO_FONTE §8). Rode da RAIZ com --no-cache e
// -p:BaseOutputPath="$TEMP/rt09/" (o build do `dotnet run` de arquivo é cacheado).
//
// Nenhum cenário do roteiro foi rodado SEM um acesso: aqui se confere a PRESENÇA do trecho que o UBase.pas escreve, ramo a ramo
// (as linhas do fonte estão em cada bloco), e que os acessos totais não mudam nada (rt05–rt08 seguem com AcessosDaRentabilidade.Total).
using System.Globalization;
using System.Text.RegularExpressions;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Domain.Entities;

CultureInfo.CurrentCulture = new CultureInfo("pt-BR");
var hoje = new DateOnly(2026, 12, 21);
var cenarios = Cenarios.Carregar();
var epoca = new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };
var total = AcessosDaRentabilidade.Total;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

string Plano(string sql) => Regex.Replace(sql, @"\s+", " ").Trim();
PedidoRentabilidade Pedido(string chave, Dictionary<string, string>? filtros = null)
{
    var dto = cenarios[chave];
    if (filtros is not null) dto = dto with { Filtros = filtros };
    return PedidoRentabilidade.De(dto).Valor ?? throw new InvalidOperationException(chave);
}
ConsultaMontada Montar(PedidoRentabilidade p, AcessosDaRentabilidade a, decimal? desp = 1m) => MontadorRentabilidade.Montar(p, a, desp, hoje);
string Sql(PedidoRentabilidade p, AcessosDaRentabilidade a, decimal? desp = 1m) => Plano(epoca.Aplicar(Montar(p, a, desp).Sql));
// Os ramos do UNION ALL: [0] devolução, [1] faturamento ou venda, [2] estoque (quando há). O único "union" dentro dos ramos é o do cliente_especial, sem ALL.
string[] Ramos(PedidoRentabilidade p, AcessosDaRentabilidade a) => Regex.Split(Sql(p, a), @" union all ", RegexOptions.IgnoreCase);
int Ocorrencias(string texto, string trecho) => Regex.Matches(texto, Regex.Escape(trecho), RegexOptions.IgnoreCase).Count;
bool Tem(string texto, string trecho) => Ocorrencias(texto, trecho) > 0;
bool Lanca<T>(Action a) where T : Exception { try { a(); return false; } catch (T) { return true; } }
bool NaOrdem(string texto, params string[] trechos)
{
    var pos = 0;
    foreach (var t in trechos) { var i = texto.IndexOf(t, pos, StringComparison.OrdinalIgnoreCase); if (i < 0) return false; pos = i + t.Length; }
    return true;
}

var r01 = Pedido("R01");   // faturamento por RCA: ramos devolução + faturamento
var r02 = Pedido("R02");   // venda por RCA: devolução + venda
var r22 = Pedido("R22");   // faturamento por produto: devolução + faturamento + estoque
var r06 = Pedido("R06");   // resultado por filial e RCA
var r08 = Pedido("R08");   // FCont

// ── De(): as linhas do PCCONTROI e as listas do PCLIB ─────────────────────────────────────────
Console.WriteLine("De()");
{
    var linhas = new[]
    {
        new AcessoRentabilidade { CodControle = 10, Acesso = "S" }, new AcessoRentabilidade { CodControle = 15, Acesso = "N" },
        new AcessoRentabilidade { CodControle = 17, Acesso = "S " }, new AcessoRentabilidade { CodControle = 20 },
        new AcessoRentabilidade { CodControle = 22, Acesso = "S" }, new AcessoRentabilidade { CodControle = 48, Acesso = "s" },
        new AcessoRentabilidade { CodControle = 99, Acesso = "S" },
    };
    var a = AcessosDaRentabilidade.De(linhas, 4321, 35, ["197", "310", "197"], ["3"], ["7", "12"]);
    Afirmar(a.TodosFornecedores && !a.VeCusto && a.VeDespesas && !a.VeEstoque && !a.TodosCompradores && a.TodosRcas && !a.VeCkt,
        "S = tem; N, em branco, minúsculo e linha ausente = não tem (PCCONTROI.ACESSO = 'S')");
    Afirmar(a.Matricula == 4321 && a.CodUsur == 35 && a.FornecedoresLiberados.SequenceEqual(["197", "310"]) && a.SupervisoresLiberados.SequenceEqual(["3"])
        && a.FiliaisLiberadas.SequenceEqual(["7", "12"]), "matrícula, RCA, PCLIB 3 e 7 (sem repetidos) e filiais liberadas");
    var nenhum = AcessosDaRentabilidade.De([], 1, null, [], [], []);
    Afirmar(nenhum.CodUsur == 0, "usuário sem RCA: CodUsur = 0 (nvl(codusur,0), UBase.pas:26310)");
    Afirmar(!nenhum.TodosFornecedores && !nenhum.VeCusto && !nenhum.VeDespesas && !nenhum.VeEstoque && !nenhum.TodosCompradores && !nenhum.TodosRcas && !nenhum.VeCkt,
        "sem nenhuma linha, nenhum acesso");
    Afirmar(Lanca<ArgumentException>(() => AcessosDaRentabilidade.De([], 1, null, ["1) or (1=1"], [], [])), "fornecedor liberado com texto é recusado");
    Afirmar(Lanca<ArgumentException>(() => AcessosDaRentabilidade.De([], 1, null, [], ["x"], [])), "supervisor liberado com texto é recusado");
    Afirmar(Lanca<ArgumentException>(() => AcessosDaRentabilidade.De([], 1, null, [], [], ["7'"])), "filial liberada com aspas é recusada");
    Afirmar(Lanca<ArgumentException>(() => AcessosDaRentabilidade.De([], 1, null, [], [], [""])), "filial liberada vazia é recusada");
}

// ── 15: custo ─────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("acesso 15");
{
    var sem15 = total with { VeCusto = false };
    var chaves = Montar(r01, sem15).Colunas.Select(c => c.Chave).ToList();
    string[] custo = ["CMV", "CMV_DEV", "CMV_LIQ", "LB", "PERC_LB", "MKP"];
    Afirmar(custo.All(c => !chaves.Contains(c)), "Colunas sem CMV, CMV_DEV, CMV_LIQ, LB, PERC_LB e MKP");
    Afirmar(chaves.Contains("RECEITA_BRUTA") && chaves.Contains("RECEITA_LIQUIDA") && chaves.Contains("PzMedio") && chaves.Contains("LB_DE"), "as outras colunas ficam (LB_DE é do 17)");
    Afirmar(custo.All(c => Montar(r01, total).Colunas.Any(x => x.Chave == c)), "com o 15 as seis colunas estão lá");
    var permitido = sem15.Permitir(r08);
    Afirmar(permitido.Falha && permitido.Erro!.Contains("15") && permitido.Erro.Contains("FCont"), "FCont sem o 15 é recusado, e a mensagem diz qual acesso falta", permitido.Erro ?? "");
    Afirmar(sem15.Permitir(r01).Sucesso, "sem o 15, o pedido sem FCont passa");
    Afirmar(total.Permitir(r08).Sucesso, "com o 15, o FCont passa");
    Afirmar(Lanca<InvalidOperationException>(() => Montar(r08, sem15)), "o montador recebe o FCont sem o 15 como erro de programação");
}

// ── 17: despesas ──────────────────────────────────────────────────────────────────────────────
Console.WriteLine("acesso 17");
{
    var sem17 = total with { VeDespesas = false };
    var montada = Montar(r01, sem17, desp: null);
    var sql = Plano(epoca.Aplicar(montada.Sql));
    Afirmar(!montada.Colunas.Any(c => c.Chave == "LB_DE"), "Colunas sem LB_DE");
    Afirmar(Tem(sql, " 0 as LB_DE ") && !Tem(sql, "PERC_LB -"), "sem o 17: 0 as LB_DE, sem PERC_LB -");
    // Quem chama sem o 17 não deve passar o %Desp; se passar, é ignorado.
    Afirmar(Plano(epoca.Aplicar(Montar(r01, sem17, 33.516m).Sql)) == sql, "sem o 17 o %Desp, se vier, é ignorado");
    Afirmar(Tem(Sql(r01, total, 33.516m), "(PERC_LB - 33.516) end as LB_DE") && Montar(r01, total).Colunas.Any(c => c.Chave == "LB_DE"), "com o 17: PERC_LB - 33.516 e a coluna LB_DE");
    // A consulta do %Desp sem linha: sPercDesp := '0' (UBase.pas:15293-15294) → "PERC_LB - 0".
    var semLinha = Sql(r01, total, desp: null);
    Afirmar(Tem(semLinha, "(PERC_LB - 0) end as LB_DE") && !Tem(semLinha, " 0 as LB_DE "), "com o 17 e sem linha do %Desp: PERC_LB - 0");
}

// ── 20: estoque ───────────────────────────────────────────────────────────────────────────────
Console.WriteLine("acesso 20");
{
    var sem20 = total with { VeEstoque = false };
    var com = Montar(r22, total);
    var sem = Montar(r22, sem20);
    Afirmar(com.TemEstoque && Tem(com.Sql, "pchistest") && com.Colunas.Any(c => c.Chave == "vlestoque"), "R22 com o 20: bloco de estoque e colunas do estoque");
    Afirmar(!sem.TemEstoque && !Tem(sem.Sql, "pchistest") && !Tem(sem.Sql, "vlestoque") && sem.Colunas.All(c => c.Acesso != 20), "R22 sem o 20: sem o bloco, sem o SQL do estoque e sem as colunas");
    Afirmar(Ramos(r22, sem20).Length == 2, "sem o 20 sobram dois ramos (devolução e faturamento)");
}

// ── 10: fornecedores ──────────────────────────────────────────────────────────────────────────
Console.WriteLine("acesso 10");
{
    var sem10 = total with { TodosFornecedores = false, FornecedoresLiberados = ["197", "310"] };
    var ramos = Ramos(r22, sem10);   // devolução, faturamento, estoque
    Afirmar(ramos.Length == 3 && ramos.All(r => Ocorrencias(r, "PROD.codfornec IN (197,310)") == 1), "PROD.codfornec IN (PCLIB 3) na devolução, no faturamento e no estoque (UBase.pas:14935, 14153, 16456)");
    var venda = Ramos(r02, sem10);
    Afirmar(venda.Length == 2 && venda.All(r => Ocorrencias(r, "PROD.codfornec IN (197,310)") == 1), "e na devolução e na venda (13281)");
    // O campo de fornecedor é limpo e recebe os do PCLIB 3 (UBase.pas:15047): o filtro digitado se perde.
    var proprio = Pedido("R22", new() { ["fornecedor"] = "5" });
    var comProprio = Ramos(proprio, sem10);
    Afirmar(comProprio.All(r => Ocorrencias(r, "PROD.codfornec IN (197,310)") == 1 && !Tem(r, "PROD.codfornec IN (5)")), "o filtro de fornecedor do pedido é substituído pelo do PCLIB 3, não somado");
    Afirmar(!Tem(Sql(r22, total), "PROD.codfornec IN"), "com o 10, nada é escrito");
    var vazio = total with { TodosFornecedores = false, FornecedoresLiberados = [] };
    var permitido = vazio.Permitir(r01);
    Afirmar(permitido.Falha && permitido.Erro!.Contains("10") && permitido.Erro.Contains("PCLIB 3"), "sem o 10 e com o PCLIB 3 vazio, o pedido é recusado com a razão", permitido.Erro ?? "");
    Afirmar(sem10.Permitir(r01).Sucesso, "sem o 10 e com fornecedores liberados, passa");
    Afirmar(Lanca<InvalidOperationException>(() => Montar(r01, vazio)), "o montador recebe o PCLIB 3 vazio como erro de programação");
    Afirmar(Lanca<ArgumentException>(() => Montar(r01, total with { TodosFornecedores = false, FornecedoresLiberados = ["1) or (1=1"] })), "fornecedor liberado com texto é recusado pelo montador");
}

// ── 21: compradores ───────────────────────────────────────────────────────────────────────────
Console.WriteLine("acesso 21");
{
    var sem21 = total with { TodosCompradores = false, Matricula = 4321 };
    var ramos = Ramos(r22, sem21);
    Afirmar(ramos.Length == 3 && ramos.All(r => Ocorrencias(r, "AND COMPR.matricula = 4321") == 1), "COMPR.matricula = matrícula na devolução, no faturamento e no estoque (UBase.pas:14925, 14142, 16452)");
    var venda = Ramos(r02, sem21);
    Afirmar(venda.Length == 2 && venda.All(r => Ocorrencias(r, "AND COMPR.matricula = 4321") == 1), "e na devolução e na venda (13270)");
    // A restrição vem logo antes do filtro de comprador (e depois do ramo de atividade), em cada ramo.
    var comFiltro = Ramos(Pedido("R22", new() { ["ramo"] = "2", ["comprador"] = "7" }), sem21);
    Afirmar(comFiltro[0].Contains("CLI.codatv1 IN (2)") && NaOrdem(comFiltro[0], "CLI.codatv1 IN (2)", "COMPR.matricula = 4321", "COMPR.matricula IN (7)")
        && NaOrdem(comFiltro[1], "CLI.codatv1 IN (2)", "COMPR.matricula = 4321", "COMPR.matricula IN (7)")
        && NaOrdem(comFiltro[2], "COMPR.matricula = 4321", "COMPR.matricula IN (7)"), "a restrição fica entre o ramo de atividade e o filtro de comprador, como no fonte");
    Afirmar(!Tem(Sql(r22, total), "COMPR.matricula ="), "com o 21, nada é escrito");
}

// ── 22: RCAs ──────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("acesso 22");
{
    var sem22 = total with { TodosRcas = false, CodUsur = 35 };
    var fat = Ramos(r01, sem22);   // [0] devolução, [1] faturamento
    Afirmar(Ocorrencias(fat[0], "AND NFE.CODUSURDEVOL = 35") == 1 && Ocorrencias(fat[1], "AND NFS.CODUSUR = 35") == 1, "devolução: NFE.CODUSURDEVOL = codusur; faturamento: NFS.CODUSUR = codusur (UBase.pas:14928, 14145)");
    var venda = Ramos(r02, sem22);
    Afirmar(Ocorrencias(venda[1], "AND PED.CodUsur = 35") == 1 && Ocorrencias(venda[0], "AND NFE.CODUSURDEVOL = 35") == 1, "venda: PED.CodUsur = codusur (13273)");
    // O campo de RCA é preenchido com o código do usuário (15775) e fica só leitura: o filtro do pedido é ignorado.
    var comRca = Ramos(Pedido("R01", new() { ["rca"] = "99, 100" }), sem22);
    Afirmar(!Tem(comRca[0], "IN (99") && !Tem(comRca[1], "IN (99") && Ocorrencias(comRca[0], "NFE.CODUSURDEVOL IN (35)") == 1 && Ocorrencias(comRca[1], "RCA.CODUSUR IN (35)") == 1,
        "o filtro de RCA do pedido é ignorado; vale RCA IN (codusur) no lugar dele");
    Afirmar(Ocorrencias(venda[1], "PED.CodUsur IN (35)") == 1, "na venda também (13299)");
    var estoque = Ramos(r22, sem22)[2];
    Afirmar(!Tem(estoque, "CODUSUR") && !Tem(estoque, "CodUsur"), "o estoque não tem restrição de RCA (UBase.pas:16444-16461)");
    // Sem RCA o código é 0 (nvl(codusur,0), UBase.pas:26310, 26314): "= 0" e "IN (0)", SQL válido, sem linha.
    var semCodigo = Ramos(r01, total with { TodosRcas = false, CodUsur = 0 });
    Afirmar(Tem(semCodigo[0], "NFE.CODUSURDEVOL = 0") && Tem(semCodigo[1], "NFS.CODUSUR = 0") && Tem(semCodigo[1], "RCA.CODUSUR IN (0)"), "usuário sem código de RCA: 0, a consulta não acha linha");
    Afirmar(!Regex.IsMatch(Sql(r01, total), @"(NFS\.CODUSUR|NFE\.CODUSURDEVOL|PED\.CodUsur) (=|IN) ?\(?\d"), "com o 22, nada é escrito");
}

// ── PCLIB 7: supervisores ─────────────────────────────────────────────────────────────────────
Console.WriteLine("PCLIB 7");
{
    var comSupervisores = total with { SupervisoresLiberados = ["3", "8"] };
    var ramos = Ramos(r22, comSupervisores);
    // O comum dos ramos de venda/faturamento/devolução: GA.CODSUPERVISOR IN (…) (o CODGA IN (SELECT…) do 15787 vai para um sWhere que ninguém escreve).
    Afirmar(Ocorrencias(ramos[0], "GA.CODSUPERVISOR IN (3,8)") == 1 && Ocorrencias(ramos[1], "GA.CODSUPERVISOR IN (3,8)") == 1, "sem o 9999 e sem filtro de RCA: GA.CODSUPERVISOR IN (PCLIB 7) (UBase.pas:15785-15807)");
    Afirmar(!Tem(ramos[2], "GA.CODSUPERVISOR IN"), "o estoque não leva o supervisor");
    Afirmar(Ramos(r02, comSupervisores)[1].Contains("GA.CODSUPERVISOR IN (3,8)"), "na venda também");
    // §10 nº 16 (defeito reproduzido): com o filtro de RCA preenchido, o supervisor NÃO restringe.
    var comRca = Ramos(Pedido("R01", new() { ["rca"] = "35" }), comSupervisores);
    Afirmar(comRca.All(r => !Tem(r, "GA.CODSUPERVISOR IN")), "com filtro de RCA, a restrição de supervisor não é escrita (§10 nº 16)");
    // Sem o acesso 22 o campo de RCA nunca está vazio: nada de supervisor.
    var sem22 = Ramos(r01, comSupervisores with { TodosRcas = false, CodUsur = 35 });
    Afirmar(sem22.All(r => !Tem(r, "GA.CODSUPERVISOR IN")), "sem o 22, o RCA nunca é vazio: sem restrição de supervisor");
    // O campo de GA é limpo (15796): o filtro de GA do pedido se perde.
    var comGa = Ramos(Pedido("R01", new() { ["ga"] = "5" }), comSupervisores);
    Afirmar(comGa.All(r => Ocorrencias(r, "GA.CODSUPERVISOR IN (3,8)") == 1 && !Tem(r, "IN (5)")), "o filtro de GA do pedido é substituído pelos supervisores liberados");
    // 9999 = todos; lista vazia = campo vazio = sem filtro (e o filtro de GA digitado também some, como na 9815).
    Afirmar(!Tem(Sql(r01, total), "GA.CODSUPERVISOR IN"), "com o 9999, nada é escrito");
    Afirmar(!Tem(Sql(r01, total with { SupervisoresLiberados = [] }), "GA.CODSUPERVISOR IN"), "PCLIB 7 vazio = sem filtro (a 9815 deixa o campo vazio)");
    Afirmar(!Tem(Sql(Pedido("R01", new() { ["ga"] = "5" }), total with { SupervisoresLiberados = [] }), "GA.CODSUPERVISOR IN"), "PCLIB 7 vazio apaga o GA digitado, como a 9815");
    Afirmar(Tem(Sql(Pedido("R01", new() { ["ga"] = "5" }), total), "GA.CODSUPERVISOR IN (5)"), "com o 9999 o filtro de GA digitado vale");
    Afirmar(Lanca<ArgumentException>(() => Montar(r01, total with { SupervisoresLiberados = ["3) or (1=1"] })), "supervisor liberado com texto é recusado");
}

// ── 48: CKT ───────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("acesso 48");
{
    var ckt = r01 with { Ckt = true };
    var sem48 = total with { VeCkt = false };
    var permitido = sem48.Permitir(ckt);
    Afirmar(permitido.Falha && permitido.Erro!.Contains("48") && permitido.Erro.Contains("CKT"), "CKT sem o 48 é recusado, e a mensagem diz qual acesso falta", permitido.Erro ?? "");
    Afirmar(sem48.Permitir(r01).Sucesso && total.Permitir(ckt).Sucesso, "sem CKT passa; com o 48 o CKT passa");
    Afirmar(Lanca<InvalidOperationException>(() => Montar(ckt, sem48)), "o montador recebe o CKT sem o 48 como erro de programação");
}

// ── RESULTADO: a filial da nota é a das filiais liberadas (DIVERGENCIAS nº 3) ─────────────────
Console.WriteLine("RESULTADO e filiais liberadas");
{
    var liberadas = total with { FiliaisLiberadas = ["7"] };
    var ramos = Ramos(r06, liberadas);
    Afirmar(Tem(ramos[0], "RCA.CODFILIAL IN ('7','12')") && Tem(ramos[0], "NFE.CODFILIAL IN ('7')") && !Tem(ramos[0], "NFE.CODFILIAL IN ('7','12')"), "devolução: RCA nas filiais do pedido, nota nas liberadas");
    Afirmar(Tem(ramos[1], "RCA.CODFILIAL IN ('7','12')") && Tem(ramos[1], "NFS.CODFILIAL IN ('7')") && !Tem(ramos[1], "NFS.CODFILIAL IN ('7','12')"), "faturamento: RCA nas filiais do pedido, nota nas liberadas");
    var mais = Sql(r06, total with { FiliaisLiberadas = ["7", "12", "27"] });
    Afirmar(Tem(mais, "NFS.CODFILIAL IN ('7','12','27')") && Tem(mais, "NFE.CODFILIAL IN ('7','12','27')"), "com mais filiais liberadas que marcadas, a nota entra de todas elas");
    Afirmar(Lanca<InvalidOperationException>(() => Montar(r06, total)), "RESULTADO sem filial liberada é erro de programação");
    Afirmar(Lanca<ArgumentException>(() => Montar(r06, total with { FiliaisLiberadas = ["7') or ('1'='1"] })), "filial liberada com aspas é recusada");
    // Os outros tipos não usam as filiais liberadas: nenhuma lista vazia os impede.
    Afirmar(!Lanca<Exception>(() => Montar(r01, total)), "faturamento com a lista vazia segue montando");
}

Console.WriteLine(falhas == 0 ? "\nrt09: tudo ok" : $"\nrt09: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
