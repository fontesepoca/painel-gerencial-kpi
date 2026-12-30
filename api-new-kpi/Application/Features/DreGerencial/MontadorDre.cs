using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Application.Features.DreGerencial;

/// <summary>
/// Monta o DRE a partir das três consultas já validadas: estrutura, despesas e faturamento.
/// Não toca no banco — é lógica pura, e é aqui que mora a aritmética da rotina.
///
/// <para>Todas as regras foram verificadas contra exportações de parâmetros conhecidos
/// (`docs/rotinas/9815-dre-gerencial/ESPECIFICACAO.md` §5, §9, §10 e §12).</para>
/// </summary>
public static class MontadorDre
{
    private const string ReceitaBruta = "(+) RECEITA BRUTA";
    private const string AbatDesc = "(-) ABAT./DESC.";
    private const string Devolucao = "(-) DEVOLUCAO";
    private const string St = "(-) ST";
    private const string Pis = "(-) PIS";
    private const string Cofins = "(-) COFINS";
    private const string ReceitaLiquida = "(=) RECEITAS LIQUIDAS";
    private const string CmvLiq = "(=) CMV LIQ.";
    private const string LucroBruto = "LUCRO BRUTO";
    private const string SubTotal = "SUB-TOTAL -> DESPESAS OPERACIONAIS";
    private const string ResultadoOperacional = "RESULTADO OPERACIONAL";
    private const string TotalDespesas = "TOTAL DAS DESPESAS";
    private const string LucroLiquido = "LUCRO LIQUIDO";
    private const string SubtotalPositivo = "SUBTOTAL POSITIVO";

    /// <summary>
    /// A identidade de uma linha do cadastro: <c>chave|AntesRoAntesLlAntesLf</c> — a mesma
    /// string que <see cref="GerarChavesOrdem"/> monta.
    ///
    /// <para><b>Por que não pelo rótulo.</b> Até 14/09/2026 as duas regras abaixo casavam o
    /// nome da linha, e isso é frágil por dois motivos medidos naquele dia:</para>
    ///
    /// <list type="bullet">
    ///   <item>os rótulos vêm de cadastros <b>diferentes</b> em cada dimensão — de
    ///   `PCCONTA.CONTA` em Conta Gerencial e de `PCCENTROCUSTO.DESCRICAO` em C. Custo
    ///   Principal. Renomear um sem o outro desliga a regra em silêncio;</item>
    ///   <item>`VERBAS MARGEM` está cadastrada com espaço não separável, e
    ///   `INDENIZACAO DE MERC. VENC. E AVARIA` convive com uma conta `Indenizacao` de nome
    ///   parecido. Texto de cadastro é terreno movediço; código não é.</item>
    /// </list>
    ///
    /// <para><b>A chave sozinha também não basta.</b> `RATEIO DESP. CORPORATIVAS` tem a
    /// mesma chave (96) nas duas ocorrências dele, operacional e pós-operacional. São as
    /// flags que separam uma da outra.</para>
    /// </summary>
    private static string Identidade(LinhaEstruturaDre e) =>
        $"{e.CodGruConta}|{e.AntesRo}{e.AntesLl}{e.AntesLf}";

    /// <summary>
    /// Os flags que uma chave passa a ter depois da subida — <c>'S'</c> nos três para quem
    /// está em <c>RegrasDaBase.ContasSubidasParaOperacional</c>, e os originais para todo o resto.
    ///
    /// <para><b>Tem de ser aplicada nos DOIS lados do casamento</b>, na estrutura e no índice
    /// das despesas. A tupla <c>(chave, AntesRo, AntesLl, AntesLf)</c> é o que liga uma à
    /// outra: reescrever só a estrutura faria a busca procurar <c>3000067|SSS</c> onde a
    /// despesa gravou <c>3000067|NNN</c>, e a linha apareceria <b>zerada</b> — com a tela
    /// inteira parecendo correta.</para>
    /// </summary>
    private static (string Ro, string Ll, string Lf) FlagsDepoisDaSubida(
        IReadOnlySet<string> subidas, string chave, string ro, string ll, string lf) =>
        subidas.Contains(chave) ? ("S", "S", "S") : (ro, ll, lf);

    /// <summary>
    /// A linha onde uma despesa cai: a tupla <c>(chave, AntesRo, AntesLl, AntesLf)</c> que
    /// a estrutura vai procurar.
    ///
    /// <para><b>Despesa de conta subida, fora da Conta Gerencial</b> (<see
    /// cref="DespesaDre.ContaSubida"/> preenchida): o SQL já a entregou com a chave da análise
    /// — o centro principal, o centro, o grupo — e as flags operacionais. Ela fica nessa linha
    /// <b>se a estrutura tem a linha operacional daquela chave</b>; senão volta para a linha
    /// da própria conta. Pedido do cliente em 08/10/2026: a conta se distribui como as
    /// demais, e o que não acha lugar não pode sumir do Sub-Total.</para>
    ///
    /// <para>Todo o resto passa por <see cref="FlagsDepoisDaSubida"/>, como antes.</para>
    /// </summary>
    private static (string Chave, string Ro, string Ll, string Lf) Destino(
        DespesaDre d,
        IReadOnlySet<string> subidas,
        IReadOnlySet<string> operacionaisDaEstrutura,
        IReadOnlySet<string> descidas,
        IReadOnlySet<string> subidasDoPos)
    {
        if (d.ContaSubida is not null)
        {
            return operacionaisDaEstrutura.Contains(d.GrupoConta)
                ? (d.GrupoConta, "S", "S", "S").DepoisDaDescida(descidas)
                : (d.ContaSubida, "S", "S", "S");
        }

        var (ro, ll, lf) = FlagsDepoisDaSubida(subidas, d.GrupoConta, d.AntesRo, d.AntesLl, d.AntesLf);
        return (d.GrupoConta, ro, ll, lf).DepoisDaDescida(descidas).DepoisDaSubidaDoPos(subidasDoPos);
    }

    /// <summary>
    /// <b>Espelho de <see cref="SubirDoPosOperacional"/></b>: a chave que está em
    /// <c>RegrasDaBase.PosOperacionaisAntesDoSubTotal</c> e é pós-operacional (<c>NSS</c>)
    /// passa a <c>SSS</c>, os mesmos flags que a estrutura recebe. Tem de valer nos DOIS lados
    /// do casamento, senão a linha aparece zerada — ver <see cref="FlagsDepoisDaSubida"/>.
    /// </summary>
    private static (string Chave, string Ro, string Ll, string Lf) DepoisDaSubidaDoPos(
        this (string Chave, string Ro, string Ll, string Lf) t, IReadOnlySet<string> subidasDoPos) =>
        subidasDoPos.Contains(t.Chave) && t is { Ro: "N", Ll: "S", Lf: "S" }
            ? (t.Chave, "S", "S", "S")
            : t;

    /// <summary>
    /// <b>Espelho de <see cref="DescerParaPosOperacional"/></b>: a chave que está em
    /// <c>RegrasDaBase.CentrosDepoisDoOperacional</c> e é operacional (<c>SSS</c>) passa a
    /// <c>NSS</c>, os mesmos flags que a estrutura recebe. Tem de valer nos DOIS lados do
    /// casamento, senão a linha aparece zerada — ver <see cref="FlagsDepoisDaSubida"/>.
    /// </summary>
    private static (string Chave, string Ro, string Ll, string Lf) DepoisDaDescida(
        this (string Chave, string Ro, string Ll, string Lf) t, IReadOnlySet<string> descidas) =>
        descidas.Contains(t.Chave) && t is { Ro: "S", Ll: "S", Lf: "S" }
            ? (t.Chave, "N", "S", "S")
            : t;

    /// <summary>
    /// As linhas de crédito que sobem para logo abaixo do `LUCRO BRUTO` — ver
    /// <see cref="PromoverCreditos"/>. Só em C. Custo Principal, onde a chave é o centro de
    /// custo principal:
    ///
    /// <list type="bullet">
    ///   <item><c>9601|NSS</c> — `RATEIO DESP. CORPORATIVAS`, a ocorrência dos créditos. A
    ///   operacional é <c>9601|SSS</c> e <b>não</b> sobe;</item>
    ///   <item><c>9001|NSS</c> — `VERBAS MARGEM`.</item>
    /// </list>
    ///
    /// <para><b>Eram <c>96</c> e <c>90</c> até 22/09/2026</b>, quando a chave da dimensão
    /// deixou de ser o centro de custo de dois dígitos e passou a ser a conta principal —
    /// o código inteiro do centro sem ponto. Trocar a chave lá e esquecer aqui não quebra
    /// nada: as identidades simplesmente deixam de casar, os créditos param de subir e o
    /// relatório sai com outra cara, sem erro nenhum. Foi o que aconteceu com a entrada da
    /// indenização em <see cref="InformativasPorPedido"/>, e quem percebeu foi a dc34.</para>
    /// </summary>
    private static readonly HashSet<string> CreditosPromovidos = ["9601|NSS", "9001|NSS"];

    /// <summary>
    /// As contas que sobem do bloco informativo para as <b>despesas operacionais</b> —
    /// passam a somar no <c>Sub-Total -> Despesas Operacionais</c> e, por ele, no
    /// <c>RESULTADO OPERACIONAL</c> e no <c>LUCRO LIQUIDO</c>.
    ///
    /// <list type="bullet">
    ///   <item><c>3000067</c> — <c>Manutencao De Veiculos</c>;</item>
    ///   <item><c>3000080</c> — <c>PNEUS E CAMARAS</c>.</item>
    /// </list>
    ///
    /// <para><b>Pedido do Gabriel em 25/09/2026.</b> As duas estavam depois do
    /// <c>LUCRO LIQUIDO</c> com <c>AntesLl = 'N'</c>, que é a marca de quem não entra em
    /// totalizador nenhum. <b>Isto muda o lucro</b>, e por isso é divergência com a 9815 —
    /// ver <c>docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md §14</c>.</para>
    ///
    /// <para><b>A chave é a conta, e é a mesma nas quatro dimensões.</b> O SQL escolhe a
    /// chave com <c>decode(AntesLF,'N', CODCONTA, codgrupo/codccprinc)</c>, e como as duas
    /// chegam aqui com <c>AntesLF = 'N'</c> vindas do banco, a chave já é a conta em toda
    /// dimensão. A promoção acontece <b>depois</b> disso, neste arquivo, então elas
    /// continuam sendo linha própria em vez de se dissolverem no grupo ou no centro de
    /// custo — que é o que o pedido descreve.</para>
    ///
    /// <para><b>Por que aqui e não no SQL.</b> A classificação nasce de <c>EPCPARDRE</c>,
    /// tabela do Winthor compartilhada com a 9815: mexer nela mudaria a rotina antiga junto.
    /// E a alternativa de abrir exceção no SQL custaria a mesma emenda em <b>32 pontos</b>
    /// — quatro dimensões × três flags, mais estrutura e detalhamento. É o mesmo argumento
    /// de <see cref="PromoverCreditos"/>: a ordem sai daqui, e não do cadastro.</para>
    ///
    /// <para><b>O detalhamento não muda.</b> A linha continua abrindo pelos mesmos
    /// lançamentos, buscados pela conta, como sempre foram — o que muda é de que soma ela
    /// participa, não de onde vem o valor dela. É o mesmo princípio de
    /// <see cref="MarcarInformativas"/>, e a primeira versão desta mudança o violou: com o
    /// bloco virando <c>operacional</c>, o recorte passava a ser o <b>centro de custo</b>
    /// enquanto a chave da linha continuava sendo a <b>conta</b>. A tela abria vazia, e os
    /// lançamentos ainda vazavam para o detalhe das outras linhas operacionais — a dc62
    /// acusou R$ 11.982,92 a mais numa linha que a grade contava sem eles.</para>
    ///
    /// <para><b>Desde 08/10/2026 a lista vem da base</b>
    /// (<c>RegrasDaBase.ContasSubidasParaOperacional</c>): Época com as duas, Minas Rural com
    /// nenhuma. <b>E a linha da conta só segura o que sobra</b> fora da Conta Gerencial — ver
    /// <see cref="Destino"/>. O parágrafo acima sobre a chave ser a conta "nas quatro
    /// dimensões" descreve a regra de 25/09, que o cliente corrigiu.</para>
    /// </summary>
    private const string AnaliseQueNaoRedistribui = "conta-gerencial";

