using System.Globalization;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// A linha de totais da grade, calculada na API para a tela e a exportação lerem o mesmo número (ESPECIFICACAO §3.5).
/// Reproduz o rodapé da 9815: somas do cxGrid nas colunas de valor e quantidade, e os percentuais recalculados
/// sobre as somas por <c>TAOwner.GetTextVendFat</c> (LIB.pas:381-432). Trabalha só pelas chaves presentes em
/// <c>colunas</c>: sem o acesso 15 não há CMV/LB/%LB/%MKP no rodapé, nem conta que os use.
///
/// <para>As linhas entram uma a uma (<see cref="Somar"/>), conforme saem do banco, e o total sai no fim (<see cref="Fechar"/>): a API
/// não guarda as linhas (ESPECIFICACAO_MUITAS_LINHAS §4.1).</para>
/// </summary>
public sealed class RodapeDaRentabilidade
{
    private readonly IReadOnlyList<Coluna> _colunas;
    private readonly Dictionary<string, int> _indice = [];
    private readonly decimal[] _somas;

    /// <summary>Quantas linhas têm valor em cada coluna: o divisor do Pz. Médio.</summary>
    private readonly int[] _preenchidas;

    public RodapeDaRentabilidade(IReadOnlyList<Coluna> colunas)
    {
        _colunas = colunas;
        for (var i = 0; i < colunas.Count; i++) _indice[colunas[i].Chave] = i;
        _somas = new decimal[colunas.Count];
        _preenchidas = new int[colunas.Count];
    }

    /// <summary>O total de uma lista de linhas inteira.</summary>
    public static object?[] Calcular(IReadOnlyList<Coluna> colunas, IReadOnlyList<object?[]> linhas)
    {
        var rodape = new RodapeDaRentabilidade(colunas);
        foreach (var linha in linhas) rodape.Somar(linha);
        return rodape.Fechar();
    }

    /// <summary>Soma mais uma linha, alinhada às colunas; <c>null</c> conta como 0, como o skSum do cxGrid.</summary>
    public void Somar(object?[] linha)
    {
        for (var i = 0; i < _colunas.Count; i++)
        {
            if (_colunas[i].Tipo == TipoDeColuna.Texto || Decimal(linha[i]) is not { } v) continue;
            _somas[i] += v;
            _preenchidas[i]++;
        }
    }

    /// <summary>Devolve um valor por coluna, alinhado às colunas; as de agrupamento (Texto) saem <c>null</c>.</summary>
    public object?[] Fechar()
    {
        // null se a coluna não está na grade.
        decimal? Soma(string chave) => _indice.TryGetValue(chave, out var i) ? _somas[i] : null;
        // numerador / denominador × 100; denominador não positivo → 0 (o "if ... > 0 ... else val := 0" do fonte);
        // coluna ausente (sem acesso) → null.
        decimal? Razao(string numerador, string denominador)
        {
            var n = Soma(numerador);
            var d = Soma(denominador);
            if (n is null || d is null) return null;
            return d > 0 ? n / d * 100m : 0m;
        }
        decimal Media(int i) => _preenchidas[i] == 0 ? 0m : _somas[i] / _preenchidas[i];

        var r = new object?[_colunas.Count];
        for (var i = 0; i < _colunas.Count; i++)
        {
            var c = _colunas[i];
            r[i] = c.Chave switch
            {
                "Perc_Desc" => Razao("ABAT_DESC", "RECEITA_BRUTA"),                 // LIB.pas:387-389 (item[1]/item[0])
                "Perc_Dev" => Razao("DEVOLUCAO", "RECEITA_BRUTA"),                  // LIB.pas:398-400 (item[3]/item[0])
                "PERC_LB" => Razao("LB", "RECEITA_LIQUIDA"),                        // LIB.pas:409-411 (item[11]/item[5])
                // %MKP = ΣLB / ΣCMV Dev. × 100: o denominador é o item[9] do rodapé, que na grade é o CMV Dev. (LIB.pas:420-422).
                // É o defeito da 9815 (§10 nº 7: 1.109,508 no R01), reproduzido de propósito.
                "MKP" => Razao("LB", "CMV_DEV"),
                // Pz. Médio = média simples das linhas (skAverage, UBase.pas:12179; §10 nº 14): null não conta, zero conta.
                "PzMedio" => Media(i),
                // Preços médios e %LB−%DE não têm item de rodapé na 9815.
                "PUNIT_MED" or "PUNIT_MED_CX" or "LB_DE" => null,
                // %P. RL e %P. Est. são somas das linhas (100 ± arredondamento: no R22, 100,0003 na %P. RL e 100,0001 na %P. Est.).
                _ when c.Tipo == TipoDeColuna.Texto => null,
                // Somar os clientes de cada linha contaria duas vezes quem compra de duas.
                _ when c.Chave.StartsWith(CatalogoDaConta.PrefixoDaContagem, StringComparison.Ordinal) => null,
                _ => Soma(c.Chave),
            };
        }
        return r;
    }

    private static decimal? Decimal(object? v) => v switch
    {
        null or DBNull => null,
        decimal d => d,
        double x => double.IsFinite(x) ? (decimal)x : null,
        float f => float.IsFinite(f) ? (decimal)f : null,
        int or long or short or byte => Convert.ToDecimal(v, CultureInfo.InvariantCulture),
        _ => Convert.ToDecimal(v, CultureInfo.InvariantCulture),
    };
}
