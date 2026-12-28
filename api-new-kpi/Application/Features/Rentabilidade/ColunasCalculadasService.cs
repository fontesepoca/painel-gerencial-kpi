using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// As colunas calculadas de quem está logado (ESPECIFICACAO_COLUNAS_CALCULADAS): lê da <c>TAB_GER_FORMULA</c>, a mesma tabela da 9815,
/// para quem já tem coluna lá continuar com ela aqui.
/// </summary>
public sealed class ColunasCalculadasService
{
    private readonly IColunasCalculadasRepository _repositorio;
    private readonly IBaseAtual _baseAtual;

    public ColunasCalculadasService(IColunasCalculadasRepository repositorio, IBaseAtual baseAtual)
    {
        _repositorio = repositorio;
        _baseAtual = baseAtual;
    }

    /// <summary>As colunas da pessoa e o que uma conta pode usar. Base sem a tabela: nada, e sem consultar.</summary>
    public async Task<ColunasCalculadasDto> ListarAsync(int matricula, CancellationToken cancellationToken = default)
    {
        if (!_baseAtual.Base.ColunasCalculadas) return new ColunasCalculadasDto(false, [], [], []);

        var gravadas = await _repositorio.ListarAsync(matricula, cancellationToken);
        return new ColunasCalculadasDto(
            true,
            [.. gravadas.Select(ComoDto)],
            [.. CatalogoDaConta.Colunas.Select(c => new ColunaDaContaDto(c.Chave, c.Rotulo, c.Acesso == 15))],
            [.. CatalogoDaConta.Contagens.Select(c => new ContagemDaContaDto(c.Campo, c.Rotulo))]);
    }

    private static ColunaCalculadaDto ComoDto(FormulaGravada gravada)
    {
        var conta = ContaDaColuna.DoTexto(gravada.Formula);
        return new ColunaCalculadaDto(
            gravada.CodFormula,
            gravada.NomeCampo?.Trim() ?? "",
            gravada.Ativo == "S",
            gravada.CodRotina == FormulaGravada.RotinaSoDaWeb,
            conta is null ? null : [.. conta.Itens.Select(ItemDaContaDto.De)],
            conta is null ? gravada.Formula?.Trim() ?? "" : null);
    }
}
