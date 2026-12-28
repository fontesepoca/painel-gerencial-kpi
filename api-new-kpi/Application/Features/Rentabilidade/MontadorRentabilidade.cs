using System.Globalization;
using Blocos = Epoca.Kpi.Api.Application.Features.Rentabilidade.BlocosDaRentabilidade;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>O SQL montado — com os marcadores <c>@@…@@</c> ainda por expandir — e o que ele devolve.</summary>
/// <param name="Colunas">as métricas que a sessão pode ver, na ordem da grade
/// (<see cref="CatalogoDeColunas"/>). As de agrupamento são as <c>Colunas</c> das dimensões do pedido.</param>
/// <param name="TemEstoque">se o bloco de estoque entrou no SQL.</param>
/// <param name="EstoqueApuradoEm">a data do estoque que o SQL lê: "hoje", quando a data final está no mês corrente (<c>pcest</c>),
/// ou o último dia do mês da data final (<c>pchistest</c>); <c>null</c> sem o bloco de estoque.</param>
public sealed record ConsultaMontada(string Sql, IReadOnlyList<Coluna> Colunas, bool TemEstoque, DateOnly? EstoqueApuradoEm = null);

/// <summary>O que muda na montagem: o que é só tempo (<see cref="OpcoesDaRentabilidade"/>) e a regra da base que muda número.</summary>
/// <param name="PercentualNoSql">o %Desp que entra no LB_DE como literal; <c>null</c> sem o acesso 17 ou com
/// <paramref name="LbDeNaApi"/>.</param>
/// <param name="LbDeNaApi">o LB_DE sai do SQL (só com o acesso 17) e o chamador o calcula com o <see cref="LbMenosDespesas"/>; a
/// coluna continua nas <see cref="ConsultaMontada.Colunas"/>.</param>
/// <param name="Hint">o texto do hint do SELECT de faturamento, ou vazio.</param>
/// <param name="DescontaCbsIbs">a regra da base que desconta a CBS e o IBS (<see cref="CbsEIbs"/>). Desligada, o SQL é o da 9815.</param>
public sealed record OpcoesDaMontagem(decimal? PercentualNoSql, bool LbDeNaApi, string Hint, bool DescontaCbsIbs = false);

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
/// <para><b>Os acessos</b> (<see cref="AcessosDaRentabilidade"/>) entram no SQL como a 9815 os escreve: fornecedor (10), comprador (21),
/// RCA (22) e supervisor (PCLIB 7) viram restrições em cada ramo; o custo (15), as despesas (17) e o estoque (20) mudam as colunas.
/// O que o acesso <i>recusa</i> (FCont, CKT, fornecedor sem liberação) é do <see cref="AcessosDaRentabilidade.Permitir"/>: o montador
/// só aplica as restrições e, se o chamador lhe entregar um pedido que o <c>Permitir</c> recusaria, lança (erro de programação).</para>
/// </summary>
public static class MontadorRentabilidade
{
    /// <summary>O SQL com os marcadores @@…@@ ainda por expandir (RegrasDaBase.Aplicar).</summary>
    /// <param name="hoje">a data do servidor: decide se o estoque é o do mês corrente (<c>pcest</c>) ou o histórico
    /// (<c>pchistest</c>). Vem de fora para o montador continuar puro.</param>
    /// <param name="percentualDespesas">o %Desp do período (tarefa 10); <c>null</c> sem o acesso 17,
    /// e então o LB_DE sai <c>0</c>, como na 9815.</param>
    public static ConsultaMontada Montar(PedidoRentabilidade pedido, AcessosDaRentabilidade acessos, decimal? percentualDespesas, DateOnly hoje) =>
        Montar(pedido, acessos, hoje, new OpcoesDaMontagem(percentualDespesas, LbDeNaApi: false, Hint: ""));

