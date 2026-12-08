#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc116 — a ponte de variação e o diagnóstico de oscilações (07/12/2026).
//   dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc116_ponte_e_oscilacoes.cs -p:BaseOutputPath="$TEMP/dc116/"
//
// Apuração real do MontadorDre, dois blocos. Não toca no banco.

using Epoca.Kpi.Api.Application.Features.DashboardDre;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Domain.Entities;

var falhas = 0;
var n = 0;
void Afirmar(bool ok, string oque, string detalhe = "")
{
    n++;
    Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}{(detalhe.Length > 0 ? "   " + detalhe : "")}");
    if (!ok) falhas++;
}
bool Igual(string a, string b) => a.Equals(b, StringComparison.OrdinalIgnoreCase);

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
    Linha(12, "3301", "MARKETING", "SSS"),
    Linha(13, "3401", "TELEFONIA", "SSS"),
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

FaturamentoDre Fat(string mes, decimal liquida) => new()
{
    MesAno = mes, ReceitaBruta = liquida + 20000m, AbatDesc = 20000m, ReceitaLiquida = liquida,
    ReceitaLiquidaTotal = liquida, CmvLiq = 40000m,
};

// Atual (jul): RL 100.000, CMV 40.000; ADM −15.000, TRANSP −5.000, MKT −30.000, TEL −1.000; RF +5.000.
// Base  (jun): RL  80.000, CMV 40.000; ADM −10.000, TRANSP −10.000, MKT −10.000, TEL −900;  sem RF.
ColunaApuracao Col(string chave, string mes, int mesNum, int bloco, decimal rl, decimal adm, decimal tr, decimal mkt, decimal tel, decimal rf)
{
    var despesas = new List<DespesaDre>
    {
        Despesa(mes, "1001", "SSS", adm), Despesa(mes, "2801", "SSS", tr),
        Despesa(mes, "3301", "SSS", mkt), Despesa(mes, "3401", "SSS", tel),
    };
    if (rf != 0m) despesas.Add(Despesa(mes, "8001", "NSS", rf));
    return new(chave, mes, new DateOnly(2026, mesNum, 1), new DateOnly(2026, mesNum, DateTime.DaysInMonth(2026, mesNum)),
        despesas, Fat(mes, rl), Bloco: bloco);
}

var atual = Col("07/2026", "07/2026", 7, 0, 100000m, -15000m, -5000m, -30000m, -1000m, 5000m);
var basec = Col("1:06/2026", "06/2026", 6, 1, 80000m, -10000m, -10000m, -10000m, -900m, 0m);

var apuracao = MontadorDre.Montar(
    estrutura, [atual, basec],
    new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia",
        "conta-gerencial", "comparar-anos", null, new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30)),
    0, []);
var l = new LeituraDaApuracao(apuracao, false);

Console.WriteLine("\n══ dc116 — ponte e oscilações ══\n");

// ── 1. Ponte do Lucro Líquido ──────────────────────────────────────────────────────────────
var ponte = PonteDeVariacao.Calcular(l, "lucro-liquido")!;
Afirmar(ponte.ValorBase == l.Valor("lucro-liquido", 1) && ponte.ValorAtual == l.Valor("lucro-liquido", 0),
    "a ponte parte do LL da base e chega ao LL atual", $"{ponte.ValorBase} → {ponte.ValorAtual}");
Afirmar(ponte.ValorBase + ponte.Barras.Sum(b => b.Delta) == ponte.ValorAtual,
    "A SOMA DAS BARRAS FECHA com a variação do Lucro Líquido",
    $"{ponte.ValorBase} + {ponte.Barras.Sum(b => b.Delta)} = {ponte.ValorBase + ponte.Barras.Sum(b => b.Delta)}");
Afirmar(Igual(ponte.Barras[0].Rotulo, "LUCRO BRUTO"), "a primeira barra é o Lucro Bruto", ponte.Barras[0].Rotulo);
Afirmar(ponte.Barras.Any(b => Igual(b.Rotulo, "RECEITAS FINANCEIRAS") && b.Delta == 5000m),
    "a conta pós-operacional entra na ponte do LL");
Afirmar(ponte.Barras.Skip(1).Zip(ponte.Barras.Skip(2), (a, b) => Math.Abs(a.Delta) >= Math.Abs(b.Delta)).All(x => x),
    "depois do Lucro Bruto, da maior variação para a menor");

// ── 2. Ponte do Resultado Operacional ──────────────────────────────────────────────────────
var ponteRo = PonteDeVariacao.Calcular(l, "resultado-operacional")!;
Afirmar(ponteRo.ValorBase + ponteRo.Barras.Sum(b => b.Delta) == ponteRo.ValorAtual,
    "a ponte do Resultado Operacional também fecha",
    $"{ponteRo.ValorBase} + {ponteRo.Barras.Sum(b => b.Delta)} vs {ponteRo.ValorAtual}");
Afirmar(ponteRo.Barras.All(b => !Igual(b.Rotulo, "RECEITAS FINANCEIRAS")), "e não leva a conta pós-operacional");

// ── 3. Limite de barras agrupa em "Demais contas" sem quebrar a soma ──────────────────────
var curta = PonteDeVariacao.Calcular(l, "lucro-liquido", maximoDeBarras: 3)!;
Afirmar(curta.Barras.Count == 3 && curta.Barras[^1].Rotulo == "Demais contas", "limite de 3 barras agrupa o resto",
    string.Join(" | ", curta.Barras.Select(b => b.Rotulo)));
