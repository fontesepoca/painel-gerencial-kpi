using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

/// <summary>
/// O pedido de apuração como chega da tela. Texto cru: quem o valida e normaliza é
/// <see cref="PedidoRentabilidade.De"/>.
/// </summary>
/// <param name="Filtros">chave da dimensão → texto digitado. Códigos separados por vírgula
/// ("197, 198"); no %ICMS, itens separados por <c>;</c> e decimal com vírgula ou ponto ("12,5; 7").</param>
/// <param name="FornecedorExclusivo">subopção do fornecedor principal; só vale com <c>fornecprinc</c> agrupado.</param>
/// <param name="Comparacao">o segundo período do comparativo (ESPECIFICACAO_COMPARATIVO §4.2); <c>null</c> = a apuração normal.</param>
/// <param name="Contagens">os campos que as colunas calculadas da pessoa contam (<c>CODCLI</c>, <c>CODPROD</c>…); cada um vira uma coluna
/// <c>CONT_…</c> do resultado. <c>null</c> ou vazio = nenhum.</param>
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
    bool FornecedorExclusivo = false,
    PeriodoDto? Comparacao = null,
    IReadOnlyList<string>? Contagens = null) : IPedidoComFiliais;

/// <summary>Um intervalo de datas como chega da tela, ainda sem validar.</summary>
public sealed record PeriodoDto(DateOnly? Inicio, DateOnly? Fim);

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
/// O que vem no pacote <c>cabecalho</c>: tudo o que se sabe quando a primeira linha chega do banco (ESPECIFICACAO_MUITAS_LINHAS §4.2).
/// </summary>
/// <param name="Colunas">as de agrupamento (na ordem fixa da grade) e as métricas que a sessão pode ver. Sem o Rank: a tela o
/// calcula pela ordem atual (tarefa 21).</param>
/// <param name="PercentualDespesas">o %Desp que entrou no %LB−%DE; <c>null</c> sem o acesso 17.</param>
/// <param name="EstoqueApuradoEm">a data do estoque; <c>null</c> quando o estoque não entra.</param>
/// <param name="FiltroAplicado">o pedido normalizado (filtros sem repetição, %ICMS com ponto, Exclusivo já resolvido).</param>
/// <param name="Total">quantas linhas virão; <c>null</c> = só se sabe no <c>fim</c>.</param>
/// <param name="Comparacao">o segundo período; <c>null</c> na apuração normal. Com ele, os outros campos são os do período principal.</param>
public sealed record CabecalhoDaApuracao(
    IReadOnlyList<ColunaDto> Colunas,
    decimal? PercentualDespesas,
    DateOnly? EstoqueApuradoEm,
    ApuracaoRentabilidadeDto FiltroAplicado,
    BaseDto Base,
    int? Total = null,
    CabecalhoDoComparado? Comparacao = null);

/// <summary>O segundo período do comparativo, no <c>cabecalho</c>: o %Desp e a data do estoque dele.</summary>
public sealed record CabecalhoDoComparado(decimal? PercentualDespesas, DateOnly? EstoqueApuradoEm);

/// <summary>O que vem no pacote <c>linhas</c>: um bloco delas, na ordem do banco.</summary>
/// <param name="Linhas">arrays alinhados às colunas do <c>cabecalho</c> — repetir os nomes em milhares de linhas dobraria o tráfego.
/// Número como número, com a precisão do Oracle (até 28 dígitos); data como texto ISO; nulo como <c>null</c>. No comparativo, as que só
/// existem no outro período vêm no fim, com zero nas métricas.</param>
/// <param name="Comparado">as métricas do segundo período, uma por linha e na mesma ordem (ESPECIFICACAO_COMPARATIVO §4.3); <c>null</c> na
/// apuração normal.</param>
public sealed record LinhasDaApuracao(IReadOnlyList<object?[]> Linhas, IReadOnlyList<LinhaPronta>? Comparado = null);

/// <summary>O que vem no pacote <c>fim</c>: sem ele, ou com outra quantidade, a tela joga fora o que chegou.</summary>
/// <param name="Quantidade">quantas linhas foram mandadas.</param>
/// <param name="Rodape">um valor por coluna (<see cref="RodapeDaRentabilidade"/>); <c>null</c> nas de agrupamento.</param>
/// <param name="RodapeDoComparado">o do segundo período, só com as métricas; <c>null</c> na apuração normal.</param>
public sealed record FimDaApuracao(int Quantidade, IReadOnlyList<object?> Rodape, IReadOnlyList<object?>? RodapeDoComparado = null);