    /// <summary>A mesma montagem, com as <see cref="OpcoesDaMontagem"/>. O <c>hoje</c> vem antes delas para um %Desp <c>null</c> na outra
    /// sobrecarga não ficar ambíguo.</summary>
    public static ConsultaMontada Montar(PedidoRentabilidade pedido, AcessosDaRentabilidade acessos, DateOnly hoje, OpcoesDaMontagem opcoes)
    {
        var permitido = acessos.Permitir(pedido);
        if (permitido.Falha)
            throw new InvalidOperationException($"O pedido não é permitido pelos acessos e devia ter sido recusado antes de montar: {permitido.Erro}");
        ConferirOPedido(pedido);
        // Os filtros que os acessos impõem (fornecedor, RCA, supervisor) substituem os do pedido, como na 9815.
        pedido = ComOsFiltrosDosAcessos(pedido, acessos);

        // O estoque entra quando nenhum agrupamento o esconde e a sessão tem o acesso 20 (UBase.pas:15703).
        var temEstoque = acessos.VeEstoque && pedido.Agrupamentos.All(d => !d.EscondeEstoque);

        // As colunas de agrupamento, na ordem fixa da grade, entram em quatro lugares: o SELECT
        // externo, o médio (com "A."), o agregador e o GROUP BY. É o sAgrupar/sAgruparA da 9815
        // (UBase.pas:15312-15708).
        var agrupar = pedido.Agrupamentos.SelectMany(d => d.Colunas).ToList();
        var colunas = string.Join(", ", agrupar);
        var literais = Literais.De(pedido, acessos);
        var lbDeNaApi = opcoes.LbDeNaApi && acessos.VeDespesas;

        var partes = new List<string?>
        {
            Blocos.SelectExterno,
            Blocos.AgrupamentoDoSelectExterno(colunas),
            Blocos.MetricasDoSelectExterno,
            temEstoque ? Blocos.EstoqueDoSelectExterno : null,
            // Sem o LB_DE depois dela, a lista do SELECT não pode terminar em vírgula.
            lbDeNaApi ? Blocos.MetricasFinaisDoSelectExterno.TrimEnd().TrimEnd(',') : Blocos.MetricasFinaisDoSelectExterno,
            // Com o acesso 17: PERC_LB - %Desp; a consulta do %Desp sem linha vira o literal '0' (sPercDesp := '0', UBase.pas:15293-15294).
            // Sem o acesso 17: "0 as LB_DE" (UBase.pas:15874-15877).
            lbDeNaApi ? null
                : acessos.VeDespesas
                    ? Blocos.LbMenosDespesas(opcoes.PercentualNoSql is { } desp ? Percentual(desp) : "0")
                    : Blocos.LbMenosDespesasSemPercentual,
            Blocos.RepasseDasContagens(pedido.Contagens),

            Blocos.SelectMedio,
            Blocos.AgrupamentoDoSelectMedio(string.Join(", ", agrupar.Select(c => "A." + c))),
            Blocos.MetricasDoSelectMedio,
            temEstoque ? Blocos.EstoqueDoSelectMedio : null,
            Blocos.MetricasFinaisDoSelectMedio,
            Blocos.RepasseDasContagens(pedido.Contagens),

            Blocos.Agregador,
            Blocos.AgrupamentoDoAgregador(colunas),
            Blocos.SomasDoAgregador,
            Blocos.ContagensDoAgregador(pedido.Contagens),
            temEstoque ? Blocos.EstoqueDoAgregador : null,
            Blocos.AberturaDosRamos,
            string.Join("\n" + Blocos.UniaoDosRamos + "\n", Ramos(pedido, literais, acessos, opcoes.Hint)),
            // O estoque é o último ramo; o RamoDeEstoque já traz o seu "union all" (R19, linhas 213-262).
            temEstoque ? RamoDeEstoque(pedido, literais, acessos, hoje) : null,
            Blocos.FechamentoDosRamos,
            Blocos.GroupBy(colunas),
            Blocos.FechamentoDoSelectMedio,

            // A "Evolução" (agrupar por Data) ordena pela data (UBase.pas:16497-16500; R36a).
            pedido.Agrupamentos.Any(d => d.Chave == CatalogoDeDimensoes.ChaveData) ? Blocos.OrdemPorData : Blocos.OrdemPorReceitaLiquida,
        };

        // Os blocos trazem a quebra de linha do arquivo-fonte (CRLF no Windows, LF no Docker); o SQL
        // sai igual nos dois.
        var sql = string.Join("\n", partes.Where(p => p is not null)).ReplaceLineEndings("\n");
        IEnumerable<Coluna> grade = ColunasDaGrade(acessos, temEstoque, pedido.Tipo);
        if (opcoes.DescontaCbsIbs) (sql, grade) = (CbsEIbs.Descontar(sql, porVenda: pedido.Tipo == TipoAnalise.Venda), CbsEIbs.DepoisDoSt(grade));
        IReadOnlyList<Coluna> metricas = [.. grade, .. pedido.Contagens.Select(CatalogoDaConta.ColunaDa)];
        return new ConsultaMontada(sql, metricas, temEstoque,
            temEstoque ? DataDoEstoque(pedido.Fim, hoje) : null);
    }

    /// <summary>
    /// A data do estoque que o <see cref="RamoDeEstoque"/> lê, pela mesma regra (UBase.pas:16217-16222): data final no mês e ano
    /// de hoje = <c>pcest</c>, o estoque de agora; senão, <c>pchistest</c> no último dia do mês da data final.
    /// </summary>
    private static DateOnly DataDoEstoque(DateOnly fim, DateOnly hoje) =>
        fim.Year == hoje.Year && fim.Month == hoje.Month
            ? hoje
            : new DateOnly(fim.Year, fim.Month, DateTime.DaysInMonth(fim.Year, fim.Month));

