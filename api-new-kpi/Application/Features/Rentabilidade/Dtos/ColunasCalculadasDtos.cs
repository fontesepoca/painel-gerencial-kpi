namespace Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

/// <summary>Uma parte da conta em JSON: <c>{"tipo":"coluna","valor":"LB"}</c>. <c>Tipo</c>: <c>coluna</c>, <c>contagem</c>,
/// <c>numero</c>, <c>operador</c> ou <c>funcao</c> (<see cref="ItemDaConta"/>).</summary>
public sealed record ItemDaContaDto(string Tipo, string Valor)
{
    public static ItemDaContaDto De(ItemDaConta item) => new(item.Tipo.ToString().ToLowerInvariant(), item.Valor);
}

/// <summary>Uma coluna calculada da pessoa.</summary>
/// <param name="Nome">o <c>NOME_CAMPO</c> como está na tabela; vazio se nulo. O que a tela mostra no lugar de "NOVOCAMPO" é dela.</param>
/// <param name="SoNaWeb">a 9815 não a executa, e por isso não a mostra.</param>
/// <param name="Itens">a conta em partes; <c>null</c> quando a web não lê a fórmula, e então vem o <paramref name="TextoOriginal"/>.</param>
public sealed record ColunaCalculadaDto(
    int Codigo, string Nome, bool Ativa, bool SoNaWeb, IReadOnlyList<ItemDaContaDto>? Itens, string? TextoOriginal);

/// <summary>Uma coluna da grade que a conta pode usar.</summary>
/// <param name="PrecisaDeCusto">só a vê quem tem o acesso 15.</param>
public sealed record ColunaDaContaDto(string Chave, string Rotulo, bool PrecisaDeCusto);

/// <summary>Um campo que se pode contar.</summary>
public sealed record ContagemDaContaDto(string Campo, string Rotulo);

/// <summary>A resposta do <c>GET /api/rentabilidade/colunas-calculadas</c>.</summary>
/// <param name="Disponivel">a base guarda colunas calculadas (<c>Bases:&lt;Id&gt;:ColunasCalculadas</c>). Desligada, a tela não mostra
/// o botão, e a API nem consulta a tabela.</param>
public sealed record ColunasCalculadasDto(
    bool Disponivel,
    IReadOnlyList<ColunaCalculadaDto> Calculadas,
    IReadOnlyList<ColunaDaContaDto> Colunas,
    IReadOnlyList<ContagemDaContaDto> Contagens);
