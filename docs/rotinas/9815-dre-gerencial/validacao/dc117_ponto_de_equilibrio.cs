#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc117 — o Ponto de Equilíbrio da Visão Executiva (08/12/2026), no lugar do EBITDA.
//   dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc117_ponto_de_equilibrio.cs -p:BaseOutputPath="$TEMP/dc117/"
//
// Monta uma apuração REAL com o MontadorDre e confere: quais contas entram (só o bloco operacional,
// sem os centros descidos), a classificação pelo PCCONTA.FIXAVARIAVEL (branco conta como fixa e é
// marcado), a conta do equilíbrio e a conciliação com o Sub-Total. E a consulta por conta: derivada
// da de despesas sem mudar a ordem dos binds. Não toca no banco.

using System.Text.RegularExpressions;
using Epoca.Kpi.Api.Application.Features.DashboardDre;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

var falhas = 0;
var n = 0;
void Afirmar(bool ok, string oque, string detalhe = "")
{
    n++;
    Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}{(detalhe.Length > 0 ? "   " + detalhe : "")}");
    if (!ok) falhas++;
}

LinhaEstruturaDre Linha(int id, string chave, string nome, string flags) => new()
{
    Id = id, CodGruConta = chave, Grupo = nome, InfContas = "N",
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
};

var estrutura = new List<LinhaEstruturaDre>
{
    Linha(1, "-1", "(+) RECEITA BRUTA", "SSS"),
    Linha(2, "-4", "(=) RECEITAS LIQUIDAS", "SSS"),
    Linha(3, "-6", "(=) CMV LIQ.", "SSS"),
    Linha(5, "-5", "LUCRO BRUTO", "SSS"),
    Linha(10, "1001", "ADMINISTRATIVO", "SSS"),
    Linha(11, "2801", "TRANSPORTES MATRIZ", "SSS"),
    Linha(20, "-20", "Sub-Total -> Despesas Operacionais", "SSS"),
    Linha(30, "-30", "RESULTADO OPERACIONAL", "NSS"),
    Linha(31, "8001", "RECEITAS FINANCEIRAS", "NSS"),
    Linha(40, "-40", "LUCRO LIQUIDO", "NNS"),
};

DespesaDre Despesa(string mes, string chave, string flags, decimal valor) => new()
{
    GrupoConta = chave,
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
    MesAno = mes, Mes = mes[..2], Ano = 2026, VlRealizado = valor, QdeReg = 1,
};

FaturamentoDre Fat(string mes, decimal bruta, decimal liquida, decimal cmv) => new()
{
    MesAno = mes, ReceitaBruta = bruta, AbatDesc = bruta - liquida, Devolucao = 0m,
    ReceitaLiquida = liquida, ReceitaLiquidaTotal = liquida, CmvLiq = cmv,
};

// Atual (jul): RL 100.000, CMV 40.000 → LB 60.000; Sub-Total −20.000.
// Base (jun):  RL  80.000, CMV 40.000 → LB 40.000; Sub-Total −20.000.
var colunas = new List<ColunaApuracao>
{
    new("07/2026", "Jul/2026", new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31),
        [Despesa("07/2026", "1001", "SSS", -15000m), Despesa("07/2026", "2801", "SSS", -5000m), Despesa("07/2026", "8001", "NSS", 5000m)],
        Fat("07/2026", 120000m, 100000m, 40000m), Bloco: 0),
    new("1:06/2026", "Jun/2026", new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30),
        [Despesa("06/2026", "1001", "SSS", -10000m), Despesa("06/2026", "2801", "SSS", -10000m)],
        Fat("06/2026", 100000m, 80000m, 40000m), Bloco: 1),
};

var filtro = new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia",
    "ccusto-principal", "comparar-anos", null, new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30));
var leitura = new LeituraDaApuracao(MontadorDre.Montar(estrutura, colunas, filtro, 0, []), ocultarBaixas: false);

DespesaPorConta Conta(string centro, string flags, long cod, string nome, string? fv, decimal valor,
    decimal ocultavel = 0m, string mes = "07/2026") => new()
{
    GrupoConta = centro, AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
    MesAno = mes, CodConta = cod, Conta = nome, FixaVariavel = fv,
    VlRealizado = valor, VpagoOcultavel = ocultavel,
};

// Operacionais listadas no atual: −19.500 (o Sub-Total é −20.000 → 500 de conciliação, nas fixas).
var contasAtual = new List<DespesaPorConta>
{
    Conta("1001", "SSS", 3000086, "Salario", "F", -9000m),
    Conta("1001", "SSS", 3000018, "Comissao", "V", -4000m, ocultavel: -1000m),
    Conta("1001", "SSS", 3000004, "Agua", null, -2000m),
    Conta("2801", "SSS", 3000016, "Combustivel", "V", -4000m),
    Conta("2801", "SSS", 3000042, "Fretes Terceiros", " ", -500m),
    // Fora do bloco operacional: não entram.
    Conta("8001", "NSS", 3001002, "Recebimento de Juros", "V", 5000m),
    // Centro descido para depois do RO (§24): também não entra.
    Conta("8101", "SSS", 3002003, "Despesas Bancarias", "V", -1000m),
};
var contasBase = new List<DespesaPorConta>
{
    Conta("1001", "SSS", 3000086, "Salario", "F", -10000m, mes: "06/2026"),
    Conta("1001", "SSS", 3000018, "Comissao", "V", -5000m, mes: "06/2026"),
    Conta("2801", "SSS", 3000016, "Combustivel", "V", -5000m, mes: "06/2026"),
};