    /// <summary>
    /// Linhas que passam a <b>não somar em totalizador nenhum</b>, a pedido — o mesmo
    /// tratamento que `ST`, `PIS` e `COFINS` já têm no cabeçalho. Ver
    /// <see cref="MarcarInformativas"/>.
    ///
    /// <para>É a mesma conta vista por três eixos. Em Conta Gerencial e em Grupo de Contas a
    /// chave é a própria conta <b>3000165</b>; em C. Custo Principal é a conta principal
    /// <b>9701</b>, que hoje contém só ela.</para>
    ///
    /// <para><b>Grupo de Contas só tem essa linha porque a consulta a extrai do grupo 300</b>
    /// — ver a exceção em <see cref="DreGerencialQueries.EstruturaGrupoDeContas"/> e na
    /// consulta de despesas irmã. Sem a exceção, esta entrada aqui não casa com nada e a
    /// dimensão volta a somar os 177 mil em silêncio. A dc34 é quem percebe.</para>
    ///
    /// <para><b>Na Época, desde 21/12/2026, estas entradas não casam com nada</b>: a regra da base
    /// <c>PosOperacionaisAntesDoSubTotal</c> sobe a linha para as despesas operacionais
    /// (<see cref="SubirDoPosOperacional"/>) antes deste passo, e a identidade <c>NSS</c> deixa
    /// de existir. Ficam porque ainda valem onde aquela regra está vazia (Minas Rural), e porque
    /// esvaziá-la na Época devolve a divergência 10 inteira. Ver DIVERGENCIAS.md §25.</para>
    /// </summary>
    private static readonly Dictionary<string, HashSet<string>> InformativasPorPedido =
        new(StringComparer.OrdinalIgnoreCase)
        {
            ["ccusto-principal"] = ["9701|NSS"],
            ["conta-gerencial"] = ["3000165|NSS"],
            ["grupo-contas"] = ["3000165|NSS"],
        };

    /// <summary>
    /// A dimensão onde a promoção dos créditos vale. `RATEIO DESP. CORPORATIVAS` e
    /// `VERBAS MARGEM` são os nomes desta dimensão; em Conta Gerencial as contas
    /// equivalentes se chamam `Rateio Corporativo`, `Rateio Epoca ES` e
    /// `Verba Composicao Margem`, e em Grupo de Contas não existem.
    /// </summary>
    private const string AnaliseComCreditosPromovidos = "ccusto-principal";


    /// <summary>As cinco deduções têm `%AV` sobre a RECEITA BRUTA; o resto, sobre a LÍQUIDA.</summary>
    private static readonly HashSet<string> BaseReceitaBruta =
        [AbatDesc, Devolucao, St, Pis, Cofins];

    private static readonly HashSet<string> NaoSomamNoCabecalho = [St, Pis, Cofins];

