#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc115 — INDENIZACAO DE MERC. VENC. E AVARIA fica logo abaixo da COMPRAS - RAT (22/12/2026).
//
// Pedido do Gabriel: em C. Custo Principal a linha 9701 sai do fim das despesas operacionais e
// fica SEMPRE logo abaixo da 1101 (COMPRAS - RAT). É regra da base
// (Bases:<Id>:Regras:LinhasLogoAbaixoDe) e só muda a ORDEM: nenhum valor muda. Divergência §26.
//
// Rode da RAIZ do repositório:
//   dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc115_indenizacao_logo_abaixo_de_compras.cs -p:BaseOutputPath="$TEMP/dc115/"
//
// Não toca no banco: a estrutura e as despesas são montadas à mão. O lado da tela (a ordem que
// a pessoa arrastou e salvou) é a dc116.

using System.Text.Json;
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
const string Compras = "COMPRAS - RAT";
const string SubTotal = "Sub-Total -> Despesas Operacionais";

// A 1101 está nos DOIS blocos no cadastro, como a 9701. Só a operacional serve de âncora.
List<LinhaEstruturaDre> Estrutura(bool comCompras = true)
{
    var linhas = new List<LinhaEstruturaDre>
    {
        Linha(10, "1001", "ADMINISTRATIVO", "SSS"),
        Linha(11, "1101", Compras, "SSS"),
        Linha(12, "1201", "CONTABILIDADE - RAT", "SSS"),
        Linha(13, "2801", "TRANSPORTE T - (28)", "SSS"),
        Linha(14, "9701", Indenizacao, "SSS"),
        Linha(20, "-20", SubTotal, "SSS"),
        Linha(30, "-30", "RESULTADO OPERACIONAL", "NSS"),
        Linha(31, "8001", "RECEITAS FINANCEIRAS", "NSS"),
        Linha(32, "1101", Compras, "NSS"),
        Linha(33, "9701", Indenizacao, "NSS"),
        Linha(40, "-40", "LUCRO LIQUIDO", "NNS"),
    };
    if (!comCompras) linhas.RemoveAll(l => l.CodGruConta == "1101" && l.AntesRo == "S");
    return linhas;
}

ApuracaoDto Montar(List<LinhaEstruturaDre> estrutura, Dictionary<string, string>? logoAbaixo) =>
    MontadorDre.Montar(
        estrutura,
        [new ColunaApuracao("07/2026", "Jul/2026", new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31),
            [
                Despesa("1001", "SSS", -100m), Despesa("1101", "SSS", -30m), Despesa("1201", "SSS", -7m),
                Despesa("2801", "SSS", -3m), Despesa("8001", "NSS", 50m), Despesa("9701", "NSS", -20m),
            ], null)],
        new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia", "ccusto-principal"),
        0, [], [], ["9701"], logoAbaixo);

string[] Ordem(ApuracaoDto a) => a.Linhas.Select(l => l.ChaveOrdem).ToArray();

Console.WriteLine("\n══ dc115 — INDENIZACAO logo abaixo da COMPRAS - RAT ══\n");

var sem = Montar(Estrutura(), null);
var com = Montar(Estrutura(), new() { ["9701"] = "1101" });

Console.WriteLine("A posição");
Afirmar(Array.IndexOf(Ordem(sem), "9701|SSS") == Array.IndexOf(Ordem(sem), "-20|SSS") - 1,
    "sem a regra, a linha fica no fim das operacionais", string.Join(" ", Ordem(sem)));
var ordem = Ordem(com);
var iCompras = Array.IndexOf(ordem, "1101|SSS");
Afirmar(iCompras >= 0 && ordem[iCompras + 1] == "9701|SSS", "com a regra, logo abaixo da COMPRAS - RAT", string.Join(" ", ordem));
Afirmar(ordem[iCompras + 2] == "1201|SSS" && ordem[iCompras + 3] == "2801|SSS",
    "as outras - RAT e as TRANSPORTE T seguem na ordem de antes");
Afirmar(ordem.Where(c => c != "9701|SSS").SequenceEqual(Ordem(sem).Where(c => c != "9701|SSS")),
    "nenhuma outra linha saiu do lugar");