Console.WriteLine("\n══ dc117 — Ponto de Equilíbrio ══\n");

var pe = PontoDeEquilibrio.Calcular(leitura, contasAtual, contasBase, ["8101"], ocultarBaixas: false);

Afirmar(pe.Disponivel && pe.Atual is not null && pe.Base is not null, "disponível, com atual e base");
var a = pe.Atual!;
Afirmar(a.ReceitaLiquida == 100000m && a.LucroBruto == 60000m && a.Cmv == 40000m, "RL, LB e CMV vêm do DRE");
Afirmar(a.DespesasOperacionais == 20000m, "despesas operacionais = o Sub-Total, em módulo", $"{a.DespesasOperacionais}");
Afirmar(a.Variaveis == 8000m, "variáveis: só as V do bloco operacional (sem a 8101 descida, sem a receita financeira)", $"{a.Variaveis}");
Afirmar(a.Fixas == 12000m, "fixas = despesas operacionais − variáveis", $"{a.Fixas}");
Afirmar(a.Conciliacao == 500m, "conciliação: o que o Sub-Total tem e a lista de fixas não", $"{a.Conciliacao}");
Afirmar(a.MargemDeContribuicao == 52000m && a.IndiceDeContribuicao == 52m, "margem de contribuição 52.000 (52% da RL)");
Afirmar(a.PontoDeEquilibrio == 23076.92m, "ponto de equilíbrio = fixas ÷ índice = 23.076,92", $"{a.PontoDeEquilibrio}");
Afirmar(a.MargemDeSeguranca == 76.92m, "margem de segurança = (RL − PE) ÷ RL = 76,92%", $"{a.MargemDeSeguranca}");

var b = pe.Base!;
Afirmar(b.Variaveis == 10000m && b.Fixas == 10000m && b.Conciliacao == 0m, "base: 10.000 variáveis, 10.000 fixas, conciliação zero");
Afirmar(b.PontoDeEquilibrio == 26666.67m && b.MargemDeSeguranca == 66.67m, "base: PE 26.666,67 e margem 66,67%", $"{b.PontoDeEquilibrio} {b.MargemDeSeguranca}");
Afirmar(pe.Variacao is { Absoluta: -3589.75m, Percentual: -13.46m }, "variação do PE contra a base", $"{pe.Variacao}");

var porCodigo = pe.Contas.ToDictionary(c => c.CodConta);
Afirmar(pe.Contas.Count == 5, "a lista tem as cinco contas operacionais, nem mais nem menos", $"{pe.Contas.Count}");
Afirmar(!porCodigo.ContainsKey(3002003) && !porCodigo.ContainsKey(3001002), "a 8101 descida e a receita financeira ficam fora da lista");
Afirmar(porCodigo[3000018] is { Classificacao: "variavel", SemMarcacao: false, Atual: 4000m, Base: 5000m },
    "Comissão: variável, gasto em módulo, atual e base");
Afirmar(porCodigo[3000004] is { Classificacao: "fixa", SemMarcacao: true, Atual: 2000m, Base: 0m },
    "Água sem marcação: conta como fixa e vem marcada; sem lançamento na base, zero");
Afirmar(porCodigo[3000042] is { Classificacao: "fixa", SemMarcacao: true }, "marcação em branco (espaço) também é 'sem marcação'");
Afirmar(porCodigo[3000086] is { Classificacao: "fixa", SemMarcacao: false }, "F marcado: fixa, sem aviso");
Afirmar(pe.Contas[0].Atual >= pe.Contas[^1].Atual, "maior gasto primeiro");

// Ocultar baixas estornadas: a Comissão perde a parte ocultável.
var peOculto = PontoDeEquilibrio.Calcular(leitura, contasAtual, contasBase, ["8101"], ocultarBaixas: true);
Afirmar(peOculto.Atual!.Variaveis == 7000m, "com 'ocultar baixas', sai a parte estornada", $"{peOculto.Atual.Variaveis}");

// O centro que sobe do bloco pós-operacional para antes do Sub-Total (§25, a indenização da 9701):
// o Sub-Total já o soma, e a lista tem de o mostrar com a marcação dele. Sem isto ele viraria
// "diferença" nas fixas, mesmo marcado como variável.
var comIndenizacao = MontadorDre.Montar(
    [.. estrutura, Linha(12, "9701", "INDENIZACAO", "SSS"), Linha(32, "9701", "INDENIZACAO", "NSS")],
    [colunas[0] with { Despesas = [.. colunas[0].Despesas, Despesa("07/2026", "9701", "NSS", -3000m)] }, colunas[1]],
    filtro, 0, [], posOperacionaisAntesDoSubTotal: ["9701"]);
