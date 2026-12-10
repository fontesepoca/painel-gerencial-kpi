#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc113 — DESPESAS FINANCEIRAS (centro 8101) passa para depois do RESULTADO OPERACIONAL (03/12/2026).
//
// Pedido do Gabriel: em C. Custo Principal, a linha 8101 sai das despesas operacionais (antes do
// Sub-Total) e vai para o bloco entre RESULTADO OPERACIONAL e LUCRO LIQUIDO, junto da 8001
// RECEITAS FINANCEIRAS. Muda o Sub-Total e o RESULTADO OPERACIONAL; o LUCRO LIQUIDO não muda.
// É regra da base (Bases:<Id>:Regras:CentrosDepoisDoOperacional) e só vale em C. Custo Principal.
//
// Rode da RAIZ do repositório:
//   dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc113_despesa_financeira_depois_do_operacional.cs -p:BaseOutputPath="$TEMP/dc113/"
//
// Não toca no banco: a estrutura e as despesas são montadas à mão.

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

LinhaEstruturaDre Linha(int id, string chave, string nome, string flags) => new()
{
    Id = id, CodGruConta = chave, Grupo = nome, InfContas = "N",
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
};

var estrutura = new List<LinhaEstruturaDre>
{
    Linha(10, "1001", "ADMINISTRATIVO", "SSS"),
    Linha(11, "8101", "DESPESAS FINANCEIRAS", "SSS"),
    Linha(20, "-20", "Sub-Total -> Despesas Operacionais", "SSS"),
    Linha(30, "-30", "RESULTADO OPERACIONAL", "NSS"),
    Linha(31, "8001", "RECEITAS FINANCEIRAS", "NSS"),
    Linha(40, "-40", "LUCRO LIQUIDO", "NNS"),
};

DespesaDre Despesa(string chave, string flags, decimal valor) => new()
{
    GrupoConta = chave,
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
    MesAno = "07/2026", Mes = "07", Ano = 2026, VlRealizado = valor, QdeReg = 1,
};

ApuracaoDto Montar(string analise, string[]? centros)
{
    var despesas = new List<DespesaDre>
    {
        Despesa("1001", "SSS", -100m),
        Despesa("8101", "SSS", -30m),
        Despesa("8001", "NSS", 50m),
    };
    return MontadorDre.Montar(
        estrutura,
        [new ColunaApuracao("07/2026", "Jul/2026", new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), despesas, null)],
        new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia", analise),
        0,
        [],
        centros);
}

decimal Valor(ApuracaoDto a, string d) =>
    a.Linhas.Single(l => l.Descricao.Equals(d, StringComparison.OrdinalIgnoreCase)).Total.Valor;
int Pos(ApuracaoDto a, string d) =>
    a.Linhas.ToList().FindIndex(l => l.Descricao.Equals(d, StringComparison.OrdinalIgnoreCase));

Console.WriteLine("\n══ dc113 — DESPESAS FINANCEIRAS depois do RESULTADO OPERACIONAL ══\n");

// ── 1. Sem a regra: tudo como era ──────────────────────────────────────────────────────────
var antes = Montar("ccusto-principal", null);
Afirmar(Valor(antes, "Sub-Total -> Despesas Operacionais") == -130m, "sem a regra o Sub-Total soma a 8101", $"{Valor(antes, "Sub-Total -> Despesas Operacionais")}");
Afirmar(Pos(antes, "DESPESAS FINANCEIRAS") < Pos(antes, "Sub-Total -> Despesas Operacionais"), "e a linha fica antes do Sub-Total");

// ── 2. Com a regra, em C. Custo Principal ──────────────────────────────────────────────────
var cc = Montar("ccusto-principal", ["8101"]);
Afirmar(Valor(cc, "Sub-Total -> Despesas Operacionais") == -100m, "o Sub-Total deixa de somar a 8101", $"{Valor(cc, "Sub-Total -> Despesas Operacionais")}");
Afirmar(Valor(cc, "RESULTADO OPERACIONAL") == -100m, "o RESULTADO OPERACIONAL sobe a despesa financeira", $"{Valor(cc, "RESULTADO OPERACIONAL")}");
Afirmar(Valor(cc, "DESPESAS FINANCEIRAS") == -30m, "a linha mantém o valor (não zera)", $"{Valor(cc, "DESPESAS FINANCEIRAS")}");
Afirmar(Valor(cc, "LUCRO LIQUIDO") == Valor(antes, "LUCRO LIQUIDO"), "o LUCRO LIQUIDO não muda", $"{Valor(cc, "LUCRO LIQUIDO")} (sem a regra: {Valor(antes, "LUCRO LIQUIDO")})");

var ro = Pos(cc, "RESULTADO OPERACIONAL");
var ll = Pos(cc, "LUCRO LIQUIDO");
var df = Pos(cc, "DESPESAS FINANCEIRAS");
Afirmar(ro < df && df < ll, "a linha cai entre o RESULTADO OPERACIONAL e o LUCRO LIQUIDO", $"ro={ro} df={df} ll={ll}");
Afirmar(Math.Abs(df - Pos(cc, "RECEITAS FINANCEIRAS")) == 1, "e fica colada na RECEITAS FINANCEIRAS", $"df={df} rf={Pos(cc, "RECEITAS FINANCEIRAS")}");
Afirmar(Valor(cc, "RECEITAS FINANCEIRAS") == 50m, "a 8001 não muda");

var detalhe = cc.Linhas.Single(l => l.Descricao == "DESPESAS FINANCEIRAS").Detalhe;
Afirmar(detalhe is { Bloco: "operacional", Chave: "8101" }, "o duplo clique continua buscando no bloco de antes da mudança",
    $"{detalhe?.Bloco}/{detalhe?.Chave}");

// ── 3. Conta Gerencial: a regra não vale ───────────────────────────────────────────────────
var cg = Montar("conta-gerencial", ["8101"]);
Afirmar(Valor(cg, "Sub-Total -> Despesas Operacionais") == -130m, "Conta Gerencial: nada muda");
Afirmar(Pos(cg, "DESPESAS FINANCEIRAS") < Pos(cg, "Sub-Total -> Despesas Operacionais"), "e a linha fica onde estava");

Console.WriteLine(falhas == 0
    ? $"\n✓ dc113 passou — {n} conferências\n"
    : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