    /// <summary>
    /// Monta a apuração a partir das <b>colunas</b> — ver <see cref="ColunaApuracao"/>.
    ///
    /// <para>Até 10/09/2026 a assinatura recebia despesas e faturamento do período e derivava
    /// as colunas dos meses. Agora quem monta as colunas é o serviço, porque nos modos de
    /// comparação entre anos cada coluna vem de uma consulta própria. Para o modo mensal —
    /// o padrão da tela — o resultado é idêntico: uma coluna por mês, com os dados daquele
    /// mês.</para>
    /// </summary>
    public static ApuracaoDto Montar(
        IReadOnlyList<LinhaEstruturaDre> estrutura,
        IReadOnlyList<ColunaApuracao> colunas,
        DespesasFiltroDto filtro,
        long duracaoMs,
        IReadOnlyCollection<long>? contasSubidasParaOperacional = null,
        IReadOnlyCollection<string>? centrosDepoisDoOperacional = null,
        IReadOnlyCollection<string>? posOperacionaisAntesDoSubTotal = null,
        IReadOnlyDictionary<string, string>? linhasLogoAbaixoDe = null)
    {
        var avisos = new List<string>();

        // As linhas pós-operacionais que sobem para antes do Sub-Total, JÁ da dimensão pedida
        // (`RegrasDaBase.PosOperacionaisAntesDoSubTotalDa`). Vazio, nada sobe. Ver
        // `SubirDoPosOperacional` e `DepoisDaSubidaDoPos`, que têm de concordar.
        // Sem a linha do Sub-Total na estrutura, nada sobe: a despesa iria para uma linha que
        // `SubirDoPosOperacional` não cria, e o valor sumiria da tela.
        var temSubTotal = estrutura.Any(e => e.CodGruConta.StartsWith('-') && Normalizar(e.Grupo) == SubTotal);
        IReadOnlySet<string> subidasDoPos = temSubTotal
            ? (posOperacionaisAntesDoSubTotal ?? []).ToHashSet(StringComparer.Ordinal)
            : new HashSet<string>(StringComparer.Ordinal);

        // Os centros que descem das despesas operacionais para depois do RESULTADO OPERACIONAL
        // (`RegrasDaBase.CentrosDepoisDoOperacional`). Só em C. Custo Principal: nas outras
        // análises a chave não é o centro, e "8101" poderia ser outra coisa.
        IReadOnlySet<string> descidas = string.Equals(
                filtro.Analise, AnaliseComCreditosPromovidos, StringComparison.OrdinalIgnoreCase)
            ? (centrosDepoisDoOperacional ?? []).ToHashSet(StringComparer.Ordinal)
            : new HashSet<string>(StringComparer.Ordinal);

        // Dos centros que descem, os que têm TAMBÉM lançamento em conta que já fica depois do
        // RESULTADO OPERACIONAL: a linha soma os dois lugares, e o duplo clique procura nos dois.
        IReadOnlySet<string> descidasNosDoisLugares = colunas
            .SelectMany(c => c.Despesas.Concat(c.Abertos ?? []))
            .Where(d => descidas.Contains(d.GrupoConta) && d is { AntesRo: "N", AntesLl: "S", AntesLf: "S" })
            .Select(d => d.GrupoConta)
            .ToHashSet(StringComparer.Ordinal);

        // As contas que sobem para as despesas operacionais, como texto — a chave das linhas
        // é texto. Vem da base (`RegrasDaBase`); vazia, nada sobe.
        IReadOnlySet<string> subidas = (contasSubidasParaOperacional ?? [])
            .Select(c => c.ToString(System.Globalization.CultureInfo.InvariantCulture))
            .ToHashSet(StringComparer.Ordinal);

        // As chaves que têm linha OPERACIONAL no cadastro: é para elas que a despesa de uma
        // conta subida pode ir. Lidas da estrutura crua, antes de `SubirParaOperacional` —
        // a linha da própria conta não pode contar como destino de si mesma.
        IReadOnlySet<string> operacionaisDaEstrutura = estrutura
            .Where(e => e.AntesRo == "S" && e.AntesLl == "S" && e.AntesLf == "S")
            .Select(e => e.CodGruConta)
            .ToHashSet(StringComparer.Ordinal);

        // O que cada conta subida segura na própria linha: as chaves da análise que não
        // acharam linha operacional. É o recorte do duplo clique nela — ver `ResolverDetalhe`.
        // Pagos E abertos: um centro sem linha que só tem título em aberto também sobra, e o
        // duplo clique no Provisionado da conta tem de recortá-lo.
        var sobras = colunas
            .SelectMany(c => c.Despesas.Concat(c.Abertos ?? []))
            .Where(d => d.ContaSubida is not null && !operacionaisDaEstrutura.Contains(d.GrupoConta))
            .GroupBy(d => d.ContaSubida!, StringComparer.Ordinal)
            .ToDictionary(
                g => g.Key,
                g => (IReadOnlyList<string>)g.Select(d => d.GrupoConta)
                    .Distinct(StringComparer.Ordinal)
                    .Order(StringComparer.Ordinal)
                    .ToList(),
                StringComparer.Ordinal);
        var redistribui = !string.Equals(filtro.Analise, AnaliseQueNaoRedistribui, StringComparison.OrdinalIgnoreCase);

        // Índice pela TUPLA COMPLETA, com a COLUNA: o mesmo grupo aparece mais de uma vez no
        // DRE com flags diferentes, e cada ocorrência tem um valor por coluna. Antes a chave
        // levava o mês; leva a coluna, que no modo mensal é o próprio mês.
        // O VALOR E O QUE DELE É EXCLUSIVO DO FORNECEDOR, lado a lado.
        //
        // Sem filtro o exclusivo é sempre zero, e o rateio logo abaixo vira identidade. Com
        // filtro, é a parte que NÃO pode ser multiplicada pela participação: a verba do
        // centro 90 e os centros dedicados ao fornecedor são dele por inteiro.
        var valorDespesa = colunas
            .SelectMany(c => c.Despesas.Select(d => (Coluna: c.Chave, Despesa: d)))
            // AS DUAS REGRAS CONVIVEM AQUI, e é de propósito.
            //
            // `FlagsDepoisDaSubida` é da main: ela reclassifica `Manutencao De Veiculos` e
            // `PNEUS E CAMARAS` para dentro das despesas operacionais, e tem de valer com
            // filtro ou sem. O par `(Valor, Exclusivo)` é do filtro por fornecedor, e é o que
            // permite ratear só o que não é exclusivo.
            //
            // Juntar as duas é o ponto do merge: a subida decide EM QUE LINHA o valor cai, o
            // exclusivo decide QUANTO dele é rateado. São perguntas diferentes sobre o mesmo
            // lançamento, e nenhuma das duas substitui a outra.
            .GroupBy(x =>
            {
                var (chave, ro, ll, lf) = Destino(x.Despesa, subidas, operacionaisDaEstrutura, descidas, subidasDoPos);
                return (chave, ro, ll, lf, x.Coluna);
            })
            .ToDictionary(
                g => g.Key,
                g => (Valor: g.Sum(x => x.Despesa.VlRealizado),
                      Exclusivo: g.Sum(x => x.Despesa.VpagoExclusivoFornec)));

        // O PROVISIONADO, indexado EXATAMENTE como o Valor: mesma tupla, mesmo `Destino`
        // (contas subidas e sobra incluídas), mesmo par (Valor, Exclusivo) para o rateio por
        // fornecedor. Um título pago amanhã sai daqui e entra em `valorDespesa` na mesma
        // chave — e é isso que mantém o TOTAL da tela estável.
        var valorAberto = colunas
            .SelectMany(c => (c.Abertos ?? []).Select(d => (Coluna: c.Chave, Despesa: d)))
            .GroupBy(x =>
            {
                var (chave, ro, ll, lf) = Destino(x.Despesa, subidas, operacionaisDaEstrutura, descidas, subidasDoPos);
                return (chave, ro, ll, lf, x.Coluna);
            })
            .ToDictionary(
                g => g.Key,
                g => (Valor: g.Sum(x => x.Despesa.VlRealizado),
                      Exclusivo: g.Sum(x => x.Despesa.VpagoExclusivoFornec)));

        // O CONFIRMADO NÃO PAGO, indexado como o Valor — ele é uma PARTE do Valor (24/11/2026).
        var valorConfirmado = colunas
            .SelectMany(c => (c.Confirmados ?? []).Select(d => (Coluna: c.Chave, Despesa: d)))
            .GroupBy(x =>
            {
                var (chave, ro, ll, lf) = Destino(x.Despesa, subidas, operacionaisDaEstrutura, descidas, subidasDoPos);
                return (chave, ro, ll, lf, x.Coluna);
            })
            .ToDictionary(
                g => g.Key,
                g => (Valor: g.Sum(x => x.Despesa.VlRealizado),
                      Exclusivo: g.Sum(x => x.Despesa.VpagoExclusivoFornec)));

        // Quantos títulos EM ABERTO cada linha tem em todas as colunas. A visibilidade com
        // "Mostrar Contas Zeradas" desmarcada é por VALOR desde 11/11/2026 (divergência 22, ver
        // `SemMovimento` abaixo); os abertos só contam para o front mostrar a linha quando o
        // Provisionado está ligado.
        var qtdAberto = colunas
            .SelectMany(c => c.Abertos ?? [])
            .GroupBy(d => Destino(d, subidas, operacionaisDaEstrutura, descidas, subidasDoPos))
            .ToDictionary(g => g.Key, g => g.Sum(d => d.QdeReg));

        // A ordem destes elos importa. `RemoverTotalDespesas` e `DescerAsInformativas`
        // mexem em quais linhas existem e onde; `AgruparFamilias` só reordena o que sobrou,
        // e por isso vem depois — ordenar antes de mover seria ordenar uma lista que ainda vai
        // mudar. `PorLogoAbaixo` é a última: a linha de cima só está no lugar definitivo
        // depois das famílias.
        var linhas = PorLogoAbaixo(
            AgruparFamilias(
                DescerAsInformativas(
                    RemoverTotalDespesas(
                        PromoverCreditos(
                            MarcarInformativas(
                                SubirDoPosOperacional(
                                    SubirParaOperacional(
                                        DescerParaPosOperacional(
                                            estrutura
                                                .Select(e => new LinhaEmMontagem(e, Normalizar(e.Grupo), e.CodGruConta.StartsWith('-')))
                                                .ToList(),
                                            descidas,
                                            descidasNosDoisLugares),
                                        subidas),
                                    subidasDoPos),
                                filtro.Analise),
                            filtro.Analise)))),
            linhasLogoAbaixoDe);

        // Cada coluna é montada por inteiro, de forma independente — inclusive os
        // totalizadores, que dependem só das linhas daquela coluna.
        var valoresPorColuna = colunas.ToDictionary(
            c => c.Chave,
            c => MontarMes(linhas, valorDespesa, c.Faturamento, c.Chave, avisos));

        var chavesOrdem = GerarChavesOrdem(linhas);

        // O PROVISIONADO de cada célula, coluna a coluna, como o Valor — ver
        // `MontarMesProvisionado`. Os totalizadores que somam despesa têm o seu (opção 1,
        // 14/10/2026); receita, deduções, CMV e LUCRO BRUTO, não.
        var provisionadoPorColuna = colunas.ToDictionary(
            c => c.Chave,
            c => MontarMesProvisionado(linhas, valorAberto, c, c.Abertos));

        // O CONFIRMADO de cada célula (24/11/2026): quanto do Valor é título confirmado não
        // pago. Já está dentro do Valor — a tela o separa com o checkbox "Confirmados" —, e é
        // montado pelas MESMAS somas do Provisionado, então cada totalizador de despesa tem o
        // seu e a coluna Vl. Realizado (Valor − Confirmado) fecha sozinha.
        var confirmadoPorColuna = colunas.ToDictionary(
            c => c.Chave,
            c => MontarMesProvisionado(linhas, valorConfirmado, c, c.Confirmados));

        // A versão R + P dos percentuais só existe quando ALGUMA coluna tem aberto — sem
        // nenhum, a tela nem mostra o Provisionado, e os percentuais são os de sempre.
        var comVersaoRp = colunas.Any(c => c.Abertos is { Count: > 0 });

        // A linha de uma conta subida, fora da Conta Gerencial, guarda só a SOBRA: os
        // lançamentos cujo centro (ou grupo) não tem linha operacional. O duplo clique tem de
        // recortar exatamente isso — senão a tela listaria de novo o que já está na linha
        // ADMINISTRATIVO e não fecharia com a célula. Sem sobra, não há o que abrir.
        // `Valido: false` = a linha não é de conta subida, e o detalhamento segue o caminho
        // de sempre.
        (bool Valido, IReadOnlyList<string>? Chaves) DetalheDaSobra(LinhaEmMontagem l) =>
            redistribui && !l.Calculada && subidas.Contains(l.Estrutura.CodGruConta)
                ? (true, sobras.GetValueOrDefault(l.Estrutura.CodGruConta))
                : (false, null);

        var resultado = linhas.Select((l, indice) =>
        {
            var valores = colunas.Select((c, i) =>
            {
                // ARREDONDA AQUI, antes de somar. A 9815 leva cada mes para duas casas e
                // depois totaliza; somar a precisao cheia e arredondar no fim da um centavo
                // a mais em ABAT./DESC., por exemplo. Half-to-even e o padrao do .NET e e o
                // que a rotina faz: media -1.477.974,065 vira ,06 e -110.608,085 vira ,08.
                var valor = Arredondar(valoresPorColuna[c.Chave][indice]);

                // A coluna anterior DO MESMO BLOCO. No comparativo, a primeira coluna do
                // segundo intervalo não tem anterior — compará-la com a última do primeiro
                // poria Jan/26 contra Mar/25, dois meses sem relação nenhuma, e o número
                // sairia grande e sem sentido bem onde a comparação começa.
                //
                // Nos modos meses e anos todas as colunas são do bloco 0, e a sequência
                // continua contínua: é assim que um ano compara com o ano anterior.
                var anterior = i == 0 || colunas[i - 1].Bloco != c.Bloco
                    ? (decimal?)null
                    : Arredondar(valoresPorColuna[colunas[i - 1].Chave][indice]);

                var provisionado = provisionadoPorColuna[c.Chave][indice];

                // %AV e %AH sobre R + P (14/10/2026, opção 1 — a tela usa estes só com o
                // Provisionado ligado; desligado, os de sempre, fiéis à 9815). A coluna sem
                // aberto entra com P = 0: comparar agosto todo pago com julho que tinha aberto
                // é R de agosto contra R + P de julho, que é o que o Total (R + P) mostra.
                //
                // TODAS as linhas, inclusive as calculadas: nos totalizadores que somam despesa
                // o P é a soma dos das contas, e é isso que faz o %AV R + P do Sub-Total bater
                // com o das contas (pedido de 14/10/2026). Em receita, CMV e LUCRO BRUTO o P é
                // nulo, e a versão R + P sai igual à de sempre.
                decimal? avRp = null, ahRp = null;
                if (comVersaoRp)
                {
                    var rp = valor + (provisionado ?? 0m);
                    var anteriorRp = anterior is null
                        ? (decimal?)null
                        : anterior.Value + (provisionadoPorColuna[colunas[i - 1].Chave][indice] ?? 0m);
                    avRp = CalcularAv(l, rp, c.Faturamento);
                    ahRp = CalcularAh(rp, anteriorRp);
                }

                return new ValorMesDto(
                    MesAno: c.Chave,
                    Valor: valor,
                    PercentualAv: CalcularAv(l, valor, c.Faturamento),
                    PercentualAh: CalcularAh(valor, anterior),
                    Provisionado: provisionado,
                    PercentualAvComProvisionado: avRp,
                    PercentualAhComProvisionado: ahRp,
                    Confirmado: confirmadoPorColuna[c.Chave][indice]);
            }).ToList();

            var somaPeriodo = valores.Sum(v => v.Valor);

            var confirmados = valores.Where(v => v.Confirmado is not null).ToList();
            decimal? confirmadoPeriodo = confirmados.Count == 0
                ? null
                : confirmados.Sum(v => v.Confirmado!.Value);

            // Soma das colunas JÁ arredondadas, como o Valor. Nula quando nenhuma coluna tem
            // provisionado — "nada em aberto" e "não se aplica" não são zero.
            var provisionados = valores.Where(v => v.Provisionado is not null).ToList();
            decimal? provisionadoPeriodo = provisionados.Count == 0
                ? null
                : provisionados.Sum(v => v.Provisionado!.Value);

            return new LinhaDreDto(
                Id: l.Estrutura.Id,
                ChaveOrdem: chavesOrdem[indice],
                Chave: l.Estrutura.CodGruConta,
                Descricao: l.Estrutura.Grupo,
                Papel: PapelDaLinha(l),
                Valores: valores,
                Total: new TotalLinhaDto(
                    Valor: somaPeriodo,
                    Media: colunas.Count == 0 ? 0m : Arredondar(somaPeriodo / colunas.Count),
                    PercentualAv: CalcularAvTotal(
                        l, somaPeriodo, colunas.Select(c => c.Faturamento)),
                    Provisionado: provisionadoPeriodo,
                    PercentualAvComProvisionado: comVersaoRp
                        ? CalcularAvTotal(
                            l, somaPeriodo + (provisionadoPeriodo ?? 0m),
                            colunas.Select(c => c.Faturamento))
                        : null,
                    Confirmado: confirmadoPeriodo),
                Totalizadora: l.Estrutura.InfContas == "S",
                Calculada: l.Calculada,
                NaoSoma: EhNaoSoma(l),
                // Calculada aparece sempre: cabecalho e totalizadores nao dependem de movimento.
                //
                // POR VALOR, NAO POR LANCAMENTO — divergência 22, 11/11/2026, pedido do
                // Gabriel. A 9815 esconde só a conta SEM lançamento ("where VPAGO <> 0 or
                // qdereg <> 0"), e mostrava 0,00 em contas cujos lançamentos se anulam
                // (DESCONTO FUNCIONARIOS, 16 lançamentos) ou estão todos ocultos pelo
                // checkbox de estornos (NÃO USA/NÃO INFORMADO, filial 7, out/2026). Agora toda
                // linha zerada some com "Mostrar zeradas" desmarcado.
                //
                // Só o valor, e nunca a contagem: em 11/09/2026 contar lancamento escondia
                // RECEITA VENDA ATIVO, que vem de PCPREST com "0 as QdeReg" e 225.000,00 na
                // filial 28 — a linha sumia e o valor continuava no LUCRO LIQUIDO.
                SemMovimento: !l.Calculada
                    // Por COLUNA, e nao pela soma do periodo: uma conta com +100 num mes e
                    // -100 no outro soma zero e teve movimento nos dois.
                    && valores.All(v => v.Valor == 0m),
                Zerada: valores.All(v => v.Valor == 0m),
                Cor: CorDelphi.ParaCss(l.Estrutura.Cor),
                Detalhe: ResolverDetalhe(l, DetalheDaSobra(l)),
                Composicao: ResolverComposicao(l, linhas, chavesOrdem),
                ComAberto: !l.Calculada && qtdAberto.GetValueOrDefault(
                    (l.Estrutura.CodGruConta, l.Estrutura.AntesRo,
                     l.Estrutura.AntesLl, l.Estrutura.AntesLf)) > 0,
                LogoAbaixoDe: l.LogoAbaixoDe);
        }).ToList();

        return new ApuracaoDto(
            Regime: filtro.Regime,
            Analise: filtro.Analise,
            Modo: RecorteDre.ModoEfetivo(filtro),
            DataInicio: filtro.DataInicio,
            DataFim: filtro.DataFim,
            Filiais: filtro.Filiais,
            // O recorte de cada coluna vai junto: é o que o duplo clique usa para pedir o
            // detalhamento. Derivar do mês da coluna deixa de funcionar quando a coluna é um
            // ano ou um trecho dele.
            Periodos: colunas
                .Select(c => new PeriodoDto(
                    c.Chave, c.Rotulo, c.DataInicio, c.DataFim, c.Bloco,
                    TemProvisionado: c.Abertos is { Count: > 0 },
                    TemConfirmado: c.Confirmados is { Count: > 0 }))
                .ToList(),
            Linhas: resultado,
            Avisos: avisos,
            Fornecedores: filtro.Fornecedores ?? [],
            // Em Brasília sempre — o servidor roda em UTC, e `Now` daria três horas a mais.
            ApuradoEm: HoraDeBrasilia.Agora,
            DuracaoMs: duracaoMs);
    }