    /// <summary>
    /// Os ramos do UNION ALL, na ordem da 9815 (UBase.pas:16192-16206): a devolução, quando se deduz a devolução, e depois
    /// o faturamento (FATURAMENTO e RESULTADO) ou a venda (VENDA). O SÓ DEVOLUÇÃO não chama nenhum dos dois.
    /// </summary>
    private static IEnumerable<string> Ramos(PedidoRentabilidade pedido, Literais literais, AcessosDaRentabilidade acessos, string hint)
    {
        if (pedido.DeduzirDevolucao) yield return RamoDeDevolucao(pedido, literais, acessos);
        switch (pedido.Tipo)
        {
            case TipoAnalise.Faturamento or TipoAnalise.Resultado: yield return RamoDeFaturamento(pedido, literais, acessos, hint); break;
            case TipoAnalise.Venda: yield return RamoDeVenda(pedido, literais, acessos); break;
        }
    }

    /// <summary>O ramo de devolução (MontaSQLFATGER_DEVOLUCAO, UBase.pas:14221).</summary>
    private static string RamoDeDevolucao(PedidoRentabilidade p, Literais l, AcessosDaRentabilidade a)
    {
        var resultado = p.Tipo == TipoAnalise.Resultado;
        List<string?> partes =
        [
            Blocos.ProjecaoDevolucao(resultado, p.FCont),
            // O Tempo Real acrescenta uma coluna por dimensão marcada (R40; UBase.pas:14816-14821).
            .. p.Agrupamentos.Select(d => Blocos.ColunaDoTempoRealNaDevolucao(d.Chave)),
            Blocos.FromWhereDevolucao,
            // A devolução ignora o combo de cliente especial; o FCont não escreve a linha, e o APENAS usa o filtro
            // da venda (DIVERGENCIAS nº 4).
            p.FCont ? null : p.ClienteEspecial == ClienteEspecial.Apenas ? Blocos.SoClientesEspeciais(l.Filiais) : Blocos.SemClientesEspeciaisNaDevolucao,
            Blocos.FiliaisNaDevolucao(l.Filiais, resultado, l.FiliaisDaNota(resultado)),
            Blocos.DescargaDaDevolucao,
            // O FCont esconde o combo de tipo de venda e não filtra por ele (UBase.pas:14887).
            p.FCont ? null : Blocos.TiposDeVendaNaDevolucao(l.TiposVenda),
            Blocos.PeriodoNaDevolucao(l.Inicio, l.Fim),
            // Os filtros de dimensão, na ordem de UBase.pas:14910-14954 (R44-R46). As restrições de acesso (21 e 22) entram
            // no meio deles, depois do ramo de atividade (14923-14928).
            .. FiltrosDoRamo(p, Ramo.Devolucao, a),
            p.FCont ? null : Blocos.CfopDeDevolucao,
            // O CFOP e o %ICMS da tela vêm depois do CFOP fixo (14959-14963); com o FCont o CFOP da tela é a lista de saída.
            .. CfopEIcmsDaTela(p, Ramo.Devolucao),
            p.TipoCliente is { } tipo ? Blocos.TipoDeClienteNaDevolucao(tipo) : null,
            SituacaoDaVenda(p) is { } sit ? Blocos.SituacaoNaDevolucao(sit) : null,
            Blocos.FechamentoDaDevolucao,
        ];
        return string.Join("\n", partes.Where(x => x is not null));
    }

