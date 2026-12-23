#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt10 — a consulta do %Desp é a da 9815. Rode da RAIZ com -p:BaseOutputPath="$TEMP/rt10/".
//
// O arquivo de cada cenário segue a regra do Cenarios.ArquivoDaConsulta (consulta.sql / consulta_a.sql…), trocando
// "consulta" por "percentual". A ordem dos blocos vem do banco (FILIAIS.ORDEM_PROCESSA) e muda entre rodadas
// (R06: 7,12; R19: 12,27,7), então o golden a lê do próprio percentual.sql e a passa a Montar; a ordem padrão é testada à parte.
using System.Globalization;
using System.Text.RegularExpressions;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Domain.Entities;

CultureInfo.CurrentCulture = new CultureInfo("de-DE"); // a cultura da máquina não pode mexer em data nem número
var cenarios = Cenarios.Carregar();
var epoca = new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };
var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

static string Arquivo(string chave) => Cenarios.ArquivoDaConsulta(chave).Replace("/consulta", "/percentual");
static string[] OrdemDoArquivo(string sql) =>
    [.. Regex.Matches(sql, @"PCNFSAID\.CODFILIAL IN \('(\d+)'\)").Select(m => m.Groups[1].Value)];

var comArquivo = 0;
foreach (var chave in cenarios.Keys)
{
    var arq = Arquivo(chave);
    if (!File.Exists(arq)) { Console.WriteLine($"  --    {chave} sem percentual.sql ({arq}); fora do laço"); continue; }
    comArquivo++;
    var esperado = File.ReadAllText(arq);
    var pedido = PedidoRentabilidade.De(cenarios[chave]);
    // O R43 é um pedido que a web recusa (VENDA + agrupamento sem dado), mas a 9815 rodou o %Desp dele antes do erro:
    // como agrupamento não entra no %Desp, o laço o monta com outro agrupamento qualquer.
    if (pedido.Valor is null) pedido = PedidoRentabilidade.De(cenarios[chave] with { Agrupamentos = ["produto"] });
    if (pedido.Valor is null) { Console.WriteLine($"  FALHA {chave} pedido recusado: {pedido.Erro}"); falhas++; continue; }
    try
    {
        var sql = epoca.Aplicar(PercentualDeDespesas.Montar(pedido.Valor, OrdemDoArquivo(esperado)));
        var (igual, relato) = Golden.Comparar(esperado, sql);
        Console.WriteLine($"  {(igual ? "ok   " : "FALHA")} {chave} {relato}");
        if (!igual) falhas++;
    }
    catch (Exception e) { Console.WriteLine($"  FALHA {chave} {e.GetType().Name}: {e.Message}"); falhas++; }
}
Afirmar(comArquivo >= 50, $"cenários com percentual.sql: {comArquivo}");

// Sem marcador de base: Aplicar não muda nada.
var r01 = PedidoRentabilidade.De(cenarios["R01"]).Valor!;
var texto = PercentualDeDespesas.Montar(r01);
Afirmar(!texto.Contains("@@") && epoca.Aplicar(texto) == texto, "sem marcadores de base");

// Só filiais e período mudam o texto (§10 nº 18 e nº 25).
var r19 = PedidoRentabilidade.De(cenarios["R19"]).Valor!;
var base19 = PercentualDeDespesas.Montar(r19);
Afirmar(PercentualDeDespesas.Montar(r19 with { Tipo = TipoAnalise.Venda }) == base19, "tipo de análise não muda");
Afirmar(PercentualDeDespesas.Montar(r19 with { DeduzirDevolucao = false }) == base19, "deduzir devolução não muda");
Afirmar(PercentualDeDespesas.Montar(r19 with { FCont = true, Ckt = true, ClienteEspecial = ClienteEspecial.Apenas, SoFaturado = true }) == base19, "FCont, CKT, cliente especial e situação não mudam");
Afirmar(PercentualDeDespesas.Montar(r19 with { TiposVenda = [1] }) == base19, "tipos de venda não mudam (fixos 1,3,5,6,8)");
Afirmar(PercentualDeDespesas.Montar(r19 with { Agrupamentos = [], Filtros = new Dictionary<string, IReadOnlyList<string>> { ["produto"] = ["1"] } }) == base19, "agrupamento e filtros não mudam");
Afirmar(PercentualDeDespesas.Montar(r19 with { Filiais = ["7", "12"] }) != base19, "filiais mudam");
Afirmar(PercentualDeDespesas.Montar(r19 with { Inicio = new DateOnly(2026, 10, 1) }) != base19, "período muda");

// Ordem padrão = a do pedido; ordem dada reordena; a soma de blocos é a mesma (mesmo conjunto de blocos).
Afirmar(OrdemDoArquivo(base19).SequenceEqual(["7", "12", "27"]), "ordem padrão é a do pedido");
var ordenada = PercentualDeDespesas.Montar(r19, ["12", "27", "7", "99"]);
Afirmar(OrdemDoArquivo(ordenada).SequenceEqual(["12", "27", "7"]), "ordem de processamento reordena (filial fora do pedido é ignorada)");
Afirmar(OrdemDoArquivo(PercentualDeDespesas.Montar(r19, ["27"])).SequenceEqual(["27", "7", "12"]), "filial fora da ordem vai ao fim, na ordem do pedido");

// Datas em en-US e com ano cruzando: dd/mm/yyyy fixo.
var cruza = PercentualDeDespesas.Montar(r01 with { Inicio = new DateOnly(2025, 12, 5), Fim = new DateOnly(2026, 1, 9) });
Afirmar(cruza.Contains("To_Date('05/12/2025','dd/mm/yyyy') AND To_Date('09/01/2026','dd/mm/yyyy')"), "período que cruza o ano");

// Filial com aspas não vira SQL.
try { PercentualDeDespesas.Montar(r01 with { Filiais = ["7') or ('1'='1"] }); Afirmar(false, "filial com aspas recusada"); }
catch (ArgumentException) { Afirmar(true, "filial com aspas recusada"); }

Console.WriteLine(falhas == 0 ? "\nrt10: tudo ok" : $"\nrt10: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
