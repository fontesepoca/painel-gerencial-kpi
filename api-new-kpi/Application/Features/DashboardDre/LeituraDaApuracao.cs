using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// Lê uma <see cref="ApuracaoDto"/> em dois blocos: o <b>0</b> é o período atual e o <b>1</b>, a
/// base da comparação. O valor de um bloco é a soma das células das colunas dele — e não o
/// <c>Total</c> da linha, que mistura os dois.
/// </summary>
public sealed class LeituraDaApuracao
{
    public LeituraDaApuracao(ApuracaoDto apuracao, bool ocultarBaixas)
    {
        Apuracao = apuracao;
        // O que a tela do DRE mostra por padrão: sem as baixas estornadas e as da rotina 737.
        Linhas = ocultarBaixas && apuracao.LinhasSemEstornos is { } sem ? sem : apuracao.Linhas;
    }

    public ApuracaoDto Apuracao { get; }

    public IReadOnlyList<LinhaDreDto> Linhas { get; }

    public bool TemBase => Apuracao.Periodos.Any(p => p.Bloco == 1);

    public IReadOnlyList<PeriodoDto> Periodos(int bloco) =>
        Apuracao.Periodos.Where(p => p.Bloco == bloco).ToList();

    public decimal Soma(LinhaDreDto linha, int bloco)
    {
        var chaves = Periodos(bloco).Select(p => p.MesAno).ToHashSet(StringComparer.Ordinal);
        return linha.Valores.Where(v => chaves.Contains(v.MesAno)).Sum(v => v.Valor);
    }

    public LinhaDreDto? PorPapel(string papel) =>
        Linhas.FirstOrDefault(l => string.Equals(l.Papel, papel, StringComparison.Ordinal));

    public decimal Valor(string papel, int bloco) =>
        PorPapel(papel) is { } linha ? Soma(linha, bloco) : 0m;
}
