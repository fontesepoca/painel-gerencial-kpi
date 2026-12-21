#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt13b — o conteúdo do GET /opcoes (tarefa 13), sem banco: o que as opções montam a partir dos acessos e do cadastro de filiais.
// Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt13b/". Com --json, imprime a resposta de um usuário só com o 21 e o 17.
using System.Text.Json;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

Console.WriteLine("\n══ rt13b — o conteúdo do /opcoes ══\n");

var cadastro = new[]
{
    new FilialDto("7", "7 - MATRIZ", "ÉPOCA", "1", "MATRIZ", "MG", 1),
    new FilialDto("12", "12 - FILIAL 12", "ÉPOCA", "1", "FILIAL", "MG", 2),
    new FilialDto("25", "25 - OUTRA", "OUTRA", "2", "FILIAL", "SP", 3),
};

AcessosDaRentabilidade Acessos(int[] controles, int codUsur = 0, string[]? fornecedores = null, string[]? supervisores = null) =>
    AcessosDaRentabilidade.De(
        [.. controles.Select(c => new AcessoRentabilidade { CodControle = c, Acesso = "S" })],
        4893, codUsur, fornecedores ?? [], supervisores ?? ["9999"], ["7", "12"]);

// ── quem pode tudo ──
var tudo = OpcoesRentabilidadeDto.Montar(Acessos([10, 15, 17, 20, 21, 22, 48]), ["7", "12"], cadastro);
Afirmar(tudo.Filiais.Select(f => f.CodFilial).SequenceEqual(["7", "12"]), "as filiais são as da sessão, cortadas do cadastro (a 25 fica de fora)");
Afirmar(tudo.Filiais[0].Empresa == "ÉPOCA" && tudo.Filiais[0].Unidade == "MATRIZ", "com a empresa e a unidade da janela de filiais");
Afirmar(tudo.TiposVenda.Count == 15 && tudo.TiposVenda[0] is { Codigo: 1, Rotulo: "TV 1" } && tudo.TiposVenda[14] is { Codigo: 15, Rotulo: "TV 15" }, "os 15 tipos de venda, TV 1 a TV 15");
Afirmar(tudo.Acessos is { VeCusto: true, VeDespesas: true, VeEstoque: true, VeCkt: true } && tudo.Acessos.FiltrosTravados.Count == 0, "tudo liberado: nada travado");
Afirmar(tudo.Padroes.TipoAnalise == "faturamento" && tudo.Padroes.ClienteEspecial == "nao" && tudo.Padroes.DeduzirDevolucao
    && tudo.Padroes.TiposCliente.SequenceEqual(["F", "J"]) && tudo.Padroes.TiposVenda.SequenceEqual([1, 3, 5, 6, 8]) && tudo.Padroes.LimiteGrafico == 10,
    "os padrões da 9815: FATURAMENTO, NÃO, SIM, todos os tipos de cliente, TV 1,3,5,6,8 e 10");

// ── o catálogo ──
Afirmar(tudo.Dimensoes.Count == 40 && tudo.Dimensoes.Select(d => d.Posicao).Distinct().Count() == 40, "o catálogo: as 37 dimensões e as 3 subopções, posições únicas");
var rca = tudo.Dimensoes.Single(d => d.Chave == "rca");
Afirmar(rca is { Codigo: 17, Rotulo: "RCA", TemLupa: true, Filtro: "codigos", Pai: null }, "RCA: código, rótulo, lupa e filtro de códigos");
Afirmar(tudo.Dimensoes.Single(d => d.Chave == "cpf").Pai == "rca", "CPF é subopção do RCA");
Afirmar(tudo.Dimensoes.Single(d => d.Chave == "icms").Filtro == "decimal", "o %ICMS filtra por decimal");
Afirmar(!tudo.Dimensoes.Single(d => d.Chave == "filial").TemLupa, "a filial não tem lupa");
Afirmar(tudo.Dimensoes.Where(d => d.TemLupa).Select(d => d.Chave).Order().SequenceEqual(RentabilidadeService.DimensoesComBusca.Order()), "as lupas são as do serviço");
var json = JsonSerializer.Serialize(tudo, new JsonSerializerOptions(JsonSerializerDefaults.Web));
Afirmar(!json.Contains("MV.") && !json.Contains("PROD.") && !json.Contains("ExpressaoDoFiltro", StringComparison.OrdinalIgnoreCase), "nenhuma expressão de SQL no JSON");

// ── quem só tem o 17 e o 21: RCA e fornecedor travados ──
var restrito = OpcoesRentabilidadeDto.Montar(Acessos([17, 21], codUsur: 123, fornecedores: ["197", "198"]), ["7"], cadastro);
Afirmar(restrito.Acessos is { VeCusto: false, VeDespesas: true, VeEstoque: false, VeCkt: false }, "só o 17: só as despesas");
Afirmar(restrito.Acessos.FiltrosTravados.OrderBy(k => k.Key).Select(k => $"{k.Key}={k.Value}").SequenceEqual(["fornecedor=197,198", "rca=123"]),
    "sem o 10 e sem o 22: fornecedor (PCLIB 3) e RCA (codusur) travados; sem o GA, porque o RCA o dispensa");
Afirmar(restrito.Filiais.Count == 1, "uma filial só");

// ── sem o 21: o comprador é a matrícula; o GA com o PCLIB 7 restrito ──
var comprador = OpcoesRentabilidadeDto.Montar(Acessos([10, 22], supervisores: ["31", "32"]), ["7"], cadastro);
Afirmar(comprador.Acessos.FiltrosTravados.OrderBy(k => k.Key).Select(k => $"{k.Key}={k.Value}").SequenceEqual(["comprador=4893", "ga=31,32"]),
    "sem o 21: comprador = matrícula; com o RCA livre e o PCLIB 7 restrito: GA = supervisores");

// ── PCLIB 7 vazio: sem filtro de GA ──
var semSupervisor = OpcoesRentabilidadeDto.Montar(Acessos([10, 21, 22], supervisores: []), ["7"], cadastro);
Afirmar(semSupervisor.Acessos.FiltrosTravados.Count == 0, "PCLIB 7 vazio = campo vazio = sem filtro de GA");

// ── filial da sessão fora do cadastro: entra só com o código ──
var incompleto = OpcoesRentabilidadeDto.Montar(Acessos([10]), ["7", "07", "99"], cadastro);
Afirmar(incompleto.Filiais.Select(f => f.CodFilial).SequenceEqual(["7", "99"]) && incompleto.Filiais[1].Label == "99", "filial sem cadastro entra pelo código, sem duplicar o \"07\"");

if (args.Contains("--json"))
{
    var opcoesDoExemplo = OpcoesRentabilidadeDto.Montar(Acessos([17, 21], codUsur: 123), ["7"], cadastro);
    var enfeitado = new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true };
    Console.WriteLine(JsonSerializer.Serialize(opcoesDoExemplo, enfeitado));
}

Console.WriteLine(falhas == 0 ? "\n✓ rt13b passou\n" : $"\n✗ {falhas} falha(s)\n");
return falhas == 0 ? 0 : 1;