/// <summary>O que vem no pacote <c>inicio</c>: a base da sessão e o momento, no horário de Brasília.</summary>
public sealed record InicioDaApuracao(BaseDto Base, DateTimeOffset Inicio);

/// <summary>O que vem no pacote <c>aguarde</c>: os segundos desde o <c>inicio</c>.</summary>
public sealed record AguardeDaApuracao(int Segundos);

/// <summary>O que vem no pacote <c>falha</c>: a mensagem para a tela. O detalhe técnico fica no log.</summary>
public sealed record FalhaDaApuracao(string Mensagem);

/// <summary>
/// Um pacote do fluxo NDJSON da apuração (ESPECIFICACAO_MUITAS_LINHAS §4.2): <c>inicio</c>; <c>cabecalho</c>; <c>linhas</c>, tantas vezes
/// quantos forem os blocos; e <c>fim</c>. O <c>aguarde</c> sai quando 15 s passam sem outro pacote, e a <c>falha</c>, em qualquer ponto,
/// encerra. Em JSON: <c>{"tipo":"aguarde","dados":{"segundos":15}}</c>. Cancelado, o fluxo termina sem <c>fim</c> nem <c>falha</c>.
/// </summary>
public sealed record PacoteDaApuracao(string Tipo, object? Dados = null)
{
    public const string TipoInicio = "inicio";
    public const string TipoAguarde = "aguarde";
    public const string TipoCabecalho = "cabecalho";
    public const string TipoLinhas = "linhas";
    public const string TipoFim = "fim";
    public const string TipoFalha = "falha";

    public static PacoteDaApuracao Inicio(BaseDto baseDaSessao, DateTimeOffset momento) =>
        new(TipoInicio, new InicioDaApuracao(baseDaSessao, momento));

    public static PacoteDaApuracao Aguarde(int segundos) => new(TipoAguarde, new AguardeDaApuracao(segundos));

    public static PacoteDaApuracao Cabecalho(CabecalhoDaApuracao cabecalho) => new(TipoCabecalho, cabecalho);

    public static PacoteDaApuracao Linhas(LinhasDaApuracao bloco) => new(TipoLinhas, bloco);

    public static PacoteDaApuracao Fim(FimDaApuracao fim) => new(TipoFim, fim);

    public static PacoteDaApuracao Falha(string mensagem) => new(TipoFalha, new FalhaDaApuracao(mensagem));
}

/// <summary>Uma linha da busca da lupa: o código (como texto, para os códigos com zero à esquerda não mudarem) e o nome.</summary>
public sealed record ItemDeBusca(string Codigo, string Nome);

/// <summary>Um dos 15 tipos de venda do combo da 9815 (<c>TV 1</c> a <c>TV 15</c>, como no print R00c).</summary>
public sealed record TipoDeVendaDto(int Codigo, string Rotulo);

/// <summary>
/// Uma dimensão do catálogo como a tela a lê: o que agrupa e filtra, sem as expressões de SQL (essas ficam na API).
/// <c>Filtro</c> é <c>nenhum</c>, <c>codigos</c> ou <c>decimal</c> (%ICMS).
/// </summary>
public sealed record DimensaoDto(string Chave, int Codigo, string Rotulo, int Posicao, string? Pai, bool TemLupa, string Filtro);

/// <summary>
/// O que a sessão pode ver e usar (ESPECIFICACAO §3.4), já traduzido dos controles do PCCONTROI.
/// </summary>
/// <param name="VeCusto">acesso 15: as colunas de custo e a opção FCont.</param>
/// <param name="VeDespesas">acesso 17: o %Desp e o %LB−%DE.</param>
/// <param name="VeEstoque">acesso 20: o bloco de estoque.</param>
/// <param name="VeCkt">acesso 48: a opção CKT.</param>
/// <param name="FiltrosTravados">dimensão → códigos (separados por vírgula) que a API impõe e a tela mostra preenchidos e
/// travados: <c>rca</c> sem o acesso 22, <c>comprador</c> sem o 21, <c>fornecedor</c> sem o 10 (PCLIB 3) e <c>ga</c> sem o
/// PCLIB 7 total.</param>
public sealed record AcessosDaTelaDto(
    bool VeCusto, bool VeDespesas, bool VeEstoque, bool VeCkt,
    IReadOnlyDictionary<string, string> FiltrosTravados);