    /// <summary>O ramo de faturamento (MontaSQLFATGER_FATURAMENTO, UBase.pas:13415).</summary>
    private static string RamoDeFaturamento(PedidoRentabilidade p, Literais l, AcessosDaRentabilidade a, string hint)
    {
        var resultado = p.Tipo == TipoAnalise.Resultado;
        List<string?> partes =
        [
            Blocos.ProjecaoFaturamento(resultado, p.FCont, p.Ckt, hint),
            // O Tempo Real acrescenta uma coluna por dimensão marcada (R40).
            .. p.Agrupamentos.Select(d => Blocos.ColunaDoTempoRealNoFaturamento(d.Chave)),
            Blocos.FromWhereFaturamento,
            Blocos.FiliaisNoFaturamento(l.Filiais, resultado, l.FiliaisDaNota(resultado)),
            // Cliente especial no faturamento (UBase.pas:14061-14085): o FCont ignora; SIM não escreve; NÃO tira os
            // mostra_dre = 'N'; APENAS deixa só eles.
            p.FCont ? null : p.ClienteEspecial switch
            {
                ClienteEspecial.Nao => Blocos.SemClientesEspeciaisNoFaturamento(l.Filiais),
                ClienteEspecial.Apenas => Blocos.SoClientesEspeciais(l.Filiais),
                _ => null,
            },
            Blocos.MeioDoWhereFaturamento,
            // O CFOP de venda e o tipo de venda saem com o FCont (UBase.pas:14100-14106).
            p.FCont ? null : Blocos.CfopDeVenda,
            p.FCont ? null : Blocos.TiposDeVendaNoFaturamento(l.TiposVenda),
            Blocos.PeriodoNoFaturamento(l.Inicio, l.Fim),
            // Os filtros de dimensão, na ordem de UBase.pas:14128-14176 (R44-R46). As restrições de acesso (21 e 22) entram
            // no meio deles, depois do ramo de atividade (14140-14145). O CFOP e o %ICMS da tela são os últimos
            // (14173-14176); com o FCont a lista de saída é o CFOP da tela.
            .. FiltrosDoRamo(p, Ramo.Faturamento, a),
            .. CfopEIcmsDaTela(p, Ramo.Faturamento),
            p.TipoCliente is { } tipo ? Blocos.TipoDeClienteNoFaturamento(tipo) : null,
            p.FCont ? null : Blocos.SecaoSemCustoNoFaturamento,
            // A situação da venda não entra aqui: ela só vale no tipo Venda (UBase.pas:22459), que não chama o faturamento.
            Blocos.FechamentoDoFaturamento,
        ];
        return string.Join("\n", partes.Where(x => x is not null));
    }

    /// <summary>O ramo de venda (MontaSQLFATGER_VENDA em Tempo Real, UBase.pas:12562).</summary>
    private static string RamoDeVenda(PedidoRentabilidade p, Literais l, AcessosDaRentabilidade a)
    {
        List<string?> partes =
        [
            Blocos.ProjecaoVenda(p.FCont),
            Blocos.FromWhereVenda,
            Blocos.FiliaisNaVenda(l.Filiais),
            Blocos.PedidosNaoCancelados,
            p.FCont ? null : Blocos.ClientesEspeciaisNaVenda(p.ClienteEspecial, l.Filiais),
            p.FCont ? null : Blocos.TiposDeVendaNaVenda(l.TiposVenda),
            Blocos.PeriodoNaVenda(l.Inicio, l.Fim),
            // Os filtros de dimensão, na ordem de UBase.pas:13237-13302 (a venda não tem CFOP nem %ICMS). As
            // restrições de acesso (21 e 22) entram no meio deles, depois do ramo de atividade (13268-13273).
            .. FiltrosDoRamo(p, Ramo.Venda, a),
            p.TipoCliente is { } tipo ? Blocos.TipoDeClienteNaVenda(tipo) : null,
            SituacaoDaVenda(p) is { } sit ? Blocos.SituacaoNaVenda(sit) : null,
            Blocos.FechamentoDaVenda,
        ];
        return string.Join("\n", partes.Where(x => x is not null));
    }

    // ── Filtros por dimensão ──────────────────────────────────────────────────────────────────────

    /// <summary>
    /// A ORDEM FIXA em que a 9815 escreve os filtros de código nos ramos de devolução, faturamento e venda (UBase.pas:14910-14954,
    /// 14128-14176 e 13237-13302): pedido, NF, produto, ramo de atividade, [acessos 21 e 22], comprador,
    /// fornecedor principal, fornecedor, cliente principal, cliente, praça, região, rota, cidade, GG, GA e RCA. Não é a do catálogo
    /// nem a do pedido. O CFOP e o %ICMS vêm depois, em <see cref="CfopEIcmsDaTela"/>.
    /// </summary>
    private static readonly string[] OrdemDosFiltros =
    [
        "pedido", "nf", "produto", "ramo", "comprador", "fornecprinc", "fornecedor", "clienteprinc", "cliente",
        "praca", "regiao", "rota", "cidade", "gg", "ga", "rca",
    ];

    /// <summary>A ordem dos filtros no ramo de estoque (UBase.pas:16444-16461): só estes quatro chegam ao <c>pchistest</c>.</summary>
    private static readonly string[] OrdemDosFiltrosNoEstoque = ["produto", "comprador", "fornecedor", "fornecprinc"];