Afirmar(curta.ValorBase + curta.Barras.Sum(b => b.Delta) == curta.ValorAtual, "e a soma continua fechando");

// ── 3b. As duas pontes numa chamada só (trocar o totalizador não refaz a apuração) ─────────
var ambas = PonteDeVariacao.Ambas(l);
Afirmar(ambas.Count == 2 && ambas[0].Totalizador == "lucro-liquido" && ambas[1].Totalizador == "resultado-operacional",
    "Ambas devolve LL e RO, nessa ordem");
Afirmar(ambas.All(p => p.ValorBase + p.Barras.Sum(b => b.Delta) == p.ValorAtual), "e as duas fecham");

// ── 3c. C. Custo Principal com a 8101 descida (DIVERGENCIAS §24): a ponte continua fechando ─
var estruturaCc = new List<LinhaEstruturaDre>(estrutura);
estruturaCc.Insert(8, Linha(14, "8101", "DESPESAS FINANCEIRAS", "SSS"));
ColunaApuracao ColCc(string chave, string mes, int mesNum, int bloco, decimal fin) =>
    new(chave, mes, new DateOnly(2026, mesNum, 1), new DateOnly(2026, mesNum, DateTime.DaysInMonth(2026, mesNum)),
        [Despesa(mes, "1001", "SSS", -15000m), Despesa(mes, "8101", "SSS", fin)], Fat(mes, 100000m), Bloco: bloco);
var apCc = MontadorDre.Montar(
    estruturaCc, [ColCc("07/2026", "07/2026", 7, 0, -4000m), ColCc("1:06/2026", "06/2026", 6, 1, -1000m)],
    new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia",
        "ccusto-principal", "comparar-anos", null, new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30)),
    0, [], ["8101"]);
var lCc = new LeituraDaApuracao(apCc, false);
foreach (var tot in new[] { "lucro-liquido", "resultado-operacional" })
{
    var p = PonteDeVariacao.Calcular(lCc, tot)!;
    Afirmar(p.ValorBase + p.Barras.Sum(b => b.Delta) == p.ValorAtual,
        $"ccusto-principal com a 8101 descida: a ponte de {tot} fecha",
        $"{p.ValorBase} + {p.Barras.Sum(b => b.Delta)} vs {p.ValorAtual}");
}
var pRo = PonteDeVariacao.Calcular(lCc, "resultado-operacional")!;
Afirmar(pRo.Barras.All(b => !Igual(b.Rotulo, "DESPESAS FINANCEIRAS")),
    "a 8101 descida não entra na ponte do Resultado Operacional");

// ── 4. Sem base ────────────────────────────────────────────────────────────────────────────
var semBase = MontadorDre.Montar(
    estrutura, [atual],
    new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia", "conta-gerencial"),
    0, []);
Afirmar(PonteDeVariacao.Calcular(new LeituraDaApuracao(semBase, false), "lucro-liquido") is null, "sem base não há ponte");

// ── 5. Oscilações ──────────────────────────────────────────────────────────────────────────
var osc = DiagnosticoDeOscilacoes.Calcular(l, pisoAbsoluto: 3000m, pisoPercentual: 10m, limite: 50);
var porNome = osc.ToDictionary(o => o.Descricao, StringComparer.OrdinalIgnoreCase);

Afirmar(porNome.ContainsKey("MARKETING") && porNome["MARKETING"].Delta == -20000m && porNome["MARKETING"].DeltaPercentual == -200m,
    "MARKETING: −20.000, −200% (mesmo sinal da variação absoluta)");
Afirmar(porNome.ContainsKey("TRANSPORTES MATRIZ") && porNome["TRANSPORTES MATRIZ"].Delta == 5000m,
    "TRANSPORTES MATRIZ: variação de +5.000 (gasto caiu)");
Afirmar(porNome.ContainsKey("RECEITAS FINANCEIRAS") && porNome["RECEITAS FINANCEIRAS"].Nova,
    "RECEITAS FINANCEIRAS: base zero → marcada como nova");
Afirmar(!porNome.ContainsKey("TELEFONIA"), "TELEFONIA: −100 está abaixo dos pisos, não aparece");
Afirmar(porNome.ContainsKey("ADMINISTRATIVO"),
    "ADMINISTRATIVO: −5.000 passa no piso em R$ e 50% passa no %, então aparece");
Afirmar(osc[0].Descricao.Equals("MARKETING", StringComparison.OrdinalIgnoreCase), "a maior variação em módulo vem primeiro", osc[0].Descricao);

var pisoAlto = DiagnosticoDeOscilacoes.Calcular(l, pisoAbsoluto: 3000m, pisoPercentual: 60m, limite: 50);
Afirmar(pisoAlto.All(o => !Igual(o.Descricao, "ADMINISTRATIVO")), "piso de 60% tira o ADMINISTRATIVO (50%) da lista");

// ── 6. Recorrente × pontual ────────────────────────────────────────────────────────────────
Afirmar(porNome["MARKETING"].Recorrente, "MARKETING existia no mês-base: recorrente");
Afirmar(!porNome["RECEITAS FINANCEIRAS"].Recorrente, "RECEITAS FINANCEIRAS não existia na base: pontual");

Console.WriteLine(falhas == 0 ? $"\n✓ dc116 passou — {n} conferências\n" : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
