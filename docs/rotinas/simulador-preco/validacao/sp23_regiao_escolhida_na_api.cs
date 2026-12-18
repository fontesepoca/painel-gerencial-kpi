#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// sp23 — a região escolhida pelo comprador, na API, sem banco (30/11/2026).
// Regras de docs/superpowers/specs/2026-11-30-simulador-escolher-regiao-design.md (seção "API"):
// o repositório é falso, com os vínculos de uma matrícula na TAB_REG_PR_FILIAL já com o nome e a
// situação da PCREGIAO (LEFT JOIN). Confere:
//   - nula → a do vínculo da filial, como hoje;
//   - uma região ativa do cadastro, de OUTRA filial → usada (vai ao SQL e volta na resposta);
//   - fora do cadastro, ou inativa (que não seja a do vínculo da filial) → recusa;
//   - a do vínculo da filial, mesmo inativa → usada;
//   - zero ou negativa → "Região inválida.", sem ir ao banco;
//   - sem vínculo na filial / mais de uma região na filial → as recusas de hoje;
//   - o "ativa" da lista de vínculos: só STATUS 'A' (com ou sem espaços).
//
// Rode da RAIZ do repositório:
//   dotnet run docs/rotinas/simulador-preco/validacao/sp23_regiao_escolhida_na_api.cs -p:BaseOutputPath="$TEMP/sp23/"

using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

var falhas = 0;
void Conferir(string afirmacao, bool condicao)
{
    Console.WriteLine($"  {(condicao ? "ok   " : "FALHA")} {afirmacao}");
    if (!condicao) falhas++;
}

const int Matricula = 5476;

static VinculoDeRegiao V(string filial, decimal regiao, string? nome, string? status) =>
    new() { CodFilial = filial, NumRegiao = regiao, NomeRegiao = nome, StatusRegiao = status };

// O cadastro da matrícula: a região 1 em duas filiais, a 3 ativa, a 33 inativa (vínculo da 25),
// a 40 sem linha na PCREGIAO (o LEFT JOIN traz nulos) e a 50 com espaços no STATUS.
VinculoDeRegiao[] Cadastro() =>
[
    V("7", 1, "MINAS GERAIS", "A"),
    V("12", 1, "MINAS GERAIS", "A"),
    V("24", 3, "RIO DE JANEIRO", "A"),
    V("25", 33, "BAHIA", "I"),
    V("34", 40, null, null),
    V("27", 50, "ESPIRITO SANTO", " A "),
];

(SimuladorPrecoService Servico, RepositorioFalso Repo) Montar(params VinculoDeRegiao[] vinculos)
{
    var repo = new RepositorioFalso(vinculos.Length == 0 ? Cadastro() : vinculos);
    return (new SimuladorPrecoService(repo), repo);
}