/// <summary>
/// Os valores com que a 9815 abre a tela (R00), nos mesmos formatos do <see cref="ApuracaoRentabilidadeDto"/>. Tipo de cliente
/// <c>&lt; TODOS &gt;</c> é <c>["F","J"]</c> (CPF, CNPJ).
/// </summary>
public sealed record PadroesDaTelaDto(
    string TipoAnalise, string ClienteEspecial, bool DeduzirDevolucao,
    IReadOnlyList<string> TiposCliente, IReadOnlyList<int> TiposVenda, int LimiteGrafico);

/// <summary>A resposta do <c>GET /opcoes</c> (ESPECIFICACAO §4).</summary>
/// <param name="Filiais">as da sessão, com a empresa e a unidade da janela de filiais da 9815 para a tela agrupar.</param>
public sealed record OpcoesRentabilidadeDto(
    IReadOnlyList<FilialDto> Filiais,
    IReadOnlyList<TipoDeVendaDto> TiposVenda,
    IReadOnlyList<DimensaoDto> Dimensoes,
    AcessosDaTelaDto Acessos,
    PadroesDaTelaDto Padroes)
{
    /// <summary>As opções com o cadastro como o serviço o devolve: a falha dele sobe com a razão, e não vira uma tela sem filial.</summary>
    public static Result<OpcoesRentabilidadeDto> Montar(
        AcessosDaRentabilidade acessos, IReadOnlyList<string> filiaisDaSessao, Result<IReadOnlyList<FilialDto>> cadastro) =>
        cadastro.Map(filiais => Montar(acessos, filiaisDaSessao, filiais));

    /// <summary>
    /// Monta as opções sem tocar no banco (as filiais e os acessos já vêm lidos). As filiais são só o cruzamento do cadastro com as da
    /// sessão, como na DRE: a que o cadastro exclui (de outra base, por dblink, ou escondida pela configuração da base) não aparece
    /// (DIVERGENCIAS nº 2).
    /// </summary>
    public static OpcoesRentabilidadeDto Montar(
        AcessosDaRentabilidade acessos, IReadOnlyList<string> filiaisDaSessao, IReadOnlyList<FilialDto> cadastro)
    {
        var liberadas = filiaisDaSessao.Select(FiliaisDaSessao.Normalizar).ToHashSet();
        var filiais = cadastro.Where(f => liberadas.Contains(FiliaisDaSessao.Normalizar(f.CodFilial))).ToList();

        var travados = new Dictionary<string, string>();
        if (!acessos.TodosCompradores) travados["comprador"] = acessos.Matricula.ToString();
        if (!acessos.TodosFornecedores) travados["fornecedor"] = string.Join(",", acessos.FornecedoresLiberados);
        if (!acessos.TodosRcas) travados["rca"] = acessos.CodUsur.ToString();
        // O GA só é imposto com o RCA livre e ao menos um supervisor liberado (MontadorRentabilidade.ComOsFiltrosDosAcessos).
        else if (!acessos.TodosSupervisores && acessos.SupervisoresLiberados.Count > 0)
            travados["ga"] = string.Join(",", acessos.SupervisoresLiberados);

        return new OpcoesRentabilidadeDto(
            filiais,
            [.. Enumerable.Range(1, 15).Select(n => new TipoDeVendaDto(n, $"TV {n}"))],
            [.. CatalogoDeDimensoes.Todas.Select(d => new DimensaoDto(
                d.Chave, d.Codigo, d.Rotulo, d.Posicao, d.Pai,
                RentabilidadeService.DimensoesComBusca.Contains(d.Chave),
                d.Filtro.ToString().ToLowerInvariant()))],
            new AcessosDaTelaDto(acessos.VeCusto, acessos.VeDespesas, acessos.VeEstoque, acessos.VeCkt, travados),
            new PadroesDaTelaDto("faturamento", "nao", true, ["F", "J"], [1, 3, 5, 6, 8], 10));
    }
}