var contasComIndenizacao = contasAtual.Append(Conta("9701", "NSS", 3000165, "Indenizacao", "V", -3000m)).ToList();
var subida = PontoDeEquilibrio.Calcular(new LeituraDaApuracao(comIndenizacao, ocultarBaixas: false),
    contasComIndenizacao, contasBase, ["8101"], ocultarBaixas: false, ["9701"]);
Afirmar(subida.Atual!.DespesasOperacionais == 23000m, "§25: o Sub-Total soma a indenização", $"{subida.Atual.DespesasOperacionais}");
Afirmar(subida.Atual.Variaveis == 11000m && subida.Atual.Conciliacao == 500m,
    "§25: ela entra nas variáveis, e não na conciliação", $"{subida.Atual.Variaveis} {subida.Atual.Conciliacao}");
Afirmar(subida.Contas.Any(c => c is { CodConta: 3000165, Classificacao: "variavel", Atual: 3000m }), "§25: e aparece na lista");
Afirmar(PontoDeEquilibrio.Calcular(leitura, contasComIndenizacao, contasBase, ["8101"], ocultarBaixas: false)
    .Contas.All(c => c.CodConta != 3000165), "sem centro subido (Minas Rural), a pós-operacional fica fora");

// Sem base.
var semBase = PontoDeEquilibrio.Calcular(leitura, contasAtual, null, ["8101"], ocultarBaixas: false);
Afirmar(semBase.Base is null && semBase.Variacao is null && semBase.Contas.All(c => c.Base is null),
    "sem base: lado base, variação e coluna base nulos");

// Margem de contribuição não positiva: o equilíbrio não existe.
var caras = contasAtual
    .Select(c => c.CodConta == 3000018 ? Conta("1001", "SSS", 3000018, "Comissao", "V", -70000m) : c)
    .ToList();
var semEquilibrio = PontoDeEquilibrio.Calcular(leitura, caras, null, ["8101"], ocultarBaixas: false);
Afirmar(semEquilibrio.Atual!.PontoDeEquilibrio is null && semEquilibrio.Atual.MargemDeSeguranca is null,
    "margem de contribuição ≤ 0: sem ponto de equilíbrio, sem margem de segurança");

// Indisponível.
var ind = PontoDeEquilibrio.Indisponivel("motivo");
Afirmar(!ind.Disponivel && ind.Motivo == "motivo" && ind.Atual is null && ind.Contas.Count == 0, "indisponível carrega o motivo");

// ── O cartão ──────────────────────────────────────────────────────────────────────────────────
var kpis = CalculadorDeKpis.Calcular(leitura, pe).ToDictionary(k => k.Codigo);
Afirmar(!kpis.ContainsKey("ebitda"), "o EBITDA saiu");
var cartao = kpis["ponto-de-equilibrio"];
Afirmar(!cartao.Pendente && cartao.Valor == 23076.92m && cartao.MargemPercentual == 76.92m && !cartao.MaiorEMelhor,
    "o cartão: PE no valor, margem de segurança na margem, e subir é ruim");
Afirmar(CalculadorDeKpis.Calcular(leitura).Single(k => k.Codigo == "ponto-de-equilibrio").Pendente,
    "sem o cálculo, o cartão fica pendente");
Afirmar(CalculadorDeKpis.Calcular(leitura, ind).Single(k => k.Codigo == "ponto-de-equilibrio").Nota == "motivo",
    "indisponível: o motivo vai para o cartão");

// ── A consulta por conta ──────────────────────────────────────────────────────────────────────
Console.WriteLine();
string[] Binds(string sql) => Regex.Matches(sql, @"[:{]\w+\}?").Select(m => m.Value).ToArray();
foreach (var (nome, original) in new[]
{
    ("caixa", DreGerencialQueries.DespesasCCustoPrincipal),
    ("competência", ConsultasEmAberto.RealizadoEmCompetencia(DreGerencialQueries.DespesasCCustoPrincipal)),
})
{
    var porConta = ConsultasPorConta.Despesas(original);
    Afirmar(Binds(porConta).SequenceEqual(Binds(original)), $"{nome}: binds e placeholders na mesma ordem");
    Afirmar(porConta.Contains("CT.FIXAVARIAVEL", StringComparison.Ordinal), $"{nome}: lê o PCCONTA.FIXAVARIAVEL");
    Afirmar(Regex.Matches(porConta, @"FIXAVARIAVEL").Count >= 5 && Regex.Matches(porConta, @"\bCODCONTA AS CODCONTA\b").Count == 1,
        $"{nome}: a conta e a marcação atravessam os três níveis e o ramo da venda de ativo");
}
var falhou = false;
try { ConsultasPorConta.Despesas("SELECT 1 FROM DUAL"); } catch (InvalidOperationException) { falhou = true; }
Afirmar(falhou, "consulta que mudou de forma derruba a derivação, em vez de seguir pela metade");

Console.WriteLine(falhas == 0 ? $"\n✓ dc117 passou — {n} conferências\n" : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