    /// <summary>
    /// Tira `INDENIZACAO DE MERC. VENC. E AVARIA` dos totalizadores.
    ///
    /// <para>Pedido do Gabriel em 14/09/2026, para C. Custo Principal e — no mesmo dia —
    /// para Conta Gerencial, onde a conta tem o mesmo nome. A linha nasce no bloco
    /// pós-operacional e somava no `Total das Despesas` e, por ele, no `LUCRO LIQUIDO`.
    /// Passa a receber o mesmo tratamento que `ST`, `PIS` e `COFINS` já têm no cabeçalho:
    /// <b>aparece com valor e não entra em conta nenhuma</b>.</para>
    ///
    /// <para><b>O selo da tela não é decoração.</b> O `title` dele diz "esta linha não entra
    /// nos totalizadores" — marcar sem tirar da soma faria a tela afirmar uma coisa e fazer
    /// outra. Por isso a marca e a exclusão saem daqui juntas, e não de dois lugares que
    /// alguém pode mudar em separado.</para>
    ///
    /// <para><b>O detalhamento continua o mesmo.</b> Os lançamentos existem e a linha
    /// continua abrindo com duplo clique — o que mudou é de que soma ela participa, não de
    /// onde vem o valor dela.</para>
    /// </summary>
    /// <summary>
    /// Sobe <c>RegrasDaBase.ContasSubidasParaOperacional</c> do bloco informativo para as despesas
    /// operacionais, logo antes do <c>Sub-Total -> Despesas Operacionais</c>.
    ///
    /// <para><b>É o primeiro elo do pipeline, e tem de ser.</b> Os que vêm depois leem as
    /// flags para decidir onde cada linha fica — <see cref="MarcarInformativas"/> e
    /// <see cref="DescerAsInformativas"/> em particular. Rodar depois deles faria a linha
    /// descer e subir na mesma montagem.</para>
    ///
    /// <para><b>A deduplicação não é zelo excessivo.</b> O <c>EPCPARDRE</c> tem
    /// <c>PNEUS E CAMARAS</c> duas vezes — uma com <c>ID</c> nulo, a mesma linha que obriga
    /// o <c>ORDER BY ID NULLS LAST</c> —, e por isso a conta aparece <b>repetida</b> na tela
    /// da Conta Gerencial. Hoje isso é inofensivo: as duas são informativas e somam zero
    /// vezes. <b>Ao subir, as duas passariam a somar</b>, e o Sub-Total receberia
    /// R$ 2.452.541,64 no lugar de R$ 1.226.270,82 — o dobro, num número plausível o
    /// bastante para ninguém estranhar. Ver <c>dc71</c>.</para>
    ///
    /// <para>O destino é <b>antes</b> do Sub-Total porque é ele quem soma as operacionais:
    /// uma linha que soma num total e aparece depois dele deixa a tela impossível de
    /// conferir de cima para baixo, que é a mesma razão da linha
    /// <c>SUBTOTAL POSITIVO</c> existir.</para>
    ///
    /// <para><b>Sem o Sub-Total na tela, nada sobe.</b> A tela continua exatamente como
    /// estava, em vez de subir linhas para um total que não existe.</para>
    /// </summary>
    private static List<LinhaEmMontagem> SubirParaOperacional(
        List<LinhaEmMontagem> linhas, IReadOnlySet<string> subidas)
    {
        bool Sobe(LinhaEmMontagem l) =>
            !l.Calculada && subidas.Contains(l.Estrutura.CodGruConta);

        if (!linhas.Any(Sobe)) return linhas;

        var destino = linhas.FindIndex(l => l.Calculada && l.Rotulo == SubTotal);
        if (destino < 0) return linhas;

        // Uma linha por conta. `DistinctBy` guarda a primeira, que é a de menor ID — a
        // ordem da estrutura já vem do cadastro, com os nulos no fim.
        var subindo = linhas
            .Where(Sobe)
            .DistinctBy(l => l.Estrutura.CodGruConta, StringComparer.Ordinal)
            .Select(l => l with
            {
                BlocoDeDetalheOriginal = BlocoDeDetalhe(l.Estrutura),
                Estrutura = new LinhaEstruturaDre
                {
                    Id = l.Estrutura.Id,
                    CodGruConta = l.Estrutura.CodGruConta,
                    Grupo = l.Estrutura.Grupo,
                    InfContas = l.Estrutura.InfContas,
                    Cor = l.Estrutura.Cor,
                    // Os mesmos três 'S' que `FlagsDepoisDaSubida` grava no índice das
                    // despesas. Se um dos lados mudar sozinho, a linha aparece zerada.
                    AntesRo = "S",
                    AntesLl = "S",
                    AntesLf = "S",
                },
            })
            .ToList();

        var resultado = new List<LinhaEmMontagem>(linhas.Count);

        for (var i = 0; i < linhas.Count; i++)
        {
            if (Sobe(linhas[i])) continue;

            if (i == destino) resultado.AddRange(subindo);

            resultado.Add(linhas[i]);
        }

        return resultado;
    }

    /// <summary>
    /// Sobe <c>RegrasDaBase.PosOperacionaisAntesDoSubTotal</c> do bloco pós-operacional
    /// (<c>NSS</c>) para as despesas operacionais (<c>SSS</c>): a linha passa a somar no
    /// <c>Sub-Total -> Despesas Operacionais</c> e, por ele, no <c>RESULTADO OPERACIONAL</c> e
    /// no <c>LUCRO LIQUIDO</c>.
    ///
    /// <para>Pedido do Gabriel em 21/12/2026 para a <c>INDENIZACAO DE MERC. VENC. E AVARIA</c>,
    /// que desde 14/09 era informativa depois do <c>LUCRO LIQUIDO</c>. É a divergência §25.</para>
    ///
    /// <para><b>Duas formas de subir, conforme o cadastro.</b> Em C. Custo Principal o
    /// <c>EPCPARDRE</c> já tem a linha operacional da mesma chave (<c>9701|SSS</c>, que saía
    /// zerada): a pós-operacional some e a operacional passa a receber os lançamentos — é
    /// <see cref="DepoisDaSubidaDoPos"/> que os manda para lá. Sem linha operacional da chave,
    /// como em Conta Gerencial e Grupo de Contas, a própria linha sobe para logo antes do
    /// Sub-Total, o mesmo destino de <see cref="SubirParaOperacional"/>.</para>
    ///
    /// <para><b>O detalhamento continua no bloco de antes.</b> Os lançamentos não mudaram de
    /// lugar no cadastro, só a soma de que participam (<c>BlocoDeDetalheOriginal</c>). Na linha
    /// fundida isso tem um custo, aceito porque ela não tem lançamento operacional hoje: se um
    /// dia tiver, o valor soma os dois blocos e o duplo clique lista só o pós-operacional.</para>
    ///
    /// <para><b>Sem o Sub-Total na tela, nada sobe</b> — e o <see cref="Montar"/> zera a lista
    /// nesse caso, para as despesas não irem para uma linha que não existe.</para>
    /// </summary>
    private static List<LinhaEmMontagem> SubirDoPosOperacional(
        List<LinhaEmMontagem> linhas, IReadOnlySet<string> subidasDoPos)
    {
        if (subidasDoPos.Count == 0) return linhas;

        bool Sobe(LinhaEmMontagem l) =>
            !l.Calculada && subidasDoPos.Contains(l.Estrutura.CodGruConta)
            && l.Estrutura is { AntesRo: "N", AntesLl: "S", AntesLf: "S" };

        var destino = linhas.FindIndex(l => l.Calculada && l.Rotulo == SubTotal);
        if (destino < 0 || !linhas.Any(Sobe)) return linhas;

        var operacionais = linhas
            .Where(l => !l.Calculada && l.Estrutura is { AntesRo: "S", AntesLl: "S", AntesLf: "S" })
            .Select(l => l.Estrutura.CodGruConta)
            .ToHashSet(StringComparer.Ordinal);

        // Uma linha por chave, como em `SubirParaOperacional`: duas ocorrências da mesma tupla
        // somariam o valor duas vezes.
        var subindo = linhas.Where(Sobe)
            .DistinctBy(l => l.Estrutura.CodGruConta, StringComparer.Ordinal)
            .ToList();

        var fundidas = subindo
            .Where(l => operacionais.Contains(l.Estrutura.CodGruConta))
            .ToDictionary(l => l.Estrutura.CodGruConta, l => BlocoDeDetalhe(l.Estrutura), StringComparer.Ordinal);

        var novas = subindo
            .Where(l => !fundidas.ContainsKey(l.Estrutura.CodGruConta))
            .Select(l => l with
            {
                BlocoDeDetalheOriginal = BlocoDeDetalhe(l.Estrutura),
                Estrutura = new LinhaEstruturaDre
                {
                    Id = l.Estrutura.Id,
                    CodGruConta = l.Estrutura.CodGruConta,
                    Grupo = l.Estrutura.Grupo,
                    InfContas = l.Estrutura.InfContas,
                    Cor = l.Estrutura.Cor,
                    // Os mesmos três 'S' que `DepoisDaSubidaDoPos` grava no índice das
                    // despesas. Se um dos lados mudar sozinho, a linha aparece zerada.
                    AntesRo = "S",
                    AntesLl = "S",
                    AntesLf = "S",
                },
            })
            .ToList();

        var resultado = new List<LinhaEmMontagem>(linhas.Count);
        for (var i = 0; i < linhas.Count; i++)
        {
            var l = linhas[i];
            if (Sobe(l)) continue;

            if (i == destino) resultado.AddRange(novas);

            resultado.Add(
                !l.Calculada
                && l.Estrutura is { AntesRo: "S", AntesLl: "S", AntesLf: "S" }
                && fundidas.TryGetValue(l.Estrutura.CodGruConta, out var bloco)
                    ? l with { BlocoDeDetalheOriginal = bloco }
                    : l);
        }

        return resultado;
    }