    /// <summary>
    /// A linha <c>AND coluna IN (códigos)</c> do filtro <paramref name="chave"/> no <paramref name="ramo"/>, ou <c>null</c> se o
    /// pedido não o traz ou se a 9815 não filtra a dimensão naquele ramo (a coluna vem do <see cref="CatalogoDeDimensoes"/>).
    /// Pedido e NF levam <c>=</c> quando há um código só: na 9815 o campo é único (<c>= edPedFatVen.Text</c>); com dois ou
    /// mais, a web usa <c>IN</c> — a 9815 não aceita lista ali, então nenhum número diverge.
    /// Lista acima de <see cref="PedidoRentabilidade.MaximoDeCodigos"/> (só as do banco: PCLIB e Exclusivo) sai em blocos,
    /// <c>AND (coluna IN (…) OR coluna IN (…))</c>: o Oracle recusa a lista maior.
    /// </summary>
    private static string? LinhaDoFiltro(PedidoRentabilidade p, Ramo ramo, string chave)
    {
        if (!p.Filtros.TryGetValue(chave, out var codigos)) return null;
        if (!CatalogoDeDimensoes.Por(chave)!.ExpressaoDoFiltro.TryGetValue(ramo, out var expressao)) return null;
        if (codigos.Count > PedidoRentabilidade.MaximoDeCodigos)
        {
            var blocos = codigos.Chunk(PedidoRentabilidade.MaximoDeCodigos).Select(b => $"{expressao} IN ({string.Join(",", b)})");
            return $"{Recuo(ramo, chave)}AND ({string.Join(" OR ", blocos)})";
        }
        var lista = string.Join(",", codigos);
        var igual = chave is "pedido" or "nf" && codigos.Count == 1;
        return $"{Recuo(ramo, chave)}AND {expressao} {(igual ? "= " + lista : $"IN ({lista})")}";
    }

    /// <summary>O recuo do fonte (a 9815 indenta cada bloco como quer; o golden ignora, mas o SQL fica parecido com o do monitor).</summary>
    private static string Recuo(Ramo ramo, string chave) => (ramo, chave) switch
    {
        (Ramo.Faturamento, "pedido" or "nf" or "produto" or "ramo" or "acesso") => new string(' ', 25),
        (Ramo.Devolucao or Ramo.Venda, "pedido" or "nf" or "produto") => "  ",
        (Ramo.Estoque, "produto") => "   ",
        (Ramo.Estoque, _) => "  ",
        _ => " ",
    };

    /// <summary>
    /// Os filtros de código de um ramo de devolução, faturamento ou venda, na ordem da 9815, com as restrições dos acessos 21 e 22
    /// logo antes do filtro de comprador (<see cref="RestricoesDeAcesso"/>).
    /// </summary>
    private static IEnumerable<string> FiltrosDoRamo(PedidoRentabilidade p, Ramo ramo, AcessosDaRentabilidade a) =>
        FiltrosComAcessos(p, ramo, a, OrdemDosFiltros);

    private static IEnumerable<string> FiltrosComAcessos(PedidoRentabilidade p, Ramo ramo, AcessosDaRentabilidade a, string[] ordem)
    {
        foreach (var chave in ordem)
        {
            if (chave == "comprador")
                foreach (var restricao in RestricoesDeAcesso(ramo, a)) yield return restricao;
            if (LinhaDoFiltro(p, ramo, chave) is { } linha) yield return linha;
        }
    }

    /// <summary>
    /// As restrições dos acessos 21 e 22, que a 9815 escreve entre o ramo de atividade (ou o produto, no estoque) e o filtro de
    /// comprador, em cada ramo (UBase.pas:13268-13273, 14140-14145, 14923-14928 e 16450-16452):
    /// sem o 21, <c>COMPR.matricula = matrícula</c>; sem o 22, o código de RCA da sessão na coluna do RCA do ramo —
    /// <c>PED.CodUsur</c> na venda, <c>NFS.CODUSUR</c> no faturamento e <c>NFE.CODUSURDEVOL</c> na devolução. O estoque só tem a do 21.
    /// Usuário que não é RCA: o <c>sCodUsuarioComoRCA</c> vem de <c>nvl(codusur,0)</c> (UBase.pas:26310, 26314), nunca vazio; sai
    /// <c>= 0</c> e <c>IN (0)</c>, SQL válido que não acha linha. O <c>-1</c> de UBase.pas:15776-15777 é código morto.
    /// </summary>
    private static IEnumerable<string> RestricoesDeAcesso(Ramo ramo, AcessosDaRentabilidade a)
    {
        if (!a.TodosCompradores)
            yield return $"{Recuo(ramo, "acesso")}AND COMPR.matricula = {a.Matricula.ToString(CultureInfo.InvariantCulture)}";
        if (!a.TodosRcas && ramo != Ramo.Estoque)
        {
            var coluna = ramo switch { Ramo.Venda => "PED.CodUsur", Ramo.Faturamento => "NFS.CODUSUR", _ => "NFE.CODUSURDEVOL" };
            yield return $"{Recuo(ramo, "acesso")}AND {coluna} = {CodigoDeRcaDaSessao(a)}";
        }
    }

