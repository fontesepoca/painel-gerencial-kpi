using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;
using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Application.Features.SimuladorPreco;

/// <summary>
/// O termo de negociação gravado com o pré-pedido (spec 2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado,
/// seções 6, 7 e 9): confere o que a tela mandou, monta o JSON da <c>TAB_PRE_PEDIDO_TERMO</c> e o lê de volta. Sem banco.
/// <para>O texto da tela nunca vai cru: ele chega em campos com tipo, e o JSON é escrito daqui.</para>
/// <para><b>O que não é conferido:</b> verba, créditos, CBS e IBS. A conta da Reforma mora só na tela.</para>
/// </summary>
internal static class TermoGravado
{
    private const int Versao = 1;
    private const int CasasDaConta = 6;

    /// <summary>
    /// O limite de R$ e de quantidade (dez dígitos, como a <c>QTPEDIDA</c>) e o de percentual. Largos de propósito: só
    /// barram o número absurdo.
    /// </summary>
    private const decimal MaxValor = 9_999_999_999m;
    private const decimal MaxPercentual = 1000m;

    /// <summary>
    /// O ST e o IPI vão ao item com 4 casas, e o preço do termo tem 6: diferença menor que esta é arredondamento.
    /// </summary>
    private const decimal Tolerancia = 0.0002m;

    private static readonly HashSet<string> Cenarios = ["2026", "2027", "2029", "2033", "personalizado"];

    /// <summary>
    /// Sem os nulos. O texto sai em ASCII (o acento vira <c>\u00C7</c>, o padrão do serializador): o CLOB é guardado na
    /// codificação do banco, e assim nenhum caractere se perde nela.
    /// </summary>
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    /// <summary>O documento da coluna <c>DADOS</c>.</summary>
    private sealed record Documento(
        int Versao,
        CenarioDoTermoDto Cenario,
        RegiaoDoTermoDto Regiao,
        CondicoesDoTermoDto Condicoes,
        PartesGravadasDto Partes,
        IReadOnlyList<ItemNegociadoDto> Itens);

    /// <summary>
    /// O mesmo documento, só com o que o papel mostra: a margem, os percentuais digitados e os parâmetros não têm campo
    /// aqui, e por isso não saem na rota de impressão (T12).
    /// </summary>
    private sealed record DocumentoImpresso(
        CenarioImpressoDto Cenario,
        RegiaoDoTermoDto Regiao,
        CondicoesDoTermoDto Condicoes,
        PartesGravadasDto Partes,
        IReadOnlyList<ItemDoTermoDto> Itens);

    /// <summary>Tamanhos, datas e faixas (seção 7). Nulo = tudo certo.</summary>
    public static string? ErroDeFormato(IReadOnlyList<TermoDoPedidoDto?>? termos)
    {
        if (termos is null || termos.Count == 0)
        {
            return "O pré-pedido chegou sem o termo de negociação. Recarregue a tela e tente de novo.";
        }

        foreach (var t in termos)
        {
            var filial = t?.CodFilial?.Trim();
            if (t is null || string.IsNullOrEmpty(filial) || filial.Length > 3) return "Há um termo de negociação sem filial.";
            var erro = ErroDoTermo(t);
            if (erro is not null) return $"Termo da filial {filial}: {erro}";
            foreach (var i in t.Itens!)
            {
                if (i is null) return $"Termo da filial {filial}: item vazio.";
                var erroDoItem = ErroDoItem(i);
                if (erroDoItem is not null) return $"{Nome(i.CodProd, filial)}: {erroDoItem}";
            }
        }

        return null;
    }

    private static string? ErroDoTermo(TermoDoPedidoDto t)
    {
        if (t.Cenario is not { Id: { } id } c || !Cenarios.Contains(id) || string.IsNullOrWhiteSpace(c.Rotulo) || c.Rotulo.Length > 60)
        {
            return "cenário desconhecido.";
        }
        if (!ParametrosNaFaixa(c.Parametros)) return "parâmetros do cenário fora da faixa.";
        if (c.CreditoSimples is < 0 or > 100) return "o crédito do Simples vai de 0 a 100%.";
        if (t.Regiao?.Nome?.Length > 100) return "o nome da região tem até 100 caracteres.";
        if (t.Condicoes?.Representante?.Trim().Length > 100) return "o representante tem até 100 caracteres.";
        if (t.Condicoes?.Prazo?.Trim().Length > 60) return "o prazo de pagamento tem até 60 caracteres.";
        if (t.Condicoes?.FreteEntrega?.Trim().Length > 100) return "o frete / entrega tem até 100 caracteres.";
        if (!DataOuVazio(t.Condicoes?.ValidadeInicio) || !DataOuVazio(t.Condicoes?.ValidadeFim)) return "a validade não é uma data.";
        if (t.Itens is null || t.Itens.Count == 0) return "está sem itens.";
        return null;
    }