Afirmar(com.Linhas.Count(l => l.Chave == "9701") == 1, "a linha continua uma só");

Console.WriteLine("\nNenhum valor muda");
foreach (var l in sem.Linhas)
{
    var m = com.Linhas.Single(x => x.ChaveOrdem == l.ChaveOrdem);
    Afirmar(m.Total.Valor == l.Total.Valor && m.NaoSoma == l.NaoSoma, $"{l.Descricao} ({l.ChaveOrdem})", $"{m.Total.Valor}");
}
var sub = com.Linhas.Single(l => l.Descricao == SubTotal);
Afirmar(sub.Total.Valor == -160m, "o Sub-Total segue somando a indenização", $"{sub.Total.Valor}");
Afirmar(sub.Composicao.Any(p => p.ChaveOrdem == "9701|SSS"), "e segue listando-a na composição");

Console.WriteLine("\nO que a tela recebe");
Afirmar(com.Linhas.Single(l => l.ChaveOrdem == "9701|SSS").LogoAbaixoDe == "1101|SSS",
    "a linha diz abaixo de quem ela fica");
Afirmar(com.Linhas.Count(l => l.LogoAbaixoDe is not null) == 1, "e só ela");
Afirmar(sem.Linhas.All(l => l.LogoAbaixoDe is null), "sem a regra, nenhuma linha é presa");

Console.WriteLine("\nSem a COMPRAS - RAT nas operacionais");
var orfa = Montar(Estrutura(comCompras: false), new() { ["9701"] = "1101" });
Afirmar(Array.IndexOf(Ordem(orfa), "9701|SSS") == Array.IndexOf(Ordem(orfa), "-20|SSS") - 1,
    "a linha não atravessa o Sub-Total atrás da outra 1101", string.Join(" ", Ordem(orfa)));
Afirmar(orfa.Linhas.All(l => l.LogoAbaixoDe is null), "e não fica presa a ninguém");

Console.WriteLine("\nRegrasDaBase");
var regras = new RegrasDaBase { LinhasLogoAbaixoDe = new() { ["ccusto-principal"] = new() { ["9701"] = "1101" } } };
Afirmar(regras.LinhasLogoAbaixoDa("CCUSTO-PRINCIPAL").GetValueOrDefault("9701") == "1101", "devolve o par da dimensão, sem diferenciar maiúscula");
Afirmar(regras.LinhasLogoAbaixoDa("conta-gerencial").Count == 0, "dimensão sem entrada não prende nada");
Afirmar(regras.LinhasLogoAbaixoDa(null).Count == 0, "análise nula não prende nada");

bool Recusa(string dimensao, string linha, string ancora)
{
    try
    {
        new RegrasDaBase { LinhasLogoAbaixoDe = new() { [dimensao] = new() { [linha] = ancora } } }.Validar("Teste");
        return false;
    }
    catch (InvalidOperationException) { return true; }
}
Afirmar(!Recusa("ccusto-principal", "9701", "1101"), "a configuração da Época é aceita");
Afirmar(Recusa("ccusto", "9701", "1101"), "dimensão desconhecida derruba o boot");
Afirmar(Recusa("ccusto-principal", "97.01", "1101"), "linha que não é só dígito derruba o boot");
Afirmar(Recusa("ccusto-principal", "9701", ""), "âncora vazia derruba o boot");
Afirmar(Recusa("ccusto-principal", "9701", "9701"), "linha presa a ela mesma derruba o boot");

using var json = JsonDocument.Parse(File.ReadAllText("api-new-kpi/appsettings.json"),
    new JsonDocumentOptions { CommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true });
JsonElement Regra(string b) => json.RootElement.GetProperty("Bases").GetProperty(b).GetProperty("Regras").GetProperty("LinhasLogoAbaixoDe");
Afirmar(Regra("Epoca").GetProperty("ccusto-principal").GetProperty("9701").GetString() == "1101", "appsettings: Época com 9701 → 1101");
Afirmar(!Regra("MinasRural").EnumerateObject().Any(), "appsettings: Minas Rural sem nenhuma");

Console.WriteLine(falhas == 0 ? $"\n✓ dc115 passou — {n} conferências\n" : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