    private static string CodigoDeRcaDaSessao(AcessosDaRentabilidade a) =>
        a.CodUsur.ToString(CultureInfo.InvariantCulture);

    /// <summary>
    /// Os filtros que os acessos impõem ao pedido, na ordem em que a 9815 os aplica no Apurar. Cada um <b>substitui</b> o que o
    /// usuário digitou no campo, não se soma a ele:
    /// <list type="number">
    /// <item>acesso 10 ausente: o campo de fornecedor é limpo e recebe os do PCLIB 3 (UBase.pas:15045-15060);</item>
    /// <item>acesso 22 ausente: o campo de RCA recebe o código do usuário, <c>0</c> se não for RCA (15773-15781);</item>
    /// <item>PCLIB 7 sem o 9999 <b>e o campo de RCA vazio</b>: o campo de GA é limpo e recebe os supervisores liberados
    /// (15785-15807). Com o acesso 22 ausente o RCA nunca está vazio, e com um RCA digitado também não: a restrição
    /// só vale sem filtro de RCA (levantamento §10 nº 16, defeito reproduzido). Lista de supervisores vazia = campo vazio = sem filtro.</item>
    /// </list>
    /// Os filtros de fornecedor e GA são os dos ramos comuns (<c>PROD.codfornec IN</c>, <c>GA.CODSUPERVISOR IN</c>): o trecho
    /// <c>CODGA IN (SELECT PCLIB…)</c> do fonte (15787) vai para um <c>sWhere</c> que nenhum ramo escreve (<c>SQL.Add(psWhere)</c> está
    /// comentado em 13341, 14210).
    /// </summary>
    private static PedidoRentabilidade ComOsFiltrosDosAcessos(PedidoRentabilidade pedido, AcessosDaRentabilidade a)
    {
        foreach (var c in a.FornecedoresLiberados.Concat(a.SupervisoresLiberados))
            if (c.Length == 0 || !c.All(char.IsAsciiDigit))
                throw new ArgumentException($"Código liberado inválido nos acessos: \"{c}\". O valor entra no SQL por texto.", nameof(a));

        var filtros = new Dictionary<string, IReadOnlyList<string>>(pedido.Filtros);
        if (!a.TodosFornecedores) filtros["fornecedor"] = a.FornecedoresLiberados;
        if (!a.TodosRcas) filtros["rca"] = [CodigoDeRcaDaSessao(a)];
        if (!a.TodosSupervisores && !filtros.ContainsKey("rca"))
        {
            if (a.SupervisoresLiberados.Count > 0) filtros["ga"] = a.SupervisoresLiberados; else filtros.Remove("ga");
        }
        return pedido with { Filtros = filtros };
    }

    /// <summary>
    /// O CFOP e o %ICMS da tela, nessa ordem (UBase.pas:14173-14176 e 14959-14963). Na 9815 o campo de CFOP é UM só: o FCont o preenche
    /// com a lista de CFOPs de saída (UBase.pas:22687) e o usuário pode editá-lo (23733-23738). Por isso, com um filtro de CFOP no
    /// pedido, ele ocupa a posição e a lista do FCont não entra; sem filtro, com o FCont, entra a lista. Fora do FCont, o CFOP
    /// da tela se soma aos CFOPs fixos do ramo. A venda não os filtra.
    /// </summary>
    private static IEnumerable<string> CfopEIcmsDaTela(PedidoRentabilidade p, Ramo ramo)
    {
        if (LinhaDoFiltro(p, ramo, CatalogoDeDimensoes.ChaveCfop) is { } cfop) yield return cfop;
        else if (p.FCont) yield return Blocos.CfopDeSaidaDoFCont;
        if (LinhaDoFiltro(p, ramo, CatalogoDeDimensoes.ChaveIcms) is { } icms) yield return icms;
    }

