using System.Globalization;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

public enum TipoAnalise { Faturamento, Venda, SoDevolucao, Resultado }

public enum ClienteEspecial { Sim, Nao, Apenas }

/// <summary>Um intervalo de datas já validado.</summary>
public sealed record Periodo(DateOnly Inicio, DateOnly Fim);

/// <summary>
/// O pedido já normalizado e validado: é o que o montador de SQL recebe. Nada aqui é texto livre —
/// filtros são códigos só com dígitos ou decimais já reescritos com ponto, e as datas são
/// <see cref="DateOnly"/>. Por isso o SQL pode levá-los como literal.
/// </summary>
public sealed record PedidoRentabilidade(
    IReadOnlyList<string> Filiais, DateOnly Inicio, DateOnly Fim, TipoAnalise Tipo,
    bool SoFaturado, bool SoNaoFaturado, ClienteEspecial ClienteEspecial,
    bool FCont, bool DeduzirDevolucao, bool Ckt, string? TipoCliente,
    IReadOnlyList<int> TiposVenda,
    IReadOnlyList<Dimensao> Agrupamentos,                   // já na ordem fixa
    IReadOnlyDictionary<string, IReadOnlyList<string>> Filtros,
    int LimiteGrafico,
    bool FornecedorExclusivo = false,
    Periodo? Comparacao = null)
{
    /// <summary>Os campos a contar sem repetir, na ordem do catálogo; vazio = nenhum, e o SQL é o da 9815 sem coluna calculada.</summary>
    public IReadOnlyList<Contagem> Contagens { get; init; } = [];

    /// <summary>
    /// Quantos códigos cabem num <c>IN</c> do Oracle (acima, ORA-01795). É o limite de um filtro digitado; as listas que vêm do banco
    /// — PCLIB e Exclusivo — não passam pelo <see cref="De"/>, e o montador as divide em blocos deste tamanho.
    /// </summary>
    public const int MaximoDeCodigos = 1000;

    private const int MaximoDeDigitos = 18;

    private static Result<PedidoRentabilidade> Recusa(string mensagem) => Result<PedidoRentabilidade>.Invalido(mensagem);

    /// <summary>
    /// Normaliza e valida. <paramref name="veEstoque"/> é se a sessão tem o acesso 20 à 9815: sem ele o
    /// estoque não é montado, e a combinação RESULTADO + sem deduzir devolução + estoque não é erro.
    /// </summary>
    public static Result<PedidoRentabilidade> De(ApuracaoRentabilidadeDto dto, bool veEstoque = true)
    {
        var filiais = (dto.Filiais ?? []).Where(f => !string.IsNullOrWhiteSpace(f)).Select(f => f.Trim()).Distinct().ToList();
        if (filiais.Count == 0) return Recusa("Informe ao menos uma filial.");
        // A filial entra como literal no SQL (sem bind): só dígitos passam.
        if (filiais.Any(f => !f.All(char.IsAsciiDigit))) return Recusa("Filial inválida: use apenas dígitos.");
        // "07" é a 7, como na trava de filiais da sessão: o SQL compara o código como texto. Depois dos dígitos, porque o Normalizar aceita "+7".
        filiais = [.. filiais.Select(FiliaisDaSessao.Normalizar).Distinct()];

        if (dto.Inicio is not { } inicio || dto.Fim is not { } fim) return Recusa("Informe o período.");
        if (fim < inicio) return Recusa("O fim do período não pode ser anterior ao início.");

        // O segundo período. Dias em comum e durações diferentes são aceitos: cada período é uma consulta própria.
        Periodo? comparacao = null;
        if (dto.Comparacao is { } outro)
        {
            if (outro.Inicio is not { } inicioComparado || outro.Fim is not { } fimComparado)
                return Recusa("Informe as duas datas do período de comparação.");
            if (fimComparado < inicioComparado)
                return Recusa("O fim do período de comparação não pode ser anterior ao início.");
            if (inicioComparado == inicio && fimComparado == fim)
                return Recusa("Os dois períodos são iguais: escolha outro período para comparar.");
            comparacao = new Periodo(inicioComparado, fimComparado);
        }

        TipoAnalise tipo;
        switch (dto.TipoAnalise)
        {
            case "faturamento": tipo = TipoAnalise.Faturamento; break;
            case "venda": tipo = TipoAnalise.Venda; break;
            case "so-devolucao": tipo = TipoAnalise.SoDevolucao; break;
            case "resultado": tipo = TipoAnalise.Resultado; break;
            default: return Recusa($"Tipo de análise desconhecido: \"{dto.TipoAnalise}\".");
        }

        ClienteEspecial especial;
        switch (dto.ClienteEspecial)
        {
            case "sim": especial = ClienteEspecial.Sim; break;
            case "nao": especial = ClienteEspecial.Nao; break;
            case "apenas": especial = ClienteEspecial.Apenas; break;
            default: return Recusa($"Opção de cliente especial desconhecida: \"{dto.ClienteEspecial}\".");
        }

        var situacao = (dto.SituacaoVenda ?? []).Distinct().ToList();
        foreach (var s in situacao)
            if (s is not ("faturado" or "nao-faturado")) return Recusa($"Situação da venda desconhecida: \"{s}\".");
        var faturado = situacao.Contains("faturado");
        var naoFaturado = situacao.Contains("nao-faturado");

        var tiposCliente = (dto.TiposCliente ?? []).Distinct().ToList();
        foreach (var t in tiposCliente)
            if (t is not ("F" or "J")) return Recusa($"Tipo de cliente desconhecido: \"{t}\" (use F ou J).");

        var tiposVenda = (dto.TiposVenda ?? []).Distinct().Order().ToList();
        if (tiposVenda.Any(t => t is < 1 or > 15)) return Recusa("Tipo de venda fora de 1 a 15.");

        if (dto.LimiteGrafico < 0) return Recusa("O limite do gráfico não pode ser negativo.");

        // Agrupamentos: do catálogo, sem repetição, na ordem FIXA da grade (não a do clique).
        var chaves = (dto.Agrupamentos ?? []).Distinct().ToList();
        if (chaves.Count == 0) return Recusa("Marque ao menos um agrupamento.");
        var agrupamentos = new List<Dimensao>();
        foreach (var chave in chaves)
        {
            // O JSON aceita null na lista.
            var d = chave is null ? null : CatalogoDeDimensoes.Por(chave);
            if (d is null) return Recusa($"Agrupamento desconhecido: \"{chave}\".");
            agrupamentos.Add(d);
        }
        agrupamentos.Sort((a, b) => a.Posicao.CompareTo(b.Posicao));

        if (comparacao is not null && agrupamentos.Find(d => CatalogoDeDimensoes.SemComparacao.Contains(d.Chave)) is { } semPar)
            return Recusa($"Na comparação de períodos não há agrupamento por {semPar.Rotulo}: quase nada se repete nos dois períodos. Desmarque-o, ou apure um período só.");

        var filtros = new Dictionary<string, IReadOnlyList<string>>();
        foreach (var (chave, texto) in dto.Filtros ?? new Dictionary<string, string>())
        {
            var d = CatalogoDeDimensoes.Por(chave);
            if (d is null) return Recusa($"Filtro de dimensão desconhecida: \"{chave}\".");
            if (d.Filtro == TipoDeFiltro.Nenhum) return Recusa($"A dimensão \"{d.Rotulo}\" não tem filtro.");
            var itens = NormalizarFiltro(d, texto, out var erro);
            if (erro is not null) return Recusa(erro);
            if (itens.Count > 0) filtros[chave] = itens;
        }

        foreach (var campo in dto.Contagens ?? [])
            if (CatalogoDaConta.ContagemPor(campo) is null) return Recusa($"Contagem desconhecida: \"{campo}\".");
        var contagens = CatalogoDaConta.Contagens.Where(c => (dto.Contagens ?? []).Contains(c.Campo, StringComparer.OrdinalIgnoreCase)).ToList();

        if (dto.FornecedorExclusivo && !agrupamentos.Any(d => d.Chave == "fornecprinc"))
            return Recusa("A opção Exclusivo só vale com o agrupamento Fornec. princ. marcado.");

        // Sem o ramo de devolução, o SÓ DEVOLUÇÃO não tem ramo nenhum: a 9815 monta um FROM vazio (UBase.pas:16192-16206).
        if (tipo == TipoAnalise.SoDevolucao && !dto.DeduzirDevolucao)
            return Recusa("Com SÓ DEVOLUÇÃO é preciso deduzir a devolução: sem ela não sobra nada a apurar (na 9815 este pedido termina em erro do Oracle).");

        if (tipo == TipoAnalise.Venda && agrupamentos.Any(d => d.Chave is CatalogoDeDimensoes.ChaveCfop or CatalogoDeDimensoes.ChaveIcms or CatalogoDeDimensoes.ChaveTributacao))
            return Recusa("Com Tipo análise VENDA não há agrupamento por CFOP, %ICMS ou Tributação: a venda não tem esses dados (na 9815 este pedido termina em erro do Oracle).");

        // "Mostra estoque" = nenhum agrupamento o esconde.
        if (veEstoque && tipo == TipoAnalise.Resultado && !dto.DeduzirDevolucao && agrupamentos.All(d => !d.EscondeEstoque))
            return Recusa("Com RESULTADO e sem deduzir a devolução não é possível mostrar o estoque: marque um agrupamento de cliente, geografia, data ou RCA, ou deduza a devolução.");

        return Result<PedidoRentabilidade>.Ok(new PedidoRentabilidade(
            filiais, inicio, fim, tipo, faturado && !naoFaturado, naoFaturado && !faturado, especial,
            dto.FCont, dto.DeduzirDevolucao, dto.Ckt,
            tiposCliente.Count == 1 ? tiposCliente[0] : null,
            tiposVenda, agrupamentos, filtros, dto.LimiteGrafico, dto.FornecedorExclusivo, comparacao) { Contagens = contagens });
    }

    /// <summary>
    /// O pedido de um período só: o mesmo, com as datas trocadas e sem a comparação. É o que faz o SQL de cada lado do comparativo ser
    /// o da apuração normal daquele período.
    /// </summary>
    public PedidoRentabilidade SoDoPeriodo(Periodo periodo) =>
        this with { Inicio = periodo.Inicio, Fim = periodo.Fim, Comparacao = null };

    /// <summary>
    /// O botão <b>Exclusivo</b> da 9815 (<c>btFiltroRentExclusivoClick</c>, UBase.pas:20264-20310) não escreve SQL próprio: lê
    /// <c>select codfornecprinc from tab_ger_fornec_exclusivo where codfilial in (…)</c> e <b>substitui</b> o texto do filtro de
    /// fornecedor principal pelos códigos (<c>edFiltroRentCodFornPri.Text := …</c>); depois disso o SQL é o do filtro comum.
    /// Como o montador é puro e não lê banco, o serviço faz a consulta e chama este método: o pedido volta sem a marca
    /// <see cref="FornecedorExclusivo"/> e com o filtro <c>fornecprinc</c> preenchido. Tabela vazia (a da Época, em 17/12/2026)
    /// = campo vazio = sem filtro, e o SQL sai igual ao do R26 (o R27 saiu igual ao R26).
    /// </summary>
    public PedidoRentabilidade ComExclusivoResolvido(IEnumerable<string> fornecedoresPrincipais)
    {
        var codigos = new List<string>();
        foreach (var c in fornecedoresPrincipais.Select(c => c.Trim()))
        {
            // O código vem do banco, mas entra no SQL por texto: só dígitos passam.
            if (c.Length == 0 || !c.All(char.IsAsciiDigit))
                throw new ArgumentException($"Código de fornecedor principal inválido: \"{c}\". É só dígito: o valor entra no SQL por texto.", nameof(fornecedoresPrincipais));
            if (!codigos.Contains(c)) codigos.Add(c);
        }
        var filtros = new Dictionary<string, IReadOnlyList<string>>(Filtros);
        if (codigos.Count > 0) filtros["fornecprinc"] = codigos; else filtros.Remove("fornecprinc");
        return this with { Filtros = filtros, FornecedorExclusivo = false };
    }

    /// <summary>
    /// Códigos: separados por vírgula, sem vazios nem repetidos, só dígitos ("197, 197,," → ["197"]).
    /// Decimal (%ICMS): separados por <c>;</c>, com vírgula ou ponto como separador decimal, reescritos
    /// com ponto ("12,5; 7" → ["12.5", "7"]). Recusa mais de <see cref="MaximoDeCodigos"/> itens e código com mais de 18 dígitos:
    /// os dois terminariam em erro do Oracle.
    /// </summary>
    private static List<string> NormalizarFiltro(Dimensao d, string? texto, out string? erro)
    {
        erro = null;
        var itens = new List<string>();
        var decimais = d.Filtro == TipoDeFiltro.Decimal;
        foreach (var bruto in (texto ?? string.Empty).Split(decimais ? ';' : ','))
        {
            var item = bruto.Trim();
            if (item.Length == 0) continue;
            if (decimais)
            {
                if (!decimal.TryParse(item.Replace(',', '.'), NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var n))
                {
                    erro = $"Filtro de {d.Rotulo}: \"{item}\" não é um número (ex.: 12,5; 7).";
                    return itens;
                }
                item = n.ToString(CultureInfo.InvariantCulture);
            }
            else if (!item.All(char.IsAsciiDigit))
            {
                erro = $"Filtro de {d.Rotulo}: \"{item}\" inválido — só dígitos, separados por vírgula.";
                return itens;
            }
            else if (item.Length > MaximoDeDigitos)
            {
                erro = $"Filtro de {d.Rotulo}: há um código com {item.Length} dígitos, e o máximo é {MaximoDeDigitos} dígitos.";
                return itens;
            }
            if (itens.Contains(item)) continue;
            if (itens.Count == MaximoDeCodigos)
            {
                erro = $"Filtro de {d.Rotulo}: a lista passa de 1.000 códigos, o máximo de um filtro. Use menos códigos ou filtre por um nível acima.";
                return itens;
            }
            itens.Add(item);
        }
        return itens;
    }
}
