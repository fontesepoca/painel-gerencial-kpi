#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc114 — INDENIZACAO DE MERC. VENC. E AVARIA sobe para as despesas operacionais (21/12/2026).
//
// Pedido do Gabriel: a linha deixa de ser informativa depois do LUCRO LIQUIDO e passa a ficar
// antes do Sub-Total -> Despesas Operacionais, somando nele, no RESULTADO OPERACIONAL e no
// LUCRO LIQUIDO. Em C. Custo Principal o cadastro já tinha a 9701 operacional (zerada): a
// pós-operacional some e a de cima recebe o valor. Em Conta Gerencial e Grupo de Contas a
// própria linha 3000165 sobe. É regra da base (Bases:<Id>:Regras:PosOperacionaisAntesDoSubTotal).
// Divergência §25.
//
// Rode da RAIZ do repositório:
//   dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc114_indenizacao_nas_despesas_operacionais.cs -p:BaseOutputPath="$TEMP/dc114/"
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

DespesaDre Despesa(string chave, string flags, decimal valor) => new()
{
    GrupoConta = chave,
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
    MesAno = "07/2026", Mes = "07", Ano = 2026, VlRealizado = valor, QdeReg = 1,
};

const string Indenizacao = "INDENIZACAO DE MERC. VENC. E AVARIA";
const string SubTotal = "Sub-Total -> Despesas Operacionais";

// C. Custo Principal: a 9701 está DUAS vezes no cadastro, uma operacional e zerada, outra
// pós-operacional com os lançamentos. É o que o print de 21/12/2026 mostrava.
var estruturaCc = new List<LinhaEstruturaDre>
{
    Linha(10, "1001", "ADMINISTRATIVO", "SSS"),
    Linha(11, "9701", Indenizacao, "SSS"),
    Linha(20, "-20", SubTotal, "SSS"),
    Linha(30, "-30", "RESULTADO OPERACIONAL", "NSS"),
    Linha(31, "8001", "RECEITAS FINANCEIRAS", "NSS"),
    Linha(40, "-40", "LUCRO LIQUIDO", "NNS"),
    Linha(50, "9701", Indenizacao, "NSS"),
};

// Conta Gerencial e Grupo de Contas: a 3000165 só existe no bloco pós-operacional.
var estruturaConta = new List<LinhaEstruturaDre>
{
    Linha(10, "3000001", "SALARIOS", "SSS"),
    Linha(20, "-20", SubTotal, "SSS"),
    Linha(30, "-30", "RESULTADO OPERACIONAL", "NSS"),
    Linha(31, "8001", "RECEITAS FINANCEIRAS", "NSS"),
    Linha(32, "3000165", Indenizacao, "NSS"),
    Linha(40, "-40", "LUCRO LIQUIDO", "NNS"),
};

ApuracaoDto Montar(List<LinhaEstruturaDre> estrutura, string analise, string operacional, string chave, string[]? sobem)
{
    var despesas = new List<DespesaDre>
    {
        Despesa(operacional, "SSS", -100m),
        Despesa("8001", "NSS", 50m),
        Despesa(chave, "NSS", -20m),
    };
    return MontadorDre.Montar(
        estrutura,
        [new ColunaApuracao("07/2026", "Jul/2026", new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), despesas, null)],
        new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia", analise),
        0,
        [],
        [],
        sobem);
}

IReadOnlyList<LinhaDreDto> Linhas(ApuracaoDto a, string d) =>
    a.Linhas.Where(l => l.Descricao.Equals(d, StringComparison.OrdinalIgnoreCase)).ToList();
decimal Valor(ApuracaoDto a, string d) => Linhas(a, d).Single().Total.Valor;
int Pos(ApuracaoDto a, string d) =>
    a.Linhas.ToList().FindIndex(l => l.Descricao.Equals(d, StringComparison.OrdinalIgnoreCase));

Console.WriteLine("\n══ dc114 — INDENIZACAO nas despesas operacionais ══\n");

// ── 1. Sem a regra: o estado de 14/09 a 21/12 ────────────────────────────────────────────────
Console.WriteLine("Sem a regra (C. Custo Principal)");
var antes = Montar(estruturaCc, "ccusto-principal", "1001", "9701", null);
Afirmar(Linhas(antes, Indenizacao).Count == 2, "a conta aparece duas vezes", $"{Linhas(antes, Indenizacao).Count}");
Afirmar(Linhas(antes, Indenizacao).Count(l => l.NaoSoma) == 1, "uma delas é informativa");
Afirmar(Valor(antes, SubTotal) == -100m, "o Sub-Total não soma a indenização", $"{Valor(antes, SubTotal)}");
Afirmar(Valor(antes, "LUCRO LIQUIDO") == -50m, "nem o LUCRO LIQUIDO", $"{Valor(antes, "LUCRO LIQUIDO")}");