    /// <summary>
    /// O ramo de estoque com os filtros que o <c>pchistest</c> recebe (UBase.pas:16444-16474): produto, comprador, fornecedor e
    /// fornecedor principal, e o CFOP, que no estoque é uma subconsulta no PCMOV (o mesmo campo de CFOP do FCont).
    /// RCA, pedido, NF, cliente, ramo, praça, região, rota, cidade, GG, GA e %ICMS NÃO chegam ao estoque.
    /// </summary>
    private static string RamoDeEstoque(PedidoRentabilidade p, Literais l, AcessosDaRentabilidade a, DateOnly hoje)
    {
        // UBase.pas:16217-16222: o estoque é do mês da data final; se esse é o mês e o ano de hoje, a 9815 lê pcest (sem data).
        // Senão, EST.DATA é o último dia do mês, escrito com IntToStr: sem zero à esquerda ('30/9/2026').
        var fim = p.Fim;
        var atual = fim.Year == hoje.Year && fim.Month == hoje.Month;
        var dataDoEstoque = string.Create(CultureInfo.InvariantCulture, $"{DateTime.DaysInMonth(fim.Year, fim.Month)}/{fim.Month}/{fim.Year}");
        // O acesso 21 entra depois do produto e antes do comprador (UBase.pas:16445-16454).
        var filtros = FiltrosComAcessos(p, Ramo.Estoque, a, OrdemDosFiltrosNoEstoque).ToList();
        var cfops = p.Filtros.TryGetValue(CatalogoDeDimensoes.ChaveCfop, out var tela) ? string.Join(",", tela)
            : p.FCont ? Blocos.ListaDosCfopsDeSaidaDoFCont : null;
        return Blocos.RamoDeEstoque(l.Fim, l.Filiais, l.Inicio, filtros.Count > 0 ? string.Join("\n", filtros) : null, cfops, p.FCont, dataDoEstoque, atual);
    }

    /// <summary>
    /// O pedido é um record público e pode ser montado sem passar pelo <see cref="PedidoRentabilidade.De"/>; os filtros entram no
    /// SQL por texto, então o montador confere o que lhe cabe: só dígitos (e o ponto do %ICMS), só dimensões que filtram,
    /// só as que têm lugar na ordem da 9815. E recusa o que o <c>De</c> teria recusado ou resolvido antes.
    /// </summary>
    private static void ConferirOPedido(PedidoRentabilidade p)
    {
        if (p.Tipo == TipoAnalise.SoDevolucao && !p.DeduzirDevolucao)
            throw new ArgumentException("Só devolução sem deduzir a devolução não tem ramo a apurar: o PedidoRentabilidade.De recusa o pedido.", nameof(p));
        if (p.FornecedorExclusivo)
            throw new InvalidOperationException(
                "O Exclusivo do fornecedor principal precisa ser resolvido antes de montar: na 9815 ele só preenche o filtro com a tabela " +
                "tab_ger_fornec_exclusivo; o serviço lê a tabela e chama PedidoRentabilidade.ComExclusivoResolvido.");

        foreach (var (chave, codigos) in p.Filtros)
        {
            var d = CatalogoDeDimensoes.Por(chave) ?? throw new ArgumentException($"Filtro de dimensão desconhecida: \"{chave}\".", nameof(p));
            if (d.Filtro == TipoDeFiltro.Nenhum) throw new ArgumentException($"A dimensão \"{chave}\" não tem filtro.", nameof(p));
            if (!OrdemDosFiltros.Contains(chave) && chave is not (CatalogoDeDimensoes.ChaveCfop or CatalogoDeDimensoes.ChaveIcms))
                throw new ArgumentException($"O filtro \"{chave}\" não tem lugar na ordem de filtros da 9815.", nameof(p));
            if (codigos.Count == 0) throw new ArgumentException($"O filtro \"{chave}\" não tem nenhum código.", nameof(p));
            foreach (var c in codigos)
                if (!(d.Filtro == TipoDeFiltro.Decimal ? SoDecimal(c) : c.Length > 0 && c.All(char.IsAsciiDigit)))
                    throw new ArgumentException($"Código inválido no filtro \"{chave}\": \"{c}\". O valor entra no SQL por texto.", nameof(p));
        }
    }

    // O %ICMS já vem reescrito com ponto pelo De: dígitos, com no máximo uma parte decimal. \z, e não $, que aceita uma quebra de linha no fim.
    private static bool SoDecimal(string c) => System.Text.RegularExpressions.Regex.IsMatch(c, @"^[0-9]+(\.[0-9]+)?\z");

    /// <summary>
    /// A situação da venda como a 9815 a lê: o combo só vale no tipo Venda (<c>ckcbSitVenFatVen.Enabled</c>,
    /// UBase.pas:22459). <c>true</c> = só faturado, <c>false</c> = só não faturado, <c>null</c> = sem filtro.
    /// </summary>
    private static bool? SituacaoDaVenda(PedidoRentabilidade p) =>
        p.Tipo != TipoAnalise.Venda ? null : p.SoFaturado ? true : p.SoNaoFaturado ? false : null;

