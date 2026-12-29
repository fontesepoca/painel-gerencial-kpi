using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

namespace Epoca.Kpi.Api.Domain.Interfaces;

/// <summary>
/// Acesso a dados da Rentabilidade (rotina 9815, sub-aba 2.3). Somente leitura, na base da sessão. Cada consulta abre a própria
/// conexão do pool. O SQL da apuração e o do %Desp chegam prontos — montados e com as regras da base aplicadas — e entram sem
/// bind (decisão 1 do plano); as consultas próprias deste repositório usam bind posicional.
/// </summary>
public interface IRentabilidadeRepository
{
    /// <summary>Os controles da 9815 do usuário (<c>PCCONTROI</c>, <c>codrotina = 9815</c>), com <c>NVL(acesso,'N')</c>.</summary>
    Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken cancellationToken);

    /// <summary>
    /// Os códigos do <c>PCLIB</c> do usuário numa tabela: <c>3</c>, os fornecedores (UBase.pas:15050); <c>7</c>, os supervisores,
    /// só os que existem no <c>PCSUPERV</c> (UBase.pas:15768-15769, 15793-15794). Outra tabela é erro de programação.
    /// </summary>
    Task<IReadOnlyList<string>> ObterLiberadosAsync(int matricula, int codTabela, CancellationToken cancellationToken);

    /// <summary>O código de RCA do usuário, <c>nvl(PCEMPR.CODUSUR,0)</c> (UBase.pas:26310); <c>null</c> se a matrícula não está no PCEMPR.</summary>
    Task<int?> ObterCodUsurAsync(int matricula, CancellationToken cancellationToken);

    /// <summary>Os fornecedores principais da <c>tab_ger_fornec_exclusivo</c> nas filiais do pedido (o Exclusivo; UBase.pas:20264-20310).</summary>
    Task<IReadOnlyList<string>> ObterFornecedoresExclusivosAsync(IReadOnlyList<string> filiais, CancellationToken cancellationToken);

    /// <summary>O %Desp (<see cref="PercentualDeDespesas"/>); <c>null</c> quando a consulta volta sem linha ou com NULL.</summary>
    Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken cancellationToken);

    /// <summary>
    /// Roda a apuração e entrega cada linha assim que o banco a manda, com uma célula por coluna de <paramref name="colunas"/>, lida pelo
    /// NOME da coluna — o SQL projeta mais do que a sessão pode ver (o CMV sem o acesso 15), e o que não está nas colunas não sai. A
    /// conexão fica aberta até a última linha, ou até quem lê parar.
    /// </summary>
    IAsyncEnumerable<object?[]> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken cancellationToken);

    /// <summary>
    /// A lupa de uma dimensão: até 50 itens com o código igual ao termo ou o nome contendo o termo, já restritos pelos acessos
    /// 10, 21 e 22. Dimensão sem lupa devolve lista vazia.
    /// </summary>
    Task<IReadOnlyList<ItemDeBusca>> BuscarAsync(string dimensao, string termo, AcessosDaRentabilidade acessos, CancellationToken cancellationToken);
}
