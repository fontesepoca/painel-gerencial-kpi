using System.Globalization;
using Blocos = Epoca.Kpi.Api.Application.Features.Rentabilidade.BlocosDaRentabilidade;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>O SQL montado — com os marcadores <c>@@…@@</c> ainda por expandir — e o que ele devolve.</summary>
/// <param name="Colunas">as métricas que a sessão pode ver, na ordem da grade
/// (<see cref="CatalogoDeColunas"/>). As de agrupamento são as <c>Colunas</c> das dimensões do pedido.</param>
/// <param name="TemEstoque">se o bloco de estoque entrou no SQL.</param>
public sealed record ConsultaMontada(string Sql, IReadOnlyList<Coluna> Colunas, bool TemEstoque);

/// <summary>
/// Pedido → o SQL FIEL da apuração: o mesmo texto que a 9815 manda ao Oracle (UBase.pas:15855-16503
/// e os <c>MontaSQLFATGER_*</c>), provado contra o monitor pelos golden tests (<c>rt05</c> em
/// diante). É puro: não lê banco nem configuração — as regras de base saem como marcador e o
/// <c>RegrasDaBase.Aplicar</c> as expande depois.
///
/// <para><b>A forma</b>, de fora para dentro: o SELECT externo (as colunas da grade e o %LB−%DE), o
/// SELECT médio (as fórmulas), o agregador (as somas e o GROUP BY) e, no FROM dele, os ramos unidos
/// por UNION ALL — devolução (PCNFENT) e faturamento (PCNFSAID). O texto de cada trecho está em
/// <see cref="BlocosDaRentabilidade"/>; aqui ficam só a ordem e os valores.</para>
///
/// <para><b>Os valores entram como literal, sem bind</b> (filiais, tipos de venda, datas, %Desp):
/// o pedido já chega validado (só dígitos, <see cref="DateOnly"/>, decimal) e o texto é formatado
/// aqui com <see cref="CultureInfo.InvariantCulture"/>, nunca com a cultura da máquina.</para>
///
/// <para><b>O que ainda não é montado sai como <see cref="NotSupportedException"/></b>, e não como o
/// SQL do cenário-base com outro rótulo: ver <see cref="RecusarOQueAindaNaoMonta"/>. Os pontos
/// onde cada tarefa entra estão marcados com "tarefa N" no corpo dos métodos.</para>
/// </summary>
public static class MontadorRentabilidade
{
    /// <summary>O SQL com os marcadores @@…@@ ainda por expandir (RegrasDaBase.Aplicar).</summary>
    /// <param name="percentualDespesas">o %Desp do período (tarefa 10); <c>null</c> sem o acesso 17,
    /// e então o LB_DE sai <c>0</c>, como na 9815.</param>
    public static ConsultaMontada Montar(PedidoRentabilidade pedido, AcessosDaRentabilidade acessos, decimal? percentualDespesas)
    {
        // O estoque entra quando nenhum agrupamento o esconde e a sessão tem o acesso 20 (UBase.pas:15703).
        var temEstoque = acessos.VeEstoque && pedido.Agrupamentos.All(d => !d.EscondeEstoque);
        RecusarOQueAindaNaoMonta(pedido, acessos, temEstoque);

        // As colunas de agrupamento, na ordem fixa da grade, entram em quatro lugares: o SELECT
        // externo, o médio (com "A."), o agregador e o GROUP BY. É o sAgrupar/sAgruparA da 9815
        // (UBase.pas:15312-15708).
        var agrupar = pedido.Agrupamentos.SelectMany(d => d.Colunas).ToList();
        var colunas = string.Join(", ", agrupar);
        var literais = Literais.De(pedido);

        var partes = new List<string>
        {
            Blocos.SelectExterno,
            Blocos.AgrupamentoDoSelectExterno(colunas),
            Blocos.MetricasDoSelectExterno,
            // tarefa 6: com estoque, "  ,vlestoque, QDE_EST, Perc_Part_est " aqui (R19, linha 5).
            Blocos.MetricasFinaisDoSelectExterno,
            percentualDespesas is { } desp
                ? Blocos.LbMenosDespesas(Percentual(desp))
                : Blocos.LbMenosDespesasSemPercentual,

            Blocos.SelectMedio,
            Blocos.AgrupamentoDoSelectMedio(string.Join(", ", agrupar.Select(c => "A." + c))),
            Blocos.MetricasDoSelectMedio,
            // tarefa 6: com estoque, o vlestoque, o QDE_EST e o Perc_Part_est aqui (R19, linha 34).
            Blocos.MetricasFinaisDoSelectMedio,

            Blocos.Agregador,
            Blocos.AgrupamentoDoAgregador(colunas),
            Blocos.SomasDoAgregador,
            // tarefa 6: com estoque, as somas do VLCUSTOREP e do QDE_EST aqui (R19, linha 49).
            Blocos.AberturaDosRamos,
            string.Join("\n" + Blocos.UniaoDosRamos + "\n", Ramos(literais)),
            // tarefa 6: com estoque, " union all  " e o ramo de estoque aqui (R19, linhas 213-262).
            Blocos.FechamentoDosRamos,
            Blocos.GroupBy(colunas),
            Blocos.FechamentoDoSelectMedio,

            // A "Evolução" (agrupar por Data) ordena pela data (UBase.pas:16497-16500; R36a).
            pedido.Agrupamentos.Any(d => d.Chave == "data") ? Blocos.OrdemPorData : Blocos.OrdemPorReceitaLiquida,
        };

        // Os blocos trazem a quebra de linha do arquivo-fonte (CRLF no Windows, LF no Docker); o SQL
        // sai igual nos dois.
        var sql = string.Join("\n", partes).ReplaceLineEndings("\n");
        return new ConsultaMontada(sql, ColunasDaGrade(acessos), temEstoque);
    }