    /// <summary>
    /// Desce <c>RegrasDaBase.CentrosDepoisDoOperacional</c> das despesas operacionais para o
    /// bloco entre o <c>RESULTADO OPERACIONAL</c> e o <c>LUCRO LIQUIDO</c>, logo antes dele —
    /// depois das demais linhas pós-operacionais, como a RECEITAS FINANCEIRAS.
    ///
    /// <para>Pedido do Gabriel em 03/12/2026 (DESPESAS FINANCEIRAS, centro 8101). <b>Muda o
    /// Sub-Total e o RESULTADO OPERACIONAL</b> — a linha deixa de somar num e passa a ficar
    /// depois do outro —, e <b>não muda o LUCRO LIQUIDO</b>, que soma os dois blocos. É a
    /// divergência §24.</para>
    ///
    /// <para>As flags viram <c>NSS</c> aqui <b>e</b> em <see cref="DepoisDaDescida"/>, nas
    /// despesas: se um lado mudar sozinho, a linha aparece zerada. O detalhamento guarda o
    /// bloco de antes (<c>BlocoDeDetalheOriginal</c>), porque os lançamentos não mudaram de
    /// lugar — só a soma de que participam.</para>
    ///
    /// <para><b>Uma linha por centro</b> (30/12/2026, divergência §28). O bloco de uma linha vem
    /// da CONTA do lançamento, e não do centro: um lançamento do 8101 numa conta que já fica
    /// depois do <c>RESULTADO OPERACIONAL</c> cria uma segunda linha do mesmo centro, no lugar
    /// para onde esta desce. As duas leriam a MESMA soma, e o <c>LUCRO LIQUIDO</c> a descontaria
    /// duas vezes. Fica só a que desce, e o duplo clique dela procura nos dois lugares
    /// (<c>antes-do-lucro</c>) quando há lançamento nos dois.</para>
    /// </summary>
    private static List<LinhaEmMontagem> DescerParaPosOperacional(
        List<LinhaEmMontagem> linhas, IReadOnlySet<string> descidas, IReadOnlySet<string> nosDoisLugares)
    {
        if (descidas.Count == 0) return linhas;

        bool Desce(LinhaEmMontagem l) =>
            !l.Calculada && descidas.Contains(l.Estrutura.CodGruConta)
            && l.Estrutura is { AntesRo: "S", AntesLl: "S", AntesLf: "S" };

        var lucroLiquido = linhas.FindIndex(l => l.Calculada && l.Rotulo == LucroLiquido);
        if (lucroLiquido < 0 || !linhas.Any(Desce)) return linhas;

        var descendo = linhas
            .Where(Desce)
            .DistinctBy(l => l.Estrutura.CodGruConta, StringComparer.Ordinal)
            .Select(l => l with
            {
                BlocoDeDetalheOriginal = nosDoisLugares.Contains(l.Estrutura.CodGruConta)
                    ? "antes-do-lucro"
                    : BlocoDeDetalhe(l.Estrutura),
                Estrutura = new LinhaEstruturaDre
                {
                    Id = l.Estrutura.Id,
                    CodGruConta = l.Estrutura.CodGruConta,
                    Grupo = l.Estrutura.Grupo,
                    InfContas = l.Estrutura.InfContas,
                    Cor = l.Estrutura.Cor,
                    AntesRo = "N",
                    AntesLl = "S",
                    AntesLf = "S",
                },
            })
            .ToList();

        // A linha que já estava no destino com a chave de uma que desce.
        var chaves = descendo.Select(l => l.Estrutura.CodGruConta).ToHashSet(StringComparer.Ordinal);
        bool Repetida(LinhaEmMontagem l) =>
            !l.Calculada && chaves.Contains(l.Estrutura.CodGruConta)
            && l.Estrutura is { AntesRo: "N", AntesLl: "S", AntesLf: "S" };

        var resultado = new List<LinhaEmMontagem>(linhas.Count);
        for (var i = 0; i < linhas.Count; i++)
        {
            if (i == lucroLiquido) resultado.AddRange(descendo);
            if (Desce(linhas[i]) || Repetida(linhas[i])) continue;
            resultado.Add(linhas[i]);
        }

        return resultado;
    }

    private static List<LinhaEmMontagem> MarcarInformativas(
        List<LinhaEmMontagem> linhas,
        string analise)
    {
        if (analise is null || !InformativasPorPedido.TryGetValue(analise, out var identidades))
        {
            return linhas;
        }

        return linhas
            .Select(l => !l.Calculada && identidades.Contains(Identidade(l.Estrutura))
                ? l with { Informativa = true }
                : l)
            .ToList();
    }

    /// <summary>
    /// Tira a linha `TOTAL DAS DESPESAS` da tela.
    ///
    /// <para>Pedido do Gabriel em 21/09/2026: a linha deixou de ser usada. <b>Nenhum valor
    /// muda</b> — o `LUCRO LIQUIDO` é calculado em <see cref="MontarMes"/> a partir da
    /// variável <c>totalDespesas</c>, que soma as linhas de conta; ele nunca leu o valor
    /// desta linha. Some a exibição, fica a aritmética.</para>
    ///
    /// <para><b>O preço, aceito na mesma conversa:</b> a tela deixa de fechar lendo de cima
    /// para baixo. Quem quiser conferir o `LUCRO LIQUIDO` soma as linhas do bloco à mão, em
    /// vez de ler o total pronto uma linha acima.</para>
    /// </summary>
    private static List<LinhaEmMontagem> RemoverTotalDespesas(List<LinhaEmMontagem> linhas) =>
        linhas.Where(l => !(l.Calculada && l.Rotulo == TotalDespesas)).ToList();

    /// <summary>
    /// Desce as linhas informativas para depois do `LUCRO LIQUIDO`.
    ///
    /// <para>Pedido do Gabriel em 21/09/2026 para `INDENIZACAO DE MERC. VENC. E AVARIA`, que
    /// é hoje a única informativa por pedido — ver <see cref="InformativasPorPedido"/>. Ela
    /// deixou de somar em 14/09 e continuava aparecendo no meio do bloco pós-operacional,
    /// onde tudo em volta soma. Agora está onde o comportamento dela diz.</para>
    ///
    /// <para><b>Nenhum valor muda</b>, e é por isso que a regra é segura: informativa já está
    /// fora dos dois blocos de soma, então mover não tira nem põe nada em lugar nenhum. Se um
    /// dia uma linha que SOMA for descida daqui, o número muda — e aí a regra deixou de ser
    /// esta.</para>
    ///
    /// <para>O critério é <c>Informativa</c>, e não o nome da conta: quem marcar outra
    /// informativa amanhã não precisa lembrar de mexer aqui, e a tela continua coerente — o
    /// que não soma fica junto do que não soma.</para>
    /// </summary>
    private static List<LinhaEmMontagem> DescerAsInformativas(List<LinhaEmMontagem> linhas)
    {
        var descer = linhas.Where(l => l.Informativa).ToList();
        if (descer.Count == 0) return linhas;

        var lucroLiquido = linhas.FindIndex(l => l.Calculada && l.Rotulo == LucroLiquido);
        if (lucroLiquido < 0) return linhas;

        var resultado = new List<LinhaEmMontagem>(linhas.Count);

        for (var i = 0; i < linhas.Count; i++)
        {
            if (linhas[i].Informativa) continue;

            resultado.Add(linhas[i]);

            // Logo DEPOIS do LUCRO LIQUIDO, e não no fim da lista: o bloco final já tem
            // outras linhas que não somam, e jogar as informativas para o fim as separaria
            // das companheiras sem motivo.
            if (i == lucroLiquido) resultado.AddRange(descer);
        }

        return resultado;
    }

    /// <summary>
    /// Põe as contas de rateio, e depois as de transporte terceirizado, no começo do bloco a
    /// que já pertencem.
    ///
    /// <para><b>São três famílias, nesta ordem:</b></para>
    /// <list type="number">
    ///   <item><b>rateio</b> — as oito que terminam em <c>- RAT</c>: COMPRAS, CONTABILIDADE,
    ///   FINANCEIRO, INFORMATICA, MARKETING, RECURSOS HUMANOS, DEPARTAMENTO PESSOAL e
    ///   JURIDICO. Pedido do Gabriel em 21/09/2026;</item>
    ///   <item><b>transporte terceirizado</b> — as que começam em <c>TRANSPORTE T</c>, hoje
    ///   os centros <c>28xx</c>. Pedido do Gabriel em 23/09/2026;</item>
    ///   <item>todo o resto, na ordem do cadastro.</item>
    /// </list>
    ///
    /// <para><b>O bloco é o trecho entre duas linhas calculadas</b>, e não as flags
    /// `AntesRo`/`AntesLl`. A diferença importa: os créditos promovidos por
    /// <see cref="PromoverCreditos"/> aparecem entre o `LUCRO BRUTO` e o `SUBTOTAL POSITIVO`
    /// carregando <c>AntesLl = 'S'</c>, que é a flag do bloco pós-operacional. Ordenar pelas
    /// flags os mandaria de volta para baixo e desfaria a promoção.</para>
    ///
    /// <para><b>Nenhuma conta atravessa uma calculada</b>, então nenhum valor muda — e a
    /// decisão do Gabriel foi explicitamente essa, entre reordenar dentro do bloco e
    /// reordenar o DRE inteiro. `COMPRAS - RAT` existe nos DOIS blocos, e a de baixo passaria
    /// a somar no `Sub-Total` se subisse.</para>
    ///
    /// <para><b>Por que sufixo e não substring, no rateio.</b> <c>ADMINISTRATIVO</c> contém
    /// `RAT` — administ<b>RAT</b>ivo —, e `RATEIO DESP. CORPORATIVAS` começa com ele. Procurar
    /// a sequência de letras em qualquer posição arrastaria as duas para o topo, e a tela
    /// pareceria certa para quem não conferisse conta por conta.</para>
    ///
    /// <para><b>E por que prefixo COM O ESPAÇO, no transporte.</b> O cadastro tem duas
    /// famílias de transporte que só se distinguem por uma letra:</para>
    /// <list type="bullet">
    ///   <item><c>22xx</c> — `TRANSPORTES MATRIZ`, `TRANSPORTE MINAS RURAL`,
    ///   `TRANSPORTE - CD RIO` … <b>não</b> sobem;</item>
    ///   <item><c>28xx</c> — `TRANSPORTE T - (28)`, `TRANSPORTE T CD UBERLANDIA`,
    ///   `TRANSPORTE T - P&amp;G` … sobem.</item>
    /// </list>
    ///
    /// <para>O <c>S</c> de `TRANSPORTES` cai antes do espaço, então o prefixo
    /// <c>"TRANSPORTE T "</c> já separa os dois grupos sozinho. O espaço ao final é o que
    /// impede que um `TRANSPORTE TERCEIRIZADO` cadastrado amanhã entre por engano — hoje ele
    /// não existe, e é justamente por isso que o teste tem de ser escrito agora.</para>
    /// </summary>
    private static List<LinhaEmMontagem> AgruparFamilias(List<LinhaEmMontagem> linhas)
    {
        var resultado = new List<LinhaEmMontagem>(linhas.Count);
        var bloco = new List<LinhaEmMontagem>();

        void DespejarBloco()
        {
            if (bloco.Count == 0) return;

            // `OrderBy` do LINQ é ESTÁVEL: dentro de cada família a ordem do cadastro é
            // preservada. Quem ler a tela ao lado da 9815 encontra a mesma sequência relativa
            // dentro de cada terço.
            resultado.AddRange(bloco.OrderBy(Familia));
            bloco.Clear();
        }

        foreach (var linha in linhas)
        {
            if (linha.Calculada)
            {
                DespejarBloco();
                resultado.Add(linha);
            }
            else
            {
                bloco.Add(linha);
            }
        }

        DespejarBloco();
        return resultado;
    }

    /// <summary>
    /// Põe cada linha de <c>RegrasDaBase.LinhasLogoAbaixoDe</c> logo abaixo da linha a que ela
    /// está presa.
    ///
    /// <para>Pedido do Gabriel em 22/12/2026: a <c>INDENIZACAO DE MERC. VENC. E AVARIA</c> fica
    /// sempre abaixo da <c>COMPRAS - RAT</c>. É a divergência §26.</para>
    ///
    /// <para><b>Só dentro do mesmo bloco</b> — o trecho entre duas calculadas, como em
    /// <see cref="AgruparFamilias"/> —, e por isso nenhum valor muda. A <c>COMPRAS - RAT</c>
    /// existe nos dois blocos: a pós-operacional não serve de âncora para a linha operacional.
    /// Sem a linha de cima no bloco, a de baixo fica onde estava.</para>
    /// </summary>
    private static List<LinhaEmMontagem> PorLogoAbaixo(
        List<LinhaEmMontagem> linhas, IReadOnlyDictionary<string, string>? logoAbaixoDe)
    {
        if (logoAbaixoDe is not { Count: > 0 }) return linhas;

        var resultado = new List<LinhaEmMontagem>(linhas.Count);
        var bloco = new List<LinhaEmMontagem>();

        void DespejarBloco()
        {
            foreach (var (chave, chaveDeCima) in logoAbaixoDe)
            {
                var de = bloco.FindIndex(l => l.Estrutura.CodGruConta == chave);
                var deCima = bloco.Find(l => l.Estrutura.CodGruConta == chaveDeCima);
                if (de < 0 || deCima is null) continue;

                var linha = bloco[de] with { LogoAbaixoDe = Identidade(deCima.Estrutura) };
                bloco.RemoveAt(de);
                bloco.Insert(bloco.IndexOf(deCima) + 1, linha);
            }

            resultado.AddRange(bloco);
            bloco.Clear();
        }

        foreach (var linha in linhas)
        {
            if (!linha.Calculada)
            {
                bloco.Add(linha);
                continue;
            }

            DespejarBloco();
            resultado.Add(linha);
        }

        DespejarBloco();
        return resultado;
    }