    /// <summary>
    /// As métricas que a sessão pode ver, na ordem da grade. O acesso de cada coluna é o do
    /// <see cref="CatalogoDeColunas"/>: sem o 15 saem CMV, CMV Dev., CMV Liq., LB, %LB e %MKP (UBase.pas:12351-12364); sem o 17,
    /// o %LB−%DE; sem o 20, o estoque. Com VENDA e SÓ DEVOLUÇÃO as quantidades são as da venda (<c>QDE CX Ven.</c>,
    /// <c>QDE Ven.</c>; UBase.pas:12215-12232 troca o rótulo quando o tipo não é o 0 nem o 3; R02).
    /// </summary>
    private static IReadOnlyList<Coluna> ColunasDaGrade(AcessosDaRentabilidade a, bool temEstoque, TipoAnalise tipo)
    {
        var daVenda = tipo is TipoAnalise.Venda or TipoAnalise.SoDevolucao;
        var metricas = CatalogoDeColunas.Metricas.Select(c => daVenda && c.Chave is CatalogoDeColunas.ChaveQdeCx or "QDE"
                ? c with { Rotulo = c.Rotulo.Replace(" Fat.", " Ven.", StringComparison.Ordinal) }
                : c)
            .Where(c => c.Acesso switch
        {
            null => true,
            15 => a.VeCusto,
            17 => a.VeDespesas,
            20 => a.VeEstoque,
            _ => throw new InvalidOperationException($"A coluna {c.Chave} pede o acesso {c.Acesso}, que o montador não conhece."),
        }).ToList();
        return temEstoque ? [.. ComEstoque(metricas)] : metricas;
    }

    /// <summary>
    /// A grade com o estoque, como a 9815 a exporta (R19, R22): <c>Vl.Estoque</c> e <c>% P. Est.</c> abrem a
    /// grade, com o <c>QDE CX Fat.</c> entre os dois, e o <c>QDE Est.</c> vem logo depois do <c>QDE BNF</c>.
    /// </summary>
    private static IEnumerable<Coluna> ComEstoque(List<Coluna> metricas)
    {
        var (valor, quantidade, percentual) = (CatalogoDeColunas.Estoque[0], CatalogoDeColunas.Estoque[1], CatalogoDeColunas.Estoque[2]);
        var caixas = metricas.Single(c => c.Chave == CatalogoDeColunas.ChaveQdeCx);
        yield return valor;
        yield return caixas;
        yield return percentual;
        foreach (var c in metricas)
        {
            if (c.Chave == CatalogoDeColunas.ChaveQdeCx) continue;
            yield return c;
            if (c.Chave == CatalogoDeColunas.ChaveQdeBnf) yield return quantidade;
        }
    }

    /// <summary>O %Desp com três casas e ponto, mantendo o zero à direita (R37: <c>46.660</c>).</summary>
    private static string Percentual(decimal p) => p.ToString("0.000", CultureInfo.InvariantCulture);

    /// <summary>Os valores do pedido já como texto de SQL (Foco da revisão nº 1: nada com a cultura da máquina).</summary>
    private sealed record Literais(string Filiais, string TiposVenda, string Inicio, string Fim, IReadOnlyList<string> FiliaisLiberadas)
    {
        public static Literais De(PedidoRentabilidade p, AcessosDaRentabilidade a) => new(
            string.Join(",", p.Filiais.Select(FilialSoComDigitos)),
            string.Join(",", TiposDeVenda(p).Select(t => $"'{t.ToString(CultureInfo.InvariantCulture)}'")),
            Data(p.Inicio),
            Data(p.Fim),
            a.FiliaisLiberadas);

        /// <summary>
        /// A filial da NOTA no tipo RESULTADO: as filiais liberadas ao usuário (DIVERGENCIAS nº 3, opção C). A 9815 filtra só pela
        /// filial do RCA e deixa passar a nota de qualquer filial; a web acrescenta esta linha. Sem nenhuma filial liberada o
        /// usuário nem entraria na rotina: o chamador devia tê-lo barrado, e o montador lança.
        /// </summary>
        public string FiliaisDaNota(bool resultado)
        {
            if (!resultado) return Filiais;
            if (FiliaisLiberadas.Count == 0)
                throw new InvalidOperationException("O tipo RESULTADO limita a filial da nota às filiais liberadas ao usuário (DIVERGENCIAS nº 3), e a lista veio vazia.");
            return string.Join(",", FiliaisLiberadas.Select(FilialSoComDigitos));
        }

        // O pedido é um record público e pode ser montado sem passar pelo De(): o código de filial entra
        // no SQL por texto, então é conferido aqui também.
        private static string FilialSoComDigitos(string f) =>
            f.Length > 0 && f.All(char.IsAsciiDigit)
                ? $"'{f}'"
                : throw new ArgumentException($"Código de filial inválido: \"{f}\". Filial é só dígito: o valor entra no SQL por texto.", "filiais");

        // Nenhum tipo marcado = os 15 do combo (UBase.pas:13429-13445: sTVSelect := sTV).
        private static IEnumerable<int> TiposDeVenda(PedidoRentabilidade p) =>
            p.TiposVenda.Count > 0 ? p.TiposVenda : Enumerable.Range(1, 15);

        private static string Data(DateOnly d) => d.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
    }
}