    private static string? ErroDoItem(ItemNegociadoDto i)
    {
        if (i.BaseVerba is not (null or "NET" or "GROSS")) return "a base da verba é NET ou GROSS.";
        if (i.Descricao?.Length > 200 || i.Ncm?.Length > 20 || i.Cst?.Length > 20 || i.CClassTrib?.Length > 20 || i.SituacaoRfb?.Length > 200)
        {
            return "texto do termo comprido demais.";
        }
        if (i.QtdBonificada < 0 || i.VerbaPct < 0 || i.SellInPct < 0 || i.SellOutPct < 0 || i.VerbaFixa < 0)
        {
            return "bonificação e verba não podem ser negativas.";
        }

        decimal?[] valores =
        [
            i.QtdComprada, i.QtdBonificada, i.CustoCompra, i.CustoSemSt, i.VlStEntrada, i.VerbaFixa, i.VerbaUnit, i.VlIpi, i.VlSt,
            i.CustoNet, i.CreditoUnit, i.IcmsUnit, i.PisUnit, i.CofinsUnit, i.BaseCreditoUnit, i.Escolhas?.StSaida,
        ];
        var p = i.Escolhas?.Percentuais;
        decimal?[] percentuais =
        [
            i.PercFreteFob, i.VerbaPct, i.SellInPct, i.SellOutPct, i.PercIpi, i.PercIcmsEnt, i.PercBaseRedEnt, i.PerPis, i.PerCofins, i.PercIva, i.PercAliqInt,
            i.PercAliqExt, i.EfetivaCbs, i.EfetivaIbsUf, i.EfetivaIbsMun,
            p?.PercIpi, p?.PercIcmsEnt, p?.PercBaseRedEnt, p?.PerPis, p?.PerCofins, p?.PercFreteFob, p?.Margem, p?.PercIcmsSaid,
        ];
        if (valores.Any(v => v is { } x && Math.Abs(x) > MaxValor) || percentuais.Any(v => v is { } x && Math.Abs(x) > MaxPercentual))
        {
            return "número do termo fora da faixa.";
        }

        if (!ParametrosNaFaixa(i.Parametros) || i.CreditoSimples is < 0 or > 100) return "parâmetros do cenário fora da faixa.";
        return null;
    }

    private static bool ParametrosNaFaixa(ParametrosDoCenarioDto? p) =>
        p is null || (p.Cbs is >= 0 and <= 100 && p.IbsUf is >= 0 and <= 100 && p.IbsMun is >= 0 and <= 100 && p.FatorIcmsSt is >= 0 and <= 1);

    private static bool DataOuVazio(string? texto) =>
        string.IsNullOrEmpty(texto)
        || DateOnly.TryParseExact(texto, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);

    /// <summary>
    /// Os termos cobrem os itens do pré-pedido, cada um uma vez e com os mesmos números (seção 7). <paramref name="contas"/>
    /// é a conta que a API acabou de refazer com o banco, na ordem de <paramref name="itens"/>. Nulo = tudo certo.
    /// </summary>
    public static string? ErroDeConferencia(
        IReadOnlyList<TermoDoPedidoDto?> termos,
        IReadOnlyList<ItemDoPrePedidoDto> itens,
        IReadOnlyList<ContaDoItemPrePedido?> contas)
    {
        var doTermo = termos
            .SelectMany(t => t!.Itens!.Select(i => (Filial: t.CodFilial!.Trim(), Item: i)))
            .ToLookup(x => (x.Item.CodProd, x.Filial), x => x.Item);
        var doPedido = itens.Select(i => (i.CodProd, i.CodFilial!)).ToHashSet();

        var sobrando = doTermo.FirstOrDefault(g => !doPedido.Contains(g.Key));
        if (sobrando is not null)
        {
            return $"{Nome(sobrando.Key.CodProd, sobrando.Key.Filial)}: está no termo e não no pré-pedido.";
        }

        for (var n = 0; n < itens.Count; n++)
        {
            var item = itens[n];
            var conta = contas[n]!;
            var nome = Nome(item.CodProd, item.CodFilial!);
            var iguais = doTermo[(item.CodProd, item.CodFilial!)].ToList();
            if (iguais.Count == 0) return $"{nome}: está sem termo de negociação.";
            if (iguais.Count > 1) return $"{nome}: está em dois termos de negociação.";

            var t = iguais[0];
            var campo =
                t.QtdComprada != item.Qtd ? "a quantidade"
                : Diferem(t.CustoCompra, conta.Custo) ? "o custo"
                : Diferem(t.CustoSemSt, conta.Net) ? "o NET"
                : Diferem(t.VlStEntrada, conta.StEntrada) ? "o ST de entrada"
                : Diferem(t.VlIpi, conta.VlIpi) || Diferem(t.PercIpi, item.PercIpi) ? "o IPI"
                : t.Escolhas is { } e && e.NetDigitado != item.NetDigitado.HasValue ? "o NET digitado"
                : null;
            if (campo is not null) return $"{nome}: {campo} do termo não bate com o do pré-pedido.";
        }

        return null;
    }