    /// <summary>
    /// Se a conta é de rateio — <c>RAT</c> como última palavra do nome.
    ///
    /// <para>O rótulo já vem por <see cref="Normalizar"/>: maiúsculas e espaços colapsados,
    /// então o teste não precisa se preocupar com espaço duplo nem com caixa.</para>
    /// </summary>
    private static bool EhRateio(LinhaEmMontagem linha) =>
        linha.Rotulo.EndsWith(" RAT", StringComparison.Ordinal)
        || linha.Rotulo.EndsWith("-RAT", StringComparison.Ordinal);

    /// <summary>
    /// Se a conta é de transporte terceirizado — <c>TRANSPORTE T</c> no começo do nome.
    ///
    /// <para>O espaço depois do <c>T</c> é obrigatório, e a comparação com o nome inteiro
    /// cobre um centro que se chamasse só `TRANSPORTE T`. Ver a armadilha em
    /// <see cref="AgruparFamilias"/>: sem o espaço, um `TRANSPORTE TERCEIRIZADO` futuro
    /// entraria junto sem ninguém perceber.</para>
    /// </summary>
    private static bool EhTransporteTerceirizado(LinhaEmMontagem linha) =>
        linha.Rotulo.StartsWith("TRANSPORTE T ", StringComparison.Ordinal)
        || linha.Rotulo == "TRANSPORTE T";

    /// <summary>
    /// A família da linha, que é a ordem dela dentro do bloco: rateio, transporte
    /// terceirizado, resto. Ver <see cref="AgruparFamilias"/>.
    /// </summary>
    private static int Familia(LinhaEmMontagem linha) =>
        EhRateio(linha) ? 0
        : EhTransporteTerceirizado(linha) ? 1
        : 2;

    /// <summary>
    /// Sobe os créditos para logo abaixo do `LUCRO BRUTO` e cria o `SUBTOTAL POSITIVO`.
    ///
    /// <para>Pedido do Gabriel em 14/09/2026, para C. Custo Principal. `RATEIO DESP.
    /// CORPORATIVAS` e `VERBAS MARGEM` nascem no bloco pós-operacional, entre o `RESULTADO
    /// OPERACIONAL` e o `LUCRO LIQUIDO`, e passam a aparecer junto do lucro que ajudam a
    /// formar. A linha nova é a soma dos três.</para>
    ///
    /// <para><b>A ordem sai daqui, e não de `EPCPARDRE`.</b> A ordem de exibição é a coluna
    /// `ID` daquela tabela — que é <b>do Winthor</b>, compartilhada com a 9815 e com quem
    /// mais a leia. Reordenar no banco mudaria a rotina antiga junto; reordenar aqui muda só
    /// a nossa tela.</para>
    ///
    /// <para><b>Muda um número, e um só: o `RESULTADO OPERACIONAL`.</b> Ele era
    /// `LUCRO BRUTO + Sub-Total` e passa a ser `SUBTOTAL POSITIVO + Sub-Total`, para a tela
    /// voltar a fechar lendo de cima para baixo — decisão do Gabriel na mesma conversa,
    /// sabendo que isso o afasta da 9815. Registrado em `docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md`.</para>
    ///
    /// <para><b>O `LUCRO LIQUIDO` não muda, e não há contagem dupla</b>: ele é
    /// `LUCRO BRUTO + Total das Despesas`, e as duas promovidas continuam com
    /// <c>AntesLl = 'S'</c>, entrando no `Total das Despesas` exatamente uma vez. Vale a
    /// identidade `LUCRO LIQUIDO = RESULTADO OPERACIONAL + Σ(pós-operacional restante)` —
    /// as promovidas saem do lado direito e entram no esquerdo, e o total se conserva.</para>
    ///
    /// <para>Nas outras três dimensões a lista sai vazia, a linha nova não é criada e o
    /// `RESULTADO OPERACIONAL` continua sendo `LUCRO BRUTO + Sub-Total` — porque
    /// `SUBTOTAL POSITIVO = LUCRO BRUTO + Σ∅`.</para>
    /// </summary>
    private static List<LinhaEmMontagem> PromoverCreditos(
        List<LinhaEmMontagem> linhas,
        string analise)
    {
        if (!string.Equals(analise, AnaliseComCreditosPromovidos, StringComparison.OrdinalIgnoreCase))
        {
            return linhas;
        }

        // As flags já estão dentro da identidade (`96|NSS`), então não há o que conferir
        // além dela — era o `AntesRo`/`AntesLl` solto que separava as duas ocorrências do
        // rateio quando a regra casava o rótulo.
        static bool EhCredito(LinhaEmMontagem l) =>
            !l.Calculada && CreditosPromovidos.Contains(Identidade(l.Estrutura));

        var promovidas = linhas
            .Where(EhCredito)
            .Select(l => l with { Promovida = true })
            .ToList();

        // Sem as linhas no cadastro não há o que promover, e inventar um SUBTOTAL POSITIVO
        // igual ao LUCRO BRUTO só acrescentaria uma linha repetida à tela.
        if (promovidas.Count == 0) return linhas;

        var destino = linhas.FindIndex(l => l.Calculada && l.Rotulo == LucroBruto);
        if (destino < 0) return linhas;

        var modelo = linhas[destino].Estrutura;
        var subtotal = new LinhaEmMontagem(
            new LinhaEstruturaDre
            {
                // `-5` é o primeiro código calculado livre: o cadastro usa de `-1` a `-4`.
                // Ver `docs/plataforma/SCHEMA_BANCO.md`.
                Id = modelo.Id,
                CodGruConta = "-5",
                Grupo = "SUBTOTAL POSITIVO",
                InfContas = "S",
                Cor = modelo.Cor,
                // Fora dos três blocos de propósito: totalizador não é parcela de
                // totalizador nenhum, e marcar `AntesLl = 'S'` aqui somaria o LUCRO BRUTO
                // de novo dentro do `Total das Despesas`.
                AntesRo = "N",
                AntesLl = "N",
                AntesLf = "N",
            },
            SubtotalPositivo,
            Calculada: true);

        var resultado = new List<LinhaEmMontagem>(linhas.Count + 1);
        foreach (var (linha, i) in linhas.Select((l, i) => (l, i)))
        {
            if (EhCredito(linha)) continue;

            resultado.Add(linha);
            if (i == destino)
            {
                // A ordem entre as promovidas é a do cadastro, não a da lista de nomes:
                // quem lê a tela ao lado da 9815 encontra a mesma sequência relativa.
                resultado.AddRange(promovidas);
                resultado.Add(subtotal);
            }
        }

        return resultado;
    }

    /// <summary>
    /// Qual detalhamento a linha abre com duplo clique — a lista que o Gabriel levantou na
    /// 9815 em 01/09/2026.
    ///
    /// <para><b>As linhas de grupo saem das flags, não de uma lista de nomes.</b> A lista
    /// original nomeava RECEITAS FINANCEIRAS, COMPENSAÇÃO DE IMPOSTOS, RATEIO DESP.
    /// CORPORATIVAS e INDENIZACAO DE MERC. VENC., e essas quatro são exatamente as
    /// não-calculadas com `AntesRO = 'N'` e `AntesLL = 'S'` — o bloco entre RESULTADO
    /// OPERACIONAL e LUCRO LIQUIDO. Escrever os nomes aqui deixaria a tela mentir no dia em
    /// que alguém cadastrar a quinta.</para>
    ///
    /// <para>Entre as calculadas só três abrem, e essas sim vão por rótulo: não há flag que
    /// distinga RECEITA BRUTA de CMV LIQ.</para>
    ///
    /// <para><b>Linha sem lançamento em PCLANC abre detalhamento do mesmo jeito.</b> Em
    /// 11/09/2026 esta função ganhou uma guarda que devolvia <c>null</c> quando a linha não
    /// tinha lançamento, supondo que o detalhamento só sabia consultar <c>PCLANC</c> e que
    /// <c>RECEITA VENDA ATIVO</c> abriria uma tela vazia. <b>A suposição estava errada:</b>
    /// <see cref="DreDetalheQueries.Lancamentos"/> já trazia o mesmo <c>union all</c> de
    /// <c>PCNFSAID</c>/<c>PCPREST</c> que a 9815 usa, e a guarda passou a esconder um
    /// detalhamento que funcionava. Ela saiu no mesmo dia.</para>
    /// </summary>
    /// <summary>Em que bloco o detalhamento procura os lançamentos desta linha.</summary>
    private static string BlocoDeDetalhe(LinhaEstruturaDre e) =>
        e.AntesRo == "S" ? "operacional"
        : e.AntesLl == "S" ? "pos-operacional"
        : "orfa";

    private static DetalheDisponivelDto? ResolverDetalhe(
        LinhaEmMontagem l,
        (bool Valido, IReadOnlyList<string>? Chaves) sobra)
    {
        if (l.Calculada)
        {
            return l.Rotulo switch
            {
                // As duas primeiras abrem a MESMA tela na 9815, com a mesma consulta.
                //
                // `ABAT./DESC.` e `CMV LIQ.` **não abrem nada na 9815** — e passam a abrir
                // aqui porque a tela de receita por cliente já traz as duas como coluna, e
                // a dc9 mediu em 02/09/2026 que as duas colunas fecham ao centavo com as
                // respectivas linhas do DRE. Era detalhamento pronto atrás de um duplo
                // clique que ninguém tinha ligado.
                ReceitaBruta or ReceitaLiquida or AbatDesc or CmvLiq
                    => new("receita-por-cliente", null, null),
                Devolucao
                    => new("devolucao-por-motivo", null, null),

                // As três informativas quebram por PRODUTO, no mesmo formato da devolução
                // por motivo: eixo, contagem de notas, valor e participação. ST é imposto
                // de item — nasce da classificação fiscal da mercadoria —, então é nesse
                // eixo que a pergunta "por que subiu" tem resposta.
                //
                // O imposto viaja em `Bloco`, que já é o campo que passa por lista fechada
                // antes de virar SQL.
                St     => new("imposto-por-produto", "st", null),
                Pis    => new("imposto-por-produto", "pis", null),
                Cofins => new("imposto-por-produto", "cofins", null),

                _   => null,
            };
        }

        // A linha que subiu para as despesas operacionais mantém o bloco que tinha: os
        // lançamentos dela não se mudaram de lugar, só a soma de que participam.
        var bloco = l.BlocoDeDetalheOriginal ?? BlocoDeDetalhe(l.Estrutura);

        // Conta subida fora da Conta Gerencial: só a sobra. Nenhuma sobra = nada a abrir.
        if (sobra.Valido)
        {
            return sobra.Chaves is { Count: > 0 } chaves
                ? new("lancamentos", bloco, l.Estrutura.CodGruConta, chaves)
                : null;
        }

        return new("lancamentos", bloco, l.Estrutura.CodGruConta);
    }