    /// <summary>
    /// Os ramos do UNION ALL, na ordem da 9815 (UBase.pas:16192-16206): a devolução, quando se
    /// deduz a devolução, e depois o faturamento (FATURAMENTO e RESULTADO) ou a venda (VENDA).
    /// Hoje só o par do cenário-base — a tarefa 7 passa o pedido e escolhe os ramos por ele (R05:
    /// só a devolução; R07: só o faturamento; R02: a venda no lugar do faturamento).
    /// </summary>
    private static IEnumerable<string> Ramos(Literais literais)
    {
        yield return RamoDeDevolucao(literais);
        yield return RamoDeFaturamento(literais);
    }

    /// <summary>O ramo de devolução (MontaSQLFATGER_DEVOLUCAO, UBase.pas:14221).</summary>
    private static string RamoDeDevolucao(Literais l) => string.Join("\n", new List<string>
    {
        Blocos.ProjecaoDevolucao,
        // tarefa 6: CFOP, %ICMS e Tributação acrescentam uma coluna cada aqui (R40; UBase.pas:14816-14821).
        Blocos.FromWhereDevolucao,
        Blocos.FiliaisNaDevolucao(l.Filiais),
        Blocos.DescargaDaDevolucao,
        Blocos.TiposDeVendaNaDevolucao(l.TiposVenda),
        Blocos.PeriodoNaDevolucao(l.Inicio, l.Fim),
        // tarefa 8 (e 9): os filtros e as restrições de acesso aqui, na ordem de UBase.pas:14910-14954
        // (R44-R46) — menos os de CFOP e %ICMS, que vão depois do CFOP de devolução (UBase.pas:14959-14963).
        Blocos.FimDoWhereDevolucao,
    });

    /// <summary>O ramo de faturamento (MontaSQLFATGER_FATURAMENTO, UBase.pas:13415).</summary>
    private static string RamoDeFaturamento(Literais l) => string.Join("\n", new List<string>
    {
        Blocos.ProjecaoFaturamento,
        // tarefa 6: CFOP, %ICMS e Tributação acrescentam uma coluna cada aqui (R40).
        Blocos.FromWhereFaturamento,
        Blocos.FiliaisNoFaturamento(l.Filiais),
        Blocos.SemClientesEspeciaisNoFaturamento(l.Filiais),
        Blocos.MeioDoWhereFaturamento,
        Blocos.TiposDeVendaNoFaturamento(l.TiposVenda),
        Blocos.PeriodoNoFaturamento(l.Inicio, l.Fim),
        // tarefa 8 (e 9): os filtros e as restrições de acesso aqui, na ordem de UBase.pas:14128-14176 (R44-R46).
        Blocos.FimDoWhereFaturamento,
    });