    private static bool Diferem(decimal a, decimal b) =>
        Math.Round(a, CasasDaConta, MidpointRounding.AwayFromZero) != Math.Round(b, CasasDaConta, MidpointRounding.AwayFromZero);

    private static string Nome(int codProd, string filial) => $"Produto {codProd}, filial {filial}";

    /// <summary>
    /// As linhas a gravar: <c>NROTERMO</c> de 1 a n na ordem das filiais e, na mesma filial, na ordem da tela.
    /// </summary>
    public static IReadOnlyList<TermoPrePedidoNovo> Montar(
        IReadOnlyList<TermoDoPedidoDto?> termos, PartesDoTermoDto partes, int codFornec, string nome) =>
        termos
            .Select(t => t! with { CodFilial = t.CodFilial!.Trim() })
            .OrderBy(t => int.TryParse(t.CodFilial, out var f) ? f : int.MaxValue)
            .ThenBy(t => t.CodFilial, StringComparer.Ordinal)
            .Select((t, n) => new TermoPrePedidoNovo(n + 1, t.CodFilial!, JsonSerializer.Serialize(
                new Documento(
                    Versao,
                    t.Cenario!,
                    t.Regiao ?? new RegiaoDoTermoDto(null, null),
                    Aparadas(t.Condicoes),
                    new PartesGravadasDto(
                        partes.Filiais.FirstOrDefault(p => MesmoCodigo(p.Codigo, t.CodFilial!)),
                        partes.Fornecedores.FirstOrDefault(p => MesmoCodigo(p.Codigo, codFornec.ToString(CultureInfo.InvariantCulture))),
                        string.IsNullOrWhiteSpace(nome) ? null : nome.Trim()),
                    t.Itens!),
                Json)))
            .ToList();

    private static CondicoesDoTermoDto Aparadas(CondicoesDoTermoDto? c) => new(
        c?.Representante?.Trim() ?? string.Empty,
        c?.Prazo?.Trim() ?? string.Empty,
        c?.FreteEntrega?.Trim() ?? string.Empty,
        c?.ValidadeInicio ?? string.Empty,
        c?.ValidadeFim ?? string.Empty);

    /// <summary>"7" e "07" são a mesma filial.</summary>
    private static bool MesmoCodigo(string a, string b) =>
        a == b || (int.TryParse(a, out var x) && int.TryParse(b, out var y) && x == y);

    /// <summary>Os termos como a tela os mandou, para a alteração. As partes ficam: a alteração não as usa.</summary>
    public static IReadOnlyList<TermoDoPedidoDto> ParaAlterar(IEnumerable<TermoDoPrePedido> linhas) =>
        linhas.Select(l =>
        {
            var d = Ler<Documento>(l);
            return new TermoDoPedidoDto(l.CodFilial.Trim(), d.Cenario, d.Regiao, d.Condicoes, d.Itens);
        }).ToList();

    /// <summary>Os termos para o papel.</summary>
    public static IReadOnlyList<TermoImpressoDto> ParaImprimir(IEnumerable<TermoDoPrePedido> linhas) =>
        linhas.Select(l =>
        {
            var d = Ler<DocumentoImpresso>(l);
            return new TermoImpressoDto(l.CodFilial.Trim(), d.Cenario, d.Regiao, d.Condicoes, d.Partes, d.Itens);
        }).ToList();

    private static T Ler<T>(TermoDoPrePedido linha) =>
        JsonSerializer.Deserialize<T>(linha.Dados, Json)
        ?? throw new InvalidOperationException($"O termo {linha.NroTermo} do pré-pedido está vazio.");

    /// <summary>
    /// Os itens dos termos ainda são os do pré-pedido (T13)? A 9815 pode mudar os itens de um pré-pedido da web, e ela não
    /// conhece o termo.
    /// </summary>
    public static bool AindaValem(IReadOnlyList<TermoImpressoDto> termos, IReadOnlyList<ItemDaListaPrePedido> itens)
    {
        var doPedido = itens.ToLookup(i => (i.CodProd, i.CodFilial.Trim()));
        var doTermo = termos.SelectMany(t => t.Itens.Select(i => (t.CodFilial, Item: i))).ToList();
        return doTermo.Count == itens.Count && doTermo.All(x =>
            doPedido[(x.Item.CodProd, x.CodFilial)].ToList() is [var p]
            && p.QtPedida == x.Item.QtdComprada
            && Math.Abs(p.PrNet - x.Item.CustoSemSt) < Tolerancia
            && Math.Abs(p.PrCompra - (x.Item.CustoCompra + x.Item.VlIpi)) < Tolerancia);
    }
}