    /// <summary>
    /// De que outras linhas cada totalizador é feito.
    ///
    /// <para>É o detalhamento das cinco linhas que não vêm do banco: o valor delas é
    /// aritmética sobre linhas que já estão na resposta. Perguntar ao Oracle de onde vem o
    /// `LUCRO LIQUIDO` seria refazer no banco uma conta que já foi feita aqui — e abriria a
    /// porta para os dois números discordarem.</para>
    ///
    /// <para>As parcelas vão <b>por referência</b>, e é isso que garante que a tela de
    /// composição não pode mostrar um total diferente das linhas que ela lista: os dois
    /// lados leem o mesmo valor.</para>
    ///
    /// <para>Os blocos saem das flags, como no resto do montador. `SUB-TOTAL` é a soma das
    /// linhas com `AntesRo = 'S'`; `TOTAL DAS DESPESAS` acrescenta a ele as de
    /// `AntesLl = 'S'`. Nomear as linhas aqui faria a tela mentir no dia em que o cadastro
    /// mudasse.</para>
    /// </summary>
    private static IReadOnlyList<ParcelaDto> ResolverComposicao(
        LinhaEmMontagem linha,
        List<LinhaEmMontagem> todas,
        string[] chaves)
    {
        if (!linha.Calculada) return [];

        ParcelaDto? PorRotulo(string rotulo)
        {
            var i = todas.FindIndex(x => x.Calculada && x.Rotulo == rotulo);
            return i < 0 ? null : new ParcelaDto(chaves[i], todas[i].Estrutura.Grupo.Trim(), 1);
        }


        // `!Informativa` importa: a parcela é o que ENTRA na soma, e a tela de composição
        // mostra as parcelas ao lado do total. Listar uma linha que não soma faria a
        // conferência do leitor não fechar por exatamente o valor dela.
        List<ParcelaDto> DoBloco(Func<LinhaEstruturaDre, bool> pertence) =>
            todas
                .Select((x, i) => (x, i))
                .Where(p => !p.x.Calculada && !p.x.Informativa && pertence(p.x.Estrutura))
                .Select(p => new ParcelaDto(chaves[p.i], p.x.Estrutura.Grupo.Trim(), 1))
                .ToList();

        List<ParcelaDto> Promovidas() =>
            todas
                .Select((x, i) => (x, i))
                .Where(p => p.x.Promovida)
                .Select(p => new ParcelaDto(chaves[p.i], p.x.Estrutura.Grupo.Trim(), 1))
                .ToList();

        List<ParcelaDto?> partes = linha.Rotulo switch
        {
            // O CMV já chega negativo na linha, então aqui é soma, não subtração.
            LucroBruto => [PorRotulo(ReceitaLiquida), PorRotulo(CmvLiq)],
            SubtotalPositivo => [PorRotulo(LucroBruto), .. Promovidas()],
            // Parte do SUBTOTAL POSITIVO onde ele existe. Nas outras dimensões `PorRotulo`
            // não acha a linha e a composição cai no LUCRO BRUTO — a mesma que sempre foi,
            // e a mesma parcela que a fórmula usa lá em `MontarMes`.
            ResultadoOperacional =>
                [PorRotulo(SubtotalPositivo) ?? PorRotulo(LucroBruto), PorRotulo(SubTotal)],
            LucroLiquido => [PorRotulo(LucroBruto), PorRotulo(TotalDespesas)],
            _ => [],
        };

        var referenciadas = partes.OfType<ParcelaDto>().ToList();

        return linha.Rotulo switch
        {
            SubTotal => DoBloco(e => e.AntesRo == "S"),
            TotalDespesas => [.. PorRotulo(SubTotal) is { } s ? new[] { s } : [],
                              .. DoBloco(e => e.AntesRo != "S" && e.AntesLl == "S")],
            _ => referenciadas,
        };
    }

    /// <summary>
    /// Chave estável de cada linha, na ordem da estrutura. Ver <see cref="LinhaDreDto.ChaveOrdem"/>.
    ///
    /// <para>A tupla é a mesma usada para indexar as despesas — se duas linhas a compartilhassem,
    /// as duas receberiam o mesmo valor e o DRE já estaria errado hoje. O contador de repetição
    /// existe para que, se isso um dia acontecer, a ordem salva não seja o lugar onde o problema
    /// aparece.</para>
    /// </summary>
    private static string[] GerarChavesOrdem(List<LinhaEmMontagem> linhas)
    {
        var vistas = new Dictionary<string, int>();
        var chaves = new string[linhas.Count];

        for (var i = 0; i < linhas.Count; i++)
        {
            var e = linhas[i].Estrutura;
            // A MESMA função que as regras de promoção e de informativa usam, de propósito:
            // se as duas montassem a string em separado, elas poderiam divergir, e a regra
            // deixaria de casar sem nada na tela mudar.
            var chave = Identidade(e);

            var repeticao = vistas.GetValueOrDefault(chave) + 1;
            vistas[chave] = repeticao;

            chaves[i] = repeticao == 1 ? chave : $"{chave}#{repeticao}";
        }

        return chaves;
    }

    /// <summary>Valores de todas as linhas em um mês, na ordem da estrutura.</summary>
    /// <summary>
    /// <b>O RATEIO POR FORNECEDOR</b> — tira o exclusivo, rateia o resto, soma de volta.
    ///
    /// <para>Lido no <c>UBase.pas</c>, linhas 5797-5812, e medido na
    /// <c>dc74</c>:</para>
    ///
    /// <code>
    /// rValor := (VLREALIZADO - VPAGO_EXCLUSIVO_FORNEC) * VlPartFornec;
    /// rValor := rValor + VPAGO_EXCLUSIVO_FORNEC;
    /// </code>
    ///
    /// <para><b>A parte exclusiva nunca é rateada, em conta nenhuma</b> — e não só nos centros
    /// 90 e 25. É isso que faz Grupo de Contas fechar igual a C.Custo Principal com o filtro
    /// ligado: lá o valor exclusivo está diluído dentro de contas misturadas, e esta subtração
    /// o preserva.</para>
    ///
    /// <para><b>Sem filtro a participação é 1 e o exclusivo é 0</b>, e a conta inteira vira
    /// <c>valor</c>. Não é "praticamente igual": é o mesmo <c>decimal</c>, porque multiplicar
    /// por <c>1m</c> e somar <c>0m</c> não muda bit nenhum.</para>
    ///
    /// <para><b>Sem arredondar.</b> O Delphi soma o valor cheio em <c>SomaDesp</c> e arredonda
    /// só na hora de escrever na grade; arredondar aqui faria os totalizadores divergirem da
    /// 9815 nos centavos, que é exatamente o erro que a divergência 8 documenta — mas na
    /// direção oposta.</para>
    /// </summary>
    private static decimal Ratear(decimal valor, decimal exclusivo, decimal participacao) =>
        (valor - exclusivo) * participacao + exclusivo;

    /// <summary>
    /// O PROVISIONADO de cada linha numa coluna — gêmeo de <see cref="MontarMes"/>, com as
    /// MESMAS somas (opção 1, 14/10/2026; a evolução da §8 da spec).
    ///
    /// <list type="bullet">
    ///   <item>conta: o aberto da tupla, rateado como o Valor;</item>
    ///   <item><c>SUBTOTAL POSITIVO</c>: os créditos promovidos (o LUCRO BRUTO não tem P);</item>
    ///   <item><c>Sub-Total</c>: as operacionais;</item>
    ///   <item><c>RESULTADO OPERACIONAL</c>: SUBTOTAL POSITIVO + Sub-Total;</item>
    ///   <item><c>TOTAL DAS DESPESAS</c> e <c>LUCRO LIQUIDO</c>: operacionais e
    ///   pós-operacionais (os promovidos já estão nas pós-operacionais, como no Valor);</item>
    ///   <item>receita, deduções, CMV, LUCRO BRUTO e o que não somar: nulo.</item>
    /// </list>
    ///
    /// <para>Informativa fica de fora das somas, como no Valor — ela "não soma". A coluna sem
    /// nenhum aberto devolve tudo nulo: mês todo pago não ganha colunas.</para>
    ///
    /// <para><b>Arredondamento como o Valor</b>: a conta é arredondada sozinha, e o
    /// totalizador é a soma em precisão cheia, arredondada no fim.</para>
    /// </summary>
    /// <para><b>Serve também ao CONFIRMADO</b> (24/11/2026): <paramref name="lista"/> diz de
    /// qual parcela se trata — <c>c.Abertos</c> ou <c>c.Confirmados</c> —, e as somas são as
    /// mesmas. É o que faz o Vl. Confirmado do LUCRO LIQUIDO bater com o das contas.</para>
    private static decimal?[] MontarMesProvisionado(
        List<LinhaEmMontagem> linhas,
        Dictionary<(string, string, string, string, string), (decimal Valor, decimal Exclusivo)>
            valorAberto,
        ColunaApuracao c,
        IReadOnlyList<DespesaDre>? lista)
    {
        var p = new decimal?[linhas.Count];
        if (lista is not { Count: > 0 }) return p;

        var participacao = c.Faturamento?.Participacao ?? 1m;
        decimal operacional = 0m, posOperacional = 0m, promovida = 0m;

        for (var i = 0; i < linhas.Count; i++)
        {
            var l = linhas[i];
            if (l.Calculada) continue;

            var (aberto, exclusivo) = valorAberto.GetValueOrDefault(
                (l.Estrutura.CodGruConta, l.Estrutura.AntesRo, l.Estrutura.AntesLl,
                 l.Estrutura.AntesLf, c.Chave));
            var v = Ratear(aberto, exclusivo, participacao);
            p[i] = Arredondar(v);

            if (!l.Informativa)
            {
                if (l.Estrutura.AntesRo == "S") operacional += v;
                else if (l.Estrutura.AntesLl == "S") posOperacional += v;
            }

            if (l.Promovida) promovida += v;
        }

        for (var i = 0; i < linhas.Count; i++)
        {
            var l = linhas[i];
            if (!l.Calculada) continue;

            decimal? total = l.Rotulo switch
            {
                SubtotalPositivo => promovida,
                SubTotal => operacional,
                ResultadoOperacional => promovida + operacional,
                TotalDespesas => operacional + posOperacional,
                LucroLiquido => operacional + posOperacional,
                _ => null,
            };
            p[i] = total is null ? null : Arredondar(total.Value);
        }

        return p;
    }

    private static decimal[] MontarMes(
        List<LinhaEmMontagem> linhas,
        Dictionary<(string, string, string, string, string), (decimal Valor, decimal Exclusivo)>
            valorDespesa,
        FaturamentoDre? f,
        string mesAno,
        List<string> avisos)
    {
        var valores = new decimal[linhas.Count];

        // 1 sem filtro — ver `FaturamentoDre.Participacao`.
        var participacao = f?.Participacao ?? 1m;

        for (var i = 0; i < linhas.Count; i++)
        {
            var l = linhas[i];
            if (l.Calculada)
            {
                valores[i] = 0m;
                continue;
            }

            var (valor, exclusivo) = valorDespesa.GetValueOrDefault(
                (l.Estrutura.CodGruConta, l.Estrutura.AntesRo, l.Estrutura.AntesLl,
                 l.Estrutura.AntesLf, mesAno));

            valores[i] = Ratear(valor, exclusivo, participacao);
        }

        var somaOperacional = 0m;
        var somaPosOperacional = 0m;
        // Os créditos promovidos. Eles continuam dentro de `somaPosOperacional` — a promoção
        // é de POSIÇÃO, não de bloco —, e é por isso que o `Total das Despesas` e o
        // `LUCRO LIQUIDO` não mudam de valor. Ver `PromoverCreditos`.
        var somaPromovida = 0m;
        for (var i = 0; i < linhas.Count; i++)
        {
            if (linhas[i].Calculada) continue;

            // Informativa fica de fora dos DOIS blocos — é o que "não soma" quer dizer.
            if (!linhas[i].Informativa)
            {
                if (linhas[i].Estrutura.AntesRo == "S") somaOperacional += valores[i];
                else if (linhas[i].Estrutura.AntesLl == "S") somaPosOperacional += valores[i];
            }

            if (linhas[i].Promovida) somaPromovida += valores[i];
        }

        var lucroBruto = f?.LucroBruto ?? 0m;
        var totalDespesas = somaOperacional + somaPosOperacional;

        // Nas dimensões sem promoção a soma é zero, e o SUBTOTAL POSITIVO — que nem existe
        // como linha ali — vale o próprio LUCRO BRUTO. É o que mantém o RESULTADO
        // OPERACIONAL delas idêntico ao da 9815 com uma fórmula só.
        var subtotalPositivo = lucroBruto + somaPromovida;

        for (var i = 0; i < linhas.Count; i++)
        {
            if (!linhas[i].Calculada) continue;

            valores[i] = linhas[i].Rotulo switch
            {
                ReceitaBruta => f?.ReceitaBruta ?? 0m,
                AbatDesc => -(f?.AbatDesc ?? 0m),
                Devolucao => -(f?.Devolucao ?? 0m),
                St => -(f?.StLiq ?? 0m),
                Pis => -(f?.PisLiq ?? 0m),
                Cofins => -(f?.CofinsLiq ?? 0m),
                ReceitaLiquida => f?.ReceitaLiquida ?? 0m,
                CmvLiq => -(f?.CmvLiq ?? 0m),
                LucroBruto => lucroBruto,
                SubtotalPositivo => subtotalPositivo,
                SubTotal => somaOperacional,
                ResultadoOperacional => subtotalPositivo + somaOperacional,
                TotalDespesas => totalDespesas,
                // Continua saindo do LUCRO BRUTO, e não do SUBTOTAL POSITIVO: os créditos
                // promovidos já estão dentro de `totalDespesas`, e somá-los aqui de novo
                // pelo subtotal os contaria duas vezes.
                LucroLiquido => lucroBruto + totalDespesas,
                _ => Desconhecida(linhas[i], avisos),
            };
        }

        return valores;
    }