// ── 2. C. Custo Principal: funde na 9701 operacional ───────────────────────────────────────────
Console.WriteLine("\nC. Custo Principal, com a regra");
var cc = Montar(estruturaCc, "ccusto-principal", "1001", "9701", ["9701"]);
var ind = Linhas(cc, Indenizacao);
Afirmar(ind.Count == 1, "a conta aparece uma vez só", $"{ind.Count}");
Afirmar(ind.Count == 1 && ind[0].Total.Valor == -20m, "com o valor dos lançamentos", $"{ind.FirstOrDefault()?.Total.Valor}");
Afirmar(ind.Count == 1 && !ind[0].NaoSoma, "e sem a marca de informativa");
Afirmar(Pos(cc, Indenizacao) < Pos(cc, SubTotal), "antes do Sub-Total", $"ind={Pos(cc, Indenizacao)} sub={Pos(cc, SubTotal)}");
Afirmar(Valor(cc, SubTotal) == -120m, "o Sub-Total passa a somar a indenização", $"{Valor(cc, SubTotal)}");
Afirmar(Valor(cc, "RESULTADO OPERACIONAL") == -120m, "o RESULTADO OPERACIONAL também", $"{Valor(cc, "RESULTADO OPERACIONAL")}");
Afirmar(Valor(cc, "LUCRO LIQUIDO") == -70m, "e o LUCRO LIQUIDO", $"{Valor(cc, "LUCRO LIQUIDO")}");
var detCc = ind.FirstOrDefault()?.Detalhe;
Afirmar(detCc is { Bloco: "pos-operacional", Chave: "9701" }, "o duplo clique busca onde os lançamentos estão",
    $"{detCc?.Bloco}/{detCc?.Chave}");
var sub = cc.Linhas.Single(l => l.Descricao == SubTotal);
Afirmar(sub.Composicao.Any(p => p.Rotulo.Equals(Indenizacao, StringComparison.OrdinalIgnoreCase)),
    "a composição do Sub-Total lista a indenização");

// ── 3. Conta Gerencial e Grupo de Contas: a 3000165 sobe ───────────────────────────────────────
foreach (var analise in new[] { "conta-gerencial", "grupo-contas" })
{
    Console.WriteLine($"\n{analise}, com a regra");
    var a = Montar(estruturaConta, analise, "3000001", "3000165", ["3000165"]);
    var l = Linhas(a, Indenizacao);
    Afirmar(l.Count == 1 && l[0].Total.Valor == -20m && !l[0].NaoSoma, "uma linha, com valor, sem marca",
        $"{l.Count} / {l.FirstOrDefault()?.Total.Valor} / naoSoma={l.FirstOrDefault()?.NaoSoma}");
    Afirmar(Pos(a, Indenizacao) == Pos(a, SubTotal) - 1, "logo antes do Sub-Total", $"ind={Pos(a, Indenizacao)} sub={Pos(a, SubTotal)}");
    Afirmar(Valor(a, SubTotal) == -120m && Valor(a, "LUCRO LIQUIDO") == -70m, "Sub-Total e LUCRO LIQUIDO somam",
        $"{Valor(a, SubTotal)} / {Valor(a, "LUCRO LIQUIDO")}");
    var det = l.FirstOrDefault()?.Detalhe;
    Afirmar(det is { Bloco: "pos-operacional", Chave: "3000165" }, "duplo clique no bloco de antes", $"{det?.Bloco}/{det?.Chave}");
    Afirmar(Valor(a, "LUCRO LIQUIDO") == Valor(cc, "LUCRO LIQUIDO"), "o LUCRO LIQUIDO é o mesmo de C. Custo Principal (a dc34)");
}

// ── 4. A regra da base ─────────────────────────────────────────────────────────────────────────
Console.WriteLine("\nRegrasDaBase");
var regras = new RegrasDaBase
{
    PosOperacionaisAntesDoSubTotal = new() { ["ccusto-principal"] = ["9701"], ["conta-gerencial"] = ["3000165"] },
};
Afirmar(regras.PosOperacionaisAntesDoSubTotalDa("ccusto-principal").SequenceEqual(["9701"]), "devolve a lista da dimensão");
Afirmar(regras.PosOperacionaisAntesDoSubTotalDa("CCUSTO-PRINCIPAL").SequenceEqual(["9701"]), "sem diferenciar maiúscula");
Afirmar(regras.PosOperacionaisAntesDoSubTotalDa("centro-custo").Count == 0, "dimensão sem entrada não sobe nada");
Afirmar(regras.PosOperacionaisAntesDoSubTotalDa(null).Count == 0, "análise nula não sobe nada");

bool Recusa(RegrasDaBase r)
{
    try { r.Validar("Teste"); return false; }
    catch (InvalidOperationException) { return true; }
}
Afirmar(!Recusa(regras), "a configuração da Época é aceita");
Afirmar(Recusa(new RegrasDaBase { PosOperacionaisAntesDoSubTotal = new() { ["ccusto"] = ["9701"] } }), "dimensão desconhecida derruba o boot");
Afirmar(Recusa(new RegrasDaBase { PosOperacionaisAntesDoSubTotal = new() { ["ccusto-principal"] = ["97.01"] } }), "chave que não é só dígito derruba o boot");

Console.WriteLine(falhas == 0
    ? $"\n✓ dc114 passou — {n} conferências\n"
    : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
