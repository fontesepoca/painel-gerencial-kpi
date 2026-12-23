#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt07 — o SQL de cada opção da tela (R02–R16 e R18) é o da 9815. Rode da RAIZ com --no-cache e
// -p:BaseOutputPath="$TEMP/rt07/" (o build do `dotnet run` de arquivo é cacheado: sem --no-cache o teste
// pode rodar contra a API velha).
//
// O R04 (venda NÃO faturada) não tem consulta.sql — o monitor não foi capturado —, então fica fora do laço;
// o que dele se prova é o que o código-fonte da 9815 escreve (UBase.pas:13313-13314 e 14980-14981).
//
// O R06 (RESULTADO) e o R11 (cliente especial APENAS) são comparados com o esperado.sql da pasta do cenário:
// a consulta.sql com a divergência aprovada nº 3 (filtro da filial da nota) e nº 4 (devolução do APENAS)
// aplicada à mão. Os outros 14 cenários são comparados com a consulta.sql do monitor, como no rt05/rt06.
//
// R08: o cenarios.json diz clienteEspecial "nao", mas na 9815 o FCont ignora o cliente especial; o teste
// também prova que o valor escolhido não muda o SQL.
using System.Globalization;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Domain.Entities;

CultureInfo.CurrentCulture = new CultureInfo("pt-BR");
// "Hoje" fixo, fora do mês de qualquer cenário com estoque (novembro/2026 ou antes): o estoque é o histórico (pchistest).
var hoje = new DateOnly(2026, 12, 21);
var cenarios = Cenarios.Carregar();
var epoca = new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };

// (cenário, arquivo do SQL esperado)
var lista = new List<(string Chave, string Arquivo)>();
foreach (var chave in new[] { "R02", "R03", "R05", "R07", "R08", "R09", "R10", "R12", "R13", "R14", "R15", "R16", "R18" })
    lista.Add((chave, Cenarios.ArquivoDaConsulta(chave)));
foreach (var chave in new[] { "R06", "R11" })
    lista.Add((chave, $"{Cenarios.Pasta}/referencia-oficial/{chave}/esperado.sql"));

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

ConsultaMontada Montar(PedidoRentabilidade p, decimal? desp = 1m) => MontadorRentabilidade.Montar(p, AcessosDaRentabilidade.Total, desp, hoje);
string Sql(PedidoRentabilidade p) => epoca.Aplicar(Montar(p).Sql);
PedidoRentabilidade Pedido(string chave) => PedidoRentabilidade.De(cenarios[chave]).Valor!;

foreach (var (chave, arquivo) in lista)
{
    var esperado = File.ReadAllText(arquivo);
    var pedido = PedidoRentabilidade.De(cenarios[chave]);
    if (pedido.Valor is null) { Console.WriteLine($"  FALHA {chave} pedido recusado: {pedido.Erro}"); falhas++; continue; }
    try
    {
        // O R06 (RESULTADO) leva a filial da nota das filiais liberadas (DIVERGENCIAS nº 3): com 7 e 12 liberadas, o esperado.sql não muda.
        var acessos = chave == "R06" ? AcessosDaRentabilidade.Total with { FiliaisLiberadas = ["7", "12"] } : AcessosDaRentabilidade.Total;
        var montada = MontadorRentabilidade.Montar(pedido.Valor, acessos, Cenarios.PercentualDeDespesas(esperado), hoje);
        var (igual, relato) = Golden.Comparar(esperado, epoca.Aplicar(montada.Sql));
        Console.WriteLine($"  {(igual ? "ok   " : "FALHA")} {chave} {relato}");
        if (!igual) falhas++;
    }
    catch (Exception e) { Console.WriteLine($"  FALHA {chave} {e.GetType().Name}: {e.Message}"); falhas++; }
}