    /// <summary>
    /// O código estável da linha, para o front não ter de reconhecê-la pelo rótulo.
    /// Ver <see cref="LinhaDreDto.Papel"/>.
    ///
    /// <para><b>Conta devolve <c>null</c>.</b> Só as calculadas têm papel — são elas que
    /// carregam fórmula, e é por isso que o front precisa saber qual é qual.</para>
    ///
    /// <para>Este <c>switch</c> é gêmeo do de <see cref="MontarMes"/>, de propósito: os dois
    /// leem o mesmo <see cref="LinhaEmMontagem.Rotulo"/>. Se um rótulo mudar no cadastro, os
    /// dois param juntos — a linha sai zerada E sem papel, em vez de sair com número certo e
    /// papel errado, que é o estrago silencioso.</para>
    /// </summary>
    private static string? PapelDaLinha(LinhaEmMontagem l) => !l.Calculada ? null : l.Rotulo switch
    {
        ReceitaBruta => "receita-bruta",
        AbatDesc => "abat-desc",
        Devolucao => "devolucao",
        St => "st",
        Pis => "pis",
        Cofins => "cofins",
        ReceitaLiquida => "receitas-liquidas",
        CmvLiq => "cmv",
        LucroBruto => "lucro-bruto",
        SubtotalPositivo => "subtotal-positivo",
        SubTotal => "sub-total",
        ResultadoOperacional => "resultado-operacional",
        TotalDespesas => "total-despesas",
        LucroLiquido => "lucro-liquido",
        _ => null,
    };

    /// <summary>
    /// Linha calculada com rótulo não reconhecido: zero e aviso, nunca número inventado.
    /// O aviso sai uma vez só, não por mês.
    /// </summary>
    private static decimal Desconhecida(LinhaEmMontagem l, List<string> avisos)
    {
        var aviso =
            $"Linha calculada não reconhecida: '{l.Estrutura.Grupo}' " +
            $"(chave {l.Estrutura.CodGruConta}). Exibida com valor zero.";

        if (!avisos.Contains(aviso))
        {
            avisos.Add(aviso);
        }

        return 0m;
    }

    /// <summary>
    /// `%AV` de um mês. RECEITA BRUTA nunca tem — é a própria base.
    ///
    /// <para><b>Com base zero, os dois grupos se comportam diferente</b>, e não é capricho
    /// nosso: é o que a 9815 faz. Conferido em 31/08/2026 num mês sem movimento nenhum
    /// (dezembro/2026, filial 7), onde as 13 linhas saem zeradas nas duas telas:</para>
    ///
    /// <list type="bullet">
    ///   <item>as <b>cinco deduções</b> — base RECEITA BRUTA — mostram <c>0,000</c>;</item>
    ///   <item>de RECEITAS LIQUIDAS para baixo — base RECEITAS LIQUIDAS — a célula fica
    ///         <b>vazia</b>.</item>
    /// </list>
    ///
    /// <para>Os dois grupos já usam bases diferentes, então têm caminhos distintos no
    /// Delphi; um devolve zero quando não consegue dividir, o outro não escreve nada.</para>
    ///
    /// <para><b>Só sabemos o comportamento quando o valor também é zero.</b> Um mês com
    /// RECEITA BRUTA zerada mas com abatimento lançado seria outro caso, e não foi observado.
    /// Ver `docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md`.</para>
    /// </summary>
    private static decimal? CalcularAv(LinhaEmMontagem l, decimal valor, FaturamentoDre? f)
    {
        if (l.Rotulo == ReceitaBruta) return null;

        var ehDeducao = BaseReceitaBruta.Contains(l.Rotulo);
        if (f is null) return ehDeducao ? 0m : null;

        // A PARTICIPAÇÃO NO LUGAR DO 100,000.
        //
        // A linha RECEITAS LIQUIDAS é a base do próprio %AV, então sem filtro ela marca
        // 100,000 — e é justamente por ser previsível que a 9815 aproveita aquela célula para
        // contar outra coisa: com fornecedor selecionado ela escreve `P.23,852%`, a fatia que
        // o fornecedor representa na receita da filial (UBase.pas:6189).
        //
        // Aqui devolvemos o NÚMERO; o `P.` é decisão da tela, que é quem sabe desenhar.
        //
        // Sem filtro a participação é exatamente 1 e isto devolve 100 — o mesmo que a divisão
        // abaixo daria. Nenhuma tela muda por causa desta linha enquanto ninguém filtrar.
        if (l.Rotulo == ReceitaLiquida)
        {
            return f.Participacao * 100m;
        }

        var baseCalculo = ehDeducao ? f.ReceitaBruta : f.ReceitaLiquida;
        if (baseCalculo != 0m) return valor / baseCalculo * 100m;

        return ehDeducao ? 0m : null;
    }

    /// <summary>
    /// `%AV` do bloco TOTAL.
    ///
    /// <para><b>As cinco deduções não têm `%AV` no total</b> — a 9815 deixa a célula em
    /// branco ali, embora as preencha nas colunas de cada mês. Verificado na exportação de
    /// dois meses: RECEITA BRUTA, ABAT./DESC., DEVOLUCAO, ST, PIS e COFINS vêm todas vazias
    /// na coluna `% AV` do TOTAL, e o preenchimento começa em RECEITAS LIQUIDAS.</para>
    /// </summary>
    private static decimal? CalcularAvTotal(
        LinhaEmMontagem l, decimal valor, IEnumerable<FaturamentoDre?> porColuna)
    {
        // Coluna sem movimento entra como `null` e não conta na base — é o mesmo que era
        // feito quando a lista só tinha os meses que voltaram do banco.
        var comMovimento = porColuna.Where(f => f is not null).ToList();

        if (l.Rotulo == ReceitaBruta || BaseReceitaBruta.Contains(l.Rotulo)
            || comMovimento.Count == 0)
        {
            return null;
        }

        var baseCalculo = comMovimento.Sum(m => m!.ReceitaLiquida);

        // No TOTAL a participação é a do período inteiro, e não a média das mensais: a 9815
        // divide soma por soma, e um mês fraco pesaria igual a um mês forte se fosse média.
        if (l.Rotulo == ReceitaLiquida)
        {
            var baseTotal = comMovimento.Sum(m => m!.ReceitaLiquidaTotal);
            return baseTotal == 0m ? null : baseCalculo / baseTotal * 100m;
        }

        return baseCalculo == 0m ? null : valor / baseCalculo * 100m;
    }

    /// <summary>
    /// Variação sobre o mês anterior. Duas exceções, ambas conferidas na exportação de
    /// dois meses:
    ///
    /// <list type="bullet">
    ///   <item><b>Primeiro mês do período: zero</b>, não vazio. Não há com o que comparar,
    ///         e a 9815 escreve `0,00` na coluna inteira.</item>
    ///   <item><b>Mês anterior igual a zero: vazio.</b> `AJUSTE ESTOQUE ALMOXARIFADO` sai de
    ///         0,00 para 43.490,64 e a célula fica em branco — divisão por zero vira
    ///         ausência, não infinito. Já o caminho inverso tem valor: `Receitas
    ///         Financeiras` cai de 477.269,87 para 0,00 e mostra (100,000).</item>
    /// </list>
    /// </summary>
    private static decimal? CalcularAh(decimal valor, decimal? anterior)
    {
        if (anterior is null) return 0m;
        if (anterior.Value == 0m) return null;
        return (valor / anterior.Value - 1m) * 100m;
    }

    private static bool EhNaoSoma(LinhaEmMontagem l) =>
        l.Informativa ||
        NaoSomamNoCabecalho.Contains(l.Rotulo) ||
        (!l.Calculada && l.Estrutura.AntesLl == "N");

    /// <summary>
    /// Duas casas, half-to-even — o padrao do .NET e o comportamento observado na 9815.
    /// Aplicado ao valor de cada mes ANTES da soma, e a media depois da divisao.
    /// </summary>
    private static decimal Arredondar(decimal valor) => Math.Round(valor, 2);

    /// <summary>
    /// O rótulo da linha em forma comparável: maiúsculas, sem espaço nas pontas e com
    /// <b>qualquer sequência de espaços virando um só</b>.
    ///
    /// <para><b>A última parte não é preciosismo.</b> O cadastro tem `VERBAS MARGEM` escrito
    /// com <b>espaço não separável</b> (U+00A0) no meio, e não com o espaço comum. Um
    /// `Trim().ToUpper()` devolve uma string que <i>parece</i> `"VERBAS MARGEM"` em qualquer
    /// log, em qualquer depurador e em qualquer tela — e não é igual a ela. A promoção dos
    /// créditos ficou silenciosamente pela metade até isso aparecer, em 14/09/2026, numa
    /// simulação da regra sobre a exportação da 9815.</para>
    ///
    /// <para><c>Split(null)</c> quebra por <c>char.IsWhiteSpace</c>, que inclui o U+00A0 —
    /// é o que faz a colagem seguinte devolver o texto com espaços comuns.</para>
    /// </summary>
    private static string Normalizar(string descricao) =>
        string.Join(' ', descricao.ToUpperInvariant().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    /// <param name="Promovida">
    /// Crédito que subiu para debaixo do LUCRO BRUTO e compõe o SUBTOTAL POSITIVO.
    /// Ver <see cref="PromoverCreditos"/>.
    /// </param>
    /// <param name="Informativa">
    /// Aparece com valor e não entra em totalizador nenhum. Ver <see cref="MarcarInformativas"/>.
    /// </param>
    private sealed record LinhaEmMontagem(
        LinhaEstruturaDre Estrutura,
        string Rotulo,
        bool Calculada,
        bool Promovida = false,
        bool Informativa = false,
        /// <summary>
        /// O bloco de detalhamento que a linha tinha <b>antes</b> de
        /// <see cref="SubirParaOperacional"/> mexer nas flags dela, ou nulo para quem não
        /// subiu. Guardar o valor antigo, em vez de deduzir da lista de contas, mantém a
        /// regra certa no dia em que uma delas passar a ser operacional no cadastro. A linha
        /// que reúne lançamentos de dois blocos leva <c>antes-do-lucro</c> — ver
        /// <see cref="DescerParaPosOperacional"/>.
        /// </summary>
        string? BlocoDeDetalheOriginal = null,
        /// <summary>
        /// A identidade da linha logo acima, para quem está preso a ela, ou nulo. Ver
        /// <see cref="PorLogoAbaixo"/>.
        /// </summary>
        string? LogoAbaixoDe = null);
}