    /// <summary>
    /// O que este montador ainda não sabe montar. Cada linha sai quando a tarefa dona a
    /// implementar (PLANO_FATIA_1.md); sem a recusa, o pedido receberia o SQL do cenário-base e
    /// números errados, calado.
    /// </summary>
    private static void RecusarOQueAindaNaoMonta(PedidoRentabilidade p, AcessosDaRentabilidade a, bool temEstoque)
    {
        (bool Falta, string Oque)[] pendencias =
        [
            (temEstoque, "o bloco de estoque (tarefa 6)"),
            (p.Agrupamentos.Any(d => d.Chave is "cfop" or "icms" or "tributacao"),
                "as colunas de CFOP, %ICMS e Tributação na projeção dos ramos (tarefa 6)"),
            (p.Tipo != TipoAnalise.Faturamento, $"o tipo de análise {p.Tipo} (tarefa 7)"),
            (p.SoFaturado || p.SoNaoFaturado, "a situação da venda (tarefa 7)"),
            (p.ClienteEspecial != ClienteEspecial.Nao, $"o cliente especial {p.ClienteEspecial} (tarefa 7)"),
            (p.FCont, "o FCont (tarefa 7)"),
            (!p.DeduzirDevolucao, "a apuração sem deduzir a devolução (tarefa 7)"),
            (p.Ckt, "o CKT (tarefa 7)"),
            (p.TipoCliente is not null, "o tipo de cliente (tarefa 7)"),
            (p.Filtros.Count > 0, "os filtros de dimensão (tarefa 8)"),
            (p.FornecedorExclusivo, "o Exclusivo do fornecedor principal (sem medição: na Época o R27 saiu igual ao R26)"),
            (!a.TodosFornecedores || !a.TodosCompradores || !a.TodosRcas || !a.SupervisoresLiberados.Contains("9999"),
                "as restrições de fornecedor, comprador, RCA e supervisor da sessão (tarefa 9)"),
        ];
        var faltas = pendencias.Where(x => x.Falta).Select(x => x.Oque).ToList();
        if (faltas.Count > 0)
            throw new NotSupportedException($"O montador da Rentabilidade ainda não monta {string.Join("; ", faltas)}.");
    }

    /// <summary>
    /// As métricas que a sessão pode ver, na ordem da grade. O acesso de cada coluna é o do
    /// <see cref="CatalogoDeColunas"/>; a tarefa 9 pode mover esta regra para os acessos.
    /// </summary>
    private static IReadOnlyList<Coluna> ColunasDaGrade(AcessosDaRentabilidade a) =>
        // tarefa 6: com estoque, as de CatalogoDeColunas.Estoque, na posição da grade do R22.
        [.. CatalogoDeColunas.Metricas.Where(c => c.Acesso switch
        {
            null => true,
            15 => a.VeCusto,
            17 => a.VeDespesas,
            20 => a.VeEstoque,
            _ => throw new InvalidOperationException($"A coluna {c.Chave} pede o acesso {c.Acesso}, que o montador não conhece."),
        })];

    /// <summary>O %Desp com três casas e ponto, mantendo o zero à direita (R37: <c>46.660</c>).</summary>
    private static string Percentual(decimal p) => p.ToString("0.000", CultureInfo.InvariantCulture);

    /// <summary>Os valores do pedido já como texto de SQL (Foco da revisão nº 1: nada com a cultura da máquina).</summary>
    private sealed record Literais(string Filiais, string TiposVenda, string Inicio, string Fim)
    {
        public static Literais De(PedidoRentabilidade p) => new(
            string.Join(",", p.Filiais.Select(f => $"'{f}'")),
            string.Join(",", TiposDeVenda(p).Select(t => $"'{t.ToString(CultureInfo.InvariantCulture)}'")),
            Data(p.Inicio),
            Data(p.Fim));

        // Nenhum tipo marcado = os 15 do combo (UBase.pas:13429-13445: sTVSelect := sTV).
        private static IEnumerable<int> TiposDeVenda(PedidoRentabilidade p) =>
            p.TiposVenda.Count > 0 ? p.TiposVenda : Enumerable.Range(1, 15);

        private static string Data(DateOnly d) => d.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
    }
}