// R08: com o FCont o cliente especial não escreve nada, seja qual for o valor (na 9815 o bloco inteiro é "if not FCont").
var r08 = Pedido("R08");
var r08Esperado = File.ReadAllText(Cenarios.ArquivoDaConsulta("R08"));
foreach (var valor in new[] { ClienteEspecial.Sim, ClienteEspecial.Nao, ClienteEspecial.Apenas })
    Afirmar(Golden.Comparar(r08Esperado, epoca.Aplicar(Montar(r08 with { ClienteEspecial = valor }, Cenarios.PercentualDeDespesas(r08Esperado)).Sql)).Igual, $"R08 com cliente especial {valor} = o mesmo SQL");

// R04: venda NÃO faturada — só o que o fonte da 9815 escreve: na venda "numnota IS NULL" + "POSICAO <> 'F'", na devolução "numnota IS NULL".
var r04 = Pedido("R04");
var sqlR04 = Sql(r04);
Afirmar(r04.SoNaoFaturado && sqlR04.Contains("AND ped.numnota IS NULL AND PED.POSICAO <> 'F'") && sqlR04.Contains("AND NFE.numnota IS NULL"), "R04: não faturado na venda e na devolução");
Afirmar(!sqlR04.Contains("IS NOT NULL"), "R04: sem o filtro de faturado");
// A situação só vale no tipo Venda (ckcbSitVenFatVen.Enabled := cbTipoAnalise.ItemIndex = 1; UBase.pas:22459).
var fatComSituacao = Sql(Pedido("R01") with { SoFaturado = true });
Afirmar(Golden.Comparar(Sql(Pedido("R01")), fatComSituacao).Igual, "situação ignorada fora do tipo Venda");

// Só devolução sem deduzir a devolução não tem ramo nenhum (a 9815 monta um FROM vazio): o pedido é recusado no De (rt04), e o montador
// não o aceita nem quando o record é montado sem passar pelo De.
try { Montar(Pedido("R05") with { DeduzirDevolucao = false }); Afirmar(false, "só devolução sem deduzir: o montador também recusa"); }
catch (ArgumentException) { Afirmar(true, "só devolução sem deduzir: o montador também recusa"); }

// Cliente especial na venda (UBase.pas:13210-13226): NÃO exclui todos do cliente_especial, APENAS inclui só eles, SIM exclui só mostra_dre = 'N'.
var venda = Pedido("R02");
var vendaNao = Sql(venda);
var vendaSim = Sql(venda with { ClienteEspecial = ClienteEspecial.Sim });
var vendaApenas = Sql(venda with { ClienteEspecial = ClienteEspecial.Apenas });
Afirmar(vendaNao.Contains("codfil IN ('7') )) OR ( CLI.CodCliPrinc is null ) OR (PED.CONDVENDA in (5,10)) )"), "venda NÃO: exclui todo o cliente_especial");
Afirmar(vendaSim.Contains("codfil IN ('7') AND mostra_dre = 'N')) OR ( CLI.CodCliPrinc is null ) OR (PED.CONDVENDA in (5,10)) )"), "venda SIM: exclui só mostra_dre = 'N'");
Afirmar(vendaApenas.Contains("And CLI.CodCliPrinc in (select 0 as codcli from dual union select codcli from cliente_especial where codfil IN ('7') )"), "venda APENAS: só o cliente_especial");

// FCont na venda: o custo é o contábil, sem filtro de tipo de venda nem de cliente especial.
var vendaFCont = Sql(venda with { FCont = true });
Afirmar(vendaFCont.Contains("ROUND( (IPED.vlcustocont * IPED.qt) ,2) VLCUSTOFIN") && !vendaFCont.Contains("PED.CONDVENDA IN ('1'") && !vendaFCont.Contains("CodCliPrinc"), "venda com FCont");

// Tipo de cliente nos dois sexos marcados = sem filtro (o pedido já normaliza); a venda leva o filtro uma vez.
var vendaF = Sql(venda with { TipoCliente = "F" });
Afirmar(vendaF.Split("NVL(CLI.TIPOFJ,'') = 'F'").Length - 1 == 3, "tipo de cliente F: duas vezes na devolução e uma na venda");

Console.WriteLine(falhas == 0 ? "\nrt07: tudo ok" : $"\nrt07: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
