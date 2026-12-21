#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt06 — o SQL de cada agrupamento (e o bloco de estoque) é o da 9815. Rode da RAIZ com
// -p:BaseOutputPath="$TEMP/rt06/".
//
// As apurações em série (R36, R37, R39, R40) têm uma entrada por apuração no cenarios.json
// (R36a, R36b…) e o helper Cenarios acha o arquivo de cada uma. O R27 fica de fora: o Exclusivo
// do fornecedor principal saiu igual ao R26 na Época (não medível; tarefa 8).
using System.Globalization;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Domain.Entities;

CultureInfo.CurrentCulture = new CultureInfo("pt-BR");
// "Hoje" fixo, fora do mês de qualquer cenário com estoque (novembro/2026 ou antes): o estoque é o histórico (pchistest).
var hoje = new DateOnly(2026, 12, 21);
var cenarios = Cenarios.Carregar();
var epoca = new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };

string[] lista =
[
    "R19", "R20", "R21", "R22", "R23", "R24", "R25", "R26", "R28", "R29", "R30", "R31", "R32", "R33", "R34", "R35",
    "R36a", "R36b", "R37a", "R37b", "R38", "R39a", "R39b", "R39c", "R39d", "R40a", "R40b", "R40c", "R41", "R42",
    "R55", "R58",
];

var falhas = 0;

void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

// A grade com o estoque, como a 9815 a exporta (R22/export.tsv): Vl.Estoque, QDE CX Fat., % P. Est., Receita
// Bruta, QDE Fat., … QDE BNF, QDE Est., Bonificação…
var r22 = PedidoRentabilidade.De(cenarios["R22"]).Valor!;
var comEstoque = MontadorRentabilidade.Montar(r22, AcessosDaRentabilidade.Total, 1m, hoje);
var chaves = comEstoque.Colunas.Select(c => c.Chave).ToList();
Afirmar(comEstoque.TemEstoque && chaves.Take(4).SequenceEqual(["vlestoque", "QDECX", "Perc_Part_est", "RECEITA_BRUTA"])
    && chaves[chaves.IndexOf("QDE_BNF") + 1] == "QDE_EST", "colunas do R22 na ordem da exportação", string.Join(",", chaves));

// Sem o acesso 20 o estoque não entra, nem no SQL nem nas colunas.
var semAcesso = MontadorRentabilidade.Montar(r22, AcessosDaRentabilidade.Total with { VeEstoque = false }, 1m, hoje);
Afirmar(!semAcesso.TemEstoque && !semAcesso.Sql.Contains("pchistest", StringComparison.OrdinalIgnoreCase)
    && semAcesso.Colunas.All(c => c.Chave is not ("vlestoque" or "QDE_EST" or "Perc_Part_est")), "sem o acesso 20, sem estoque");

// O departamento e o fornecedor do estoque são marcadores (regra de base), e a data do estoque é a final do pedido.
Afirmar(comEstoque.Sql.Contains(RegrasDaBase.MarcadorDeptoForaDoEstoque) && comEstoque.Sql.Contains("@@FORNECEDORES_FORA_DO_ESTOQUE@@PROD.codfornec@@")
    && !comEstoque.Sql.Contains("3478"), "estoque com os marcadores de base");
Afirmar(comEstoque.Sql.Contains("EST.DATA = To_Date('30/11/2026','dd/mm/yyyy')"), "data do estoque = data final");

// Filial que não é só dígito não vira SQL, mesmo com o pedido montado fora do De().
try { MontadorRentabilidade.Montar(r22 with { Filiais = ["7') or ('1'='1"] }, AcessosDaRentabilidade.Total, 1m, hoje); Afirmar(false, "filial com aspas recusada"); }
catch (ArgumentException) { Afirmar(true, "filial com aspas recusada"); }
foreach (var chave in lista)
{
    var esperado = Cenarios.ConsultaEsperada(chave);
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

Console.WriteLine(falhas == 0 ? "\nrt06: tudo ok" : $"\nrt06: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
