namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>Uma sugestão de compra da <c>PCSUGESTAOCOMPRAC</c>: o número e a filial.</summary>
public sealed class SugestaoDeCompra
{
    public long NumSugestao { get; init; }

    public string CodFilial { get; init; } = string.Empty;
}

/// <summary>
/// O que a exportação fez (etapa 3, spec 7.3), pelo <c>Tipo</c>. Só <c>exportado</c> gravou; os outros
/// desfizeram tudo.
/// <list type="bullet">
/// <item><c>exportado</c>: as sugestões criadas.</item>
/// <item><c>naoLiberado</c>: a posição lida com o cabeçalho travado.</item>
/// <item><c>jaTemSugestao</c>: as sugestões que já existiam (D17).</item>
/// <item><c>semCadastro</c>: os produtos fora da <c>PCPRODUT</c>.</item>
/// <item><c>itemRepetido</c>: o mesmo produto, preço e filial duas vezes (a chave da <c>PCSUGESTAOCOMPRAI</c>).</item>
/// <item><c>naoEncontrado</c>: o cabeçalho não existe.</item>
/// </list>
/// </summary>
public sealed record ResultadoDaExportacao(
    string Tipo,
    string? Posicao = null,
    IReadOnlyList<SugestaoDeCompra>? Sugestoes = null,
    IReadOnlyList<int>? ProdutosSemCadastro = null)
{
    public const string Exportado = "exportado";
    public const string NaoLiberado = "naoLiberado";
    public const string JaTemSugestao = "jaTemSugestao";
    public const string SemCadastro = "semCadastro";
    public const string ItemRepetido = "itemRepetido";
    public const string NaoEncontrado = "naoEncontrado";
}