// Fornecedor obrigatório desde 01/12/2026: todo pedido válido leva um.
int[] Fornecedor = [815];
// Várias filiais desde 01/12/2026: a sp23 continua com UMA (sp27 cobre as várias).
SimuladorPrecoFiltroDto F(string filial, int? regiao) => new([filial], Fornecedor, NumRegiao: regiao);

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("A — sem região no pedido: a do vínculo da filial, como hoje");
{
    var (s, repo) = Montar();
    var r = await s.ConsultarAsync(F("7", null), Matricula);
    Conferir("Ok", r.Sucesso);
    Conferir("o SQL recebeu a região 1 (vínculo da filial 7)", repo.RegioesConsultadas.SequenceEqual([1]));
    Conferir("a resposta devolve a região 1", r.Valor?.Regioes.Single().NumRegiao == 1);

    var (s2, repo2) = Montar();
    var r2 = await s2.ConsultarAsync(new SimuladorPrecoFiltroDto(["12"], Fornecedor), Matricula);
    Conferir("o pedido de antes (sem o campo) continua valendo", r2.Sucesso && r2.Valor!.Regioes.Single().NumRegiao == 1 && repo2.RegioesConsultadas.SequenceEqual([1]));
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("B — uma região ativa do cadastro, de outra filial: usada");
{
    var (s, repo) = Montar();
    var r = await s.ConsultarAsync(F("7", 3), Matricula);
    Conferir("Ok", r.Sucesso);
    Conferir("o SQL recebeu a região 3, na filial 7", repo.RegioesConsultadas.SequenceEqual([3]) && repo.FiliaisConsultadas.SequenceEqual(["7"]));
    Conferir("a resposta devolve a região 3", r.Valor?.Regioes.Single().NumRegiao == 3);

    var (s2, repo2) = Montar();
    var r2 = await s2.ConsultarAsync(F("7", 50), Matricula);
    Conferir("STATUS \" A \" (com espaços) é ativa: região 50 usada",
        r2.Sucesso && r2.Valor!.Regioes.Single().NumRegiao == 50 && repo2.RegioesConsultadas.SequenceEqual([50]));

    var (s3, repo3) = Montar();
    var r3 = await s3.ConsultarAsync(F("07", 1), Matricula);
    Conferir("a própria região do vínculo, informada (filial \"07\"): usada",
        r3.Sucesso && r3.Valor!.Regioes.Single().NumRegiao == 1 && repo3.RegioesConsultadas.SequenceEqual([1]));
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("C — fora do cadastro ou inativa: recusa, sem a consulta pesada");
{
    var (s, repo) = Montar();
    var fora = await s.ConsultarAsync(F("7", 99), Matricula);
    Conferir("região 99 (fora do cadastro) recusada",
        fora.Falha && fora.TipoErro == ResultErrorType.Validacao && fora.Erro == "A região 99 não está ativa no seu cadastro.");

    var inativa = await s.ConsultarAsync(F("7", 33), Matricula);
    Conferir("região 33 (inativa, vínculo de outra filial) recusada",
        inativa.Falha && inativa.TipoErro == ResultErrorType.Validacao && inativa.Erro == "A região 33 não está ativa no seu cadastro.");

    var semPcregiao = await s.ConsultarAsync(F("7", 40), Matricula);
    Conferir("região 40 (sem linha na PCREGIAO: STATUS nulo) recusada",
        semPcregiao.Falha && semPcregiao.Erro == "A região 40 não está ativa no seu cadastro.");

    Conferir("nenhuma recusa foi à consulta pesada", repo.RegioesConsultadas.Count == 0);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("D — a do vínculo da filial, mesmo inativa: usada");
{
    var (s, repo) = Montar();
    var nula = await s.ConsultarAsync(F("25", null), Matricula);
    Conferir("filial 25 sem região no pedido: a 33 (inativa) é usada", nula.Sucesso && nula.Valor!.Regioes.Single().NumRegiao == 33);
    var informada = await s.ConsultarAsync(F("25", 33), Matricula);
    Conferir("filial 25 com a 33 informada: usada", informada.Sucesso && informada.Valor!.Regioes.Single().NumRegiao == 33);
    Conferir("o SQL recebeu a 33 nas duas", repo.RegioesConsultadas.SequenceEqual([33, 33]));

    var outra = await s.ConsultarAsync(F("25", 1), Matricula);
    Conferir("filial 25 com a 1 (ativa no cadastro): usada", outra.Sucesso && outra.Valor!.Regioes.Single().NumRegiao == 1);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("E — zero ou negativa: \"Região inválida.\", sem ir ao banco");
{
    foreach (var regiao in new[] { 0, -1 })
    {
        var (s, repo) = Montar();
        var r = await s.ConsultarAsync(F("7", regiao), Matricula);
        Conferir($"região {regiao} recusada",
            r.Falha && r.TipoErro == ResultErrorType.Validacao && r.Erro == "Região inválida.");
        Conferir($"região {regiao}: nem os vínculos foram lidos", repo.LeiturasDeVinculos == 0 && repo.RegioesConsultadas.Count == 0);
    }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("F — as recusas de hoje continuam");
{
    var (s, repo) = Montar();
    var semVinculo = await s.ConsultarAsync(F("99", 1), Matricula);
    Conferir("filial 99 sem vínculo, mesmo com a região 1 (ativa) informada: a mensagem de hoje",
        semVinculo.Falha && semVinculo.TipoErro == ResultErrorType.Validacao
        && semVinculo.Erro == "Você não tem região vinculada na filial 99. O vínculo é feito na TAB_REG_PR_FILIAL.");

    var (s2, repo2) = Montar(V("7", 1, "MINAS GERAIS", "A"), V("7", 3, "RIO DE JANEIRO", "A"));
    var duas = await s2.ConsultarAsync(F("7", 3), Matricula);
    Conferir("duas regiões na filial 7: recusa como hoje, mesmo escolhendo uma delas",
        duas.Falha && duas.Erro!.StartsWith("Mais de uma região vinculada na filial 7 (1, 3)."));
    Conferir("nenhuma foi à consulta pesada", repo.RegioesConsultadas.Count == 0 && repo2.RegioesConsultadas.Count == 0);

    var (s3, repo3) = Montar();
    var paginaRuim = await s3.ConsultarAsync(new SimuladorPrecoFiltroDto(["7"], Fornecedor, Pagina: 0, NumRegiao: 3), Matricula);
    Conferir("página inválida recusada antes da região (sem ler os vínculos)",
        paginaRuim.Erro == "Página inválida." && repo3.LeiturasDeVinculos == 0);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("F2 — fornecedor obrigatório (Gabriel, 01/12/2026)");
{
    var (s, repo) = Montar();
    var nulo = await s.ConsultarAsync(new SimuladorPrecoFiltroDto(["7"], null), Matricula);
    var vazio = await s.ConsultarAsync(new SimuladorPrecoFiltroDto(["7"], []), Matricula);
    Conferir("sem fornecedor (nulo) recusado",
        nulo.Falha && nulo.TipoErro == ResultErrorType.Validacao && nulo.Erro == "Escolha ao menos um fornecedor.");
    Conferir("lista vazia recusada (não é mais \"todos\")",
        vazio.Falha && vazio.Erro == "Escolha ao menos um fornecedor.");
    Conferir("nenhuma foi ao banco", repo.RegioesConsultadas.Count == 0 && repo.LeiturasDeVinculos == 0);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("G — a lista de vínculos: nome e \"ativa\"");
{
    var (s, _) = Montar();
    var r = await s.ObterVinculosAsync(Matricula);
    Conferir("Ok, uma linha por vínculo", r.Sucesso && r.Valor!.Count == 6);
    var porFilial = r.Valor!.ToDictionary(v => v.CodFilial);
    Conferir("\"A\" é ativa", porFilial["7"].Ativa && porFilial["7"].NomeRegiao == "MINAS GERAIS");
    Conferir("\" A \" é ativa", porFilial["27"].Ativa);
    Conferir("\"I\" não é ativa", !porFilial["25"].Ativa && porFilial["25"].NomeRegiao == "BAHIA");
    Conferir("nulo (sem PCREGIAO) não é ativa, nome nulo", !porFilial["34"].Ativa && porFilial["34"].NomeRegiao is null);
    Conferir("ordem pelo código da filial como número",
        r.Valor!.Select(v => v.CodFilial).SequenceEqual(["7", "12", "24", "25", "27", "34"]));

    var (s2, _) = Montar(V(" 8 ", 5, "  SAO PAULO  ", "a"));
    var r2 = await s2.ObterVinculosAsync(Matricula);
    var unico = r2.Valor!.Single();
    Conferir("filial e nome sem espaços", unico.CodFilial == "8" && unico.NomeRegiao == "SAO PAULO");
    Conferir("\"a\" minúsculo não é 'A' (a PCREGIAO grava maiúsculo)", !unico.Ativa);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("H — o SQL dos vínculos");
{
    var sql = SimuladorPrecoQueries.VinculosDeRegiao;
    Conferir("LEFT JOIN PCREGIAO pela região", sql.Contains("LEFT JOIN PCREGIAO R ON R.NUMREGIAO = V.NUMREGIAO"));
    Conferir("traz nome e situação", sql.Contains("R.REGIAO AS NOMEREGIAO") && sql.Contains("R.STATUS AS STATUSREGIAO"));
    Conferir("um bind só, :matricula", sql.Count(c => c == ':') == 1 && sql.Contains(":matricula"));
    Conferir("NÃO filtra por PCREGIAO.CODFILIAL nem por STATUS (quem decide é o serviço)",
        !sql.Contains("R.CODFILIAL") && !sql.Contains("STATUS ="));
}

Console.WriteLine();
Console.WriteLine(falhas == 0 ? "sp23 (API): todas as conferências passaram." : $"sp23 (API): {falhas} FALHA(S).");
return falhas == 0 ? 0 : 1;

// ─────────────────────────────────────────────────────────────────────────────────────────────

/// <summary>Os vínculos fixos; anota cada leitura e cada consulta pesada (filial e região).</summary>
sealed class RepositorioFalso(IReadOnlyList<VinculoDeRegiao> vinculos) : ISimuladorPrecoRepository
{
    public int LeiturasDeVinculos { get; private set; }
    public List<int> RegioesConsultadas { get; } = [];
    public List<string> FiliaisConsultadas { get; } = [];

    public Task<IReadOnlyList<VinculoDeRegiao>> ObterVinculosDeRegiaoAsync(int matricula, CancellationToken cancellationToken = default)
    {
        LeiturasDeVinculos++;
        return Task.FromResult(vinculos);
    }

    public Task<(IReadOnlyList<ProdutoSimulado> Itens, int TotalProdutos, int TotalLinhas)> ConsultarPaginaAsync(
        IReadOnlyList<FilialRegiao> pares, bool incluirForaDeLinha, IReadOnlyList<int>? fornecedores, int matricula, int pagina, int produtosPorPagina,
        string? busca, IReadOnlyList<string>? classes, IReadOnlyList<string>? codigos, bool tresEntradas = false, CancellationToken cancellationToken = default)
    {
        foreach (var par in pares)
        {
            FiliaisConsultadas.Add(par.CodFilial);
            RegioesConsultadas.Add(par.NumRegiao);
        }

        return Task.FromResult<(IReadOnlyList<ProdutoSimulado>, int, int)>(([], 0, 0));
    }

    public Task<IReadOnlyList<MunicipioDaFilial>> ObterMunicipioDaFilialAsync(string codFilial, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp23 não usa.");

    public Task<IReadOnlyList<ExtraDoRelatorio>> ObterExtrasDoRelatorioAsync(
        IReadOnlyList<FilialRegiao> pares, IReadOnlyList<int> fornecedores, IReadOnlyList<decimal> produtos, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp23 não usa.");

    public Task<ResumoLido> ObterResumoDoFornecedorAsync(
        int codFornec, IReadOnlyList<FilialRegiao> pares, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp23 não usa.");

    public Task<IReadOnlyList<FornecedorDoRelatorio>> ObterFornecedoresDoRelatorioAsync(
        IReadOnlyList<int> fornecedores, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp23 não usa.");

    public Task<(IReadOnlyList<ParteDoTermo> Filiais, IReadOnlyList<ParteDoTermo> Fornecedores)> ObterPartesDoTermoAsync(
        IReadOnlyList<string> filiais, IReadOnlyList<int> fornecedores, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp23 não usa.");
}
