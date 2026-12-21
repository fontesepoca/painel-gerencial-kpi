using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Autenticacao;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

/// <summary>
/// O pedido de apuração como chega da tela. Texto cru: quem o valida e normaliza é
/// <see cref="PedidoRentabilidade.De"/>.
/// </summary>
/// <param name="Filtros">chave da dimensão → texto digitado. Códigos separados por vírgula
/// ("197, 198"); no %ICMS, itens separados por <c>;</c> e decimal com vírgula ou ponto ("12,5; 7").</param>
/// <param name="FornecedorExclusivo">subopção do fornecedor principal; só vale com <c>fornecprinc</c> agrupado.</param>
public sealed record ApuracaoRentabilidadeDto(
    IReadOnlyList<string> Filiais, DateOnly? Inicio, DateOnly? Fim,
    string TipoAnalise,                    // faturamento | venda | so-devolucao | resultado
    IReadOnlyList<string> SituacaoVenda,   // [] | ["faturado"] | ["nao-faturado"] | os dois
    string ClienteEspecial,                // sim | nao | apenas
    bool FCont, bool DeduzirDevolucao, bool Ckt,
    IReadOnlyList<string> TiposCliente,    // [] | ["F"] | ["J"] | ["F","J"]
    IReadOnlyList<int> TiposVenda,         // 1..15; [] = todos
    IReadOnlyList<string> Agrupamentos,    // chaves do catálogo, em qualquer ordem
    IReadOnlyDictionary<string, string> Filtros,
    int LimiteGrafico,
    bool FornecedorExclusivo = false) : IPedidoComFiliais;

/// <summary>
/// Uma coluna do resultado como a tela a lê (ESPECIFICACAO §4.2). <c>Tipo</c> é <c>texto</c> (agrupamento), <c>valor</c>,
/// <c>percentual</c>, <c>quantidade</c> ou <c>dias</c>; <c>Casas</c> são as da grade Delphi.
/// </summary>
public sealed record ColunaDto(string Chave, string Rotulo, string Tipo, int Casas)
{
    public static ColunaDto De(Coluna coluna) =>
        new(coluna.Chave, coluna.Rotulo, coluna.Tipo.ToString().ToLowerInvariant(), coluna.Casas);
}

/// <summary>
/// O pacote <c>resultado</c> da apuração (ESPECIFICACAO §4.2).
/// </summary>
/// <param name="Colunas">as de agrupamento (na ordem fixa da grade) e as métricas que a sessão pode ver. Sem o Rank: a tela o
/// calcula pela ordem atual (tarefa 21).</param>
/// <param name="Linhas">arrays alinhados a <paramref name="Colunas"/> — repetir os nomes em milhares de linhas dobraria o tráfego.
/// Número como número, com a precisão do Oracle (até 28 dígitos); data como texto ISO; nulo como <c>null</c>.</param>
/// <param name="Rodape">um valor por coluna (<see cref="RodapeDaRentabilidade"/>); <c>null</c> nas de agrupamento.</param>
/// <param name="PercentualDespesas">o %Desp que entrou no %LB−%DE; <c>null</c> sem o acesso 17.</param>
/// <param name="EstoqueApuradoEm">a data do estoque; <c>null</c> quando o estoque não entra.</param>
/// <param name="FiltroAplicado">o pedido normalizado (filtros sem repetição, %ICMS com ponto, Exclusivo já resolvido).</param>
public sealed record ResultadoRentabilidadeDto(
    IReadOnlyList<ColunaDto> Colunas,
    IReadOnlyList<object?[]> Linhas,
    IReadOnlyList<object?> Rodape,
    decimal? PercentualDespesas,
    DateOnly? EstoqueApuradoEm,
    ApuracaoRentabilidadeDto FiltroAplicado,
    BaseDto Base);

/// <summary>O que vem no pacote <c>inicio</c>: a base da sessão e o momento, no horário de Brasília.</summary>
public sealed record InicioDaApuracao(BaseDto Base, DateTimeOffset Inicio);

/// <summary>O que vem no pacote <c>aguarde</c>: os segundos desde o <c>inicio</c>.</summary>
public sealed record AguardeDaApuracao(int Segundos);

/// <summary>O que vem no pacote <c>falha</c>: a mensagem para a tela. O detalhe técnico fica no log.</summary>
public sealed record FalhaDaApuracao(string Mensagem);

/// <summary>
/// Um pacote do fluxo NDJSON da apuração (ESPECIFICACAO §4.1): <c>inicio</c>, <c>aguarde</c> a cada 15 s, e <c>resultado</c> ou
/// <c>falha</c> no fim. Em JSON: <c>{"tipo":"aguarde","dados":{"segundos":15}}</c>. Cancelado, o fluxo termina sem nenhum dos dois.
/// </summary>
public sealed record PacoteDaApuracao(string Tipo, object? Dados = null)
{
    public const string TipoInicio = "inicio";
    public const string TipoAguarde = "aguarde";
    public const string TipoResultado = "resultado";
    public const string TipoFalha = "falha";

    public static PacoteDaApuracao Inicio(BaseDto baseDaSessao, DateTimeOffset momento) =>
        new(TipoInicio, new InicioDaApuracao(baseDaSessao, momento));

    public static PacoteDaApuracao Aguarde(int segundos) => new(TipoAguarde, new AguardeDaApuracao(segundos));

    public static PacoteDaApuracao Resultado(ResultadoRentabilidadeDto resultado) => new(TipoResultado, resultado);

    public static PacoteDaApuracao Falha(string mensagem) => new(TipoFalha, new FalhaDaApuracao(mensagem));
}

/// <summary>Uma linha da busca da lupa: o código (como texto, para os códigos com zero à esquerda não mudarem) e o nome.</summary>
public sealed record ItemDeBusca(string Codigo, string Nome);
