using System.Globalization;
using System.Text.RegularExpressions;

namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// O que muda de uma base para outra — e nada além disso.
///
/// <para><b>Cada campo corresponde a um literal que estava fixo no código</b>, e a lista só
/// cresce quando um literal novo for achado e medido. Não há campo "por precaução". O
/// Delphi resolve isto com <c>if bBaseMRURAL</c> espalhado pelo fonte; aqui a diferença é
/// um objeto de configuração, e uma terceira base entra sem mexer em consulta.</para>
///
/// <para>As consultas trazem MARCADORES (<c>@@SECAO_SEM_CUSTO@@</c>…), e
/// <see cref="Aplicar"/> os troca antes de a consulta ir ao Oracle. <b>Marcador que sobrar
/// dá erro</b>, em vez de seguir com o valor errado calado.</para>
/// </summary>
public sealed class RegrasDaBase
{
    public const string MarcadorSecaoSemCusto = "@@SECAO_SEM_CUSTO@@";
    public const string MarcadorFiliaisForaDoFiltro = "@@FILIAIS_FORA_DO_FILTRO@@";
    public const string MarcadorFiliaisForaDaPermissao = "@@FILIAIS_FORA_DA_PERMISSAO@@";
    public const string MarcadorRateioRc = "@@RATEIO_RC@@";
    public const string MarcadorCodcontaLanc = "@@CODCONTA_LANC@@";

    /// <summary>
    /// Completa um <c>when FIN.CODCONTA in (...)</c> das flags com as contas subidas para as
    /// despesas operacionais: <c>or FIN.CODCONTA in (3000067, 3000080)</c>. Vazio quando a
    /// base não sobe nenhuma. Ver <see cref="ContasSubidasParaOperacional"/>.
    /// </summary>
    public const string MarcadorOuContaSubida = "@@OU_CONTA_SUBIDA@@";

    /// <summary>
    /// A coluna <c>CONTASUBIDA</c> das consultas de despesa: a conta, em texto, quando o
    /// lançamento é de uma conta subida; nulo para todo o resto.
    /// </summary>
    public const string MarcadorContaSubida = "@@CONTA_SUBIDA@@";

    /// <summary>O departamento que o estoque da Rentabilidade deixa de fora, como número.</summary>
    public const string MarcadorDeptoForaDoEstoque = "@@DEPTO_FORA_DO_ESTOQUE@@";

    /// <summary>
    /// Os fornecedores que o estoque da Rentabilidade deixa de fora. <b>É paramétrico</b>: a
    /// coluna vem dentro do marcador (<c>@@FORNECEDORES_FORA_DO_ESTOQUE@@PROD.codfornec@@</c>),
    /// porque o bloco de estoque usa aliases diferentes nos dois ramos (UBase.pas:16306,
    /// :16424). Um fornecedor vira <c>AND &lt;coluna&gt; &lt;&gt; 3478</c> (o texto do Delphi,
    /// UBase.pas:16424-16425); dois ou mais, <c>AND &lt;coluna&gt; NOT IN (a,b)</c>; nada se a lista é vazia.
    ///
    /// <para><b>Fica FORA de <see cref="Marcadores"/></b>: aquela lista é de marcadores nus, que
    /// <see cref="Aplicar"/> expande sozinhos — o <c>verificar_regras.cs</c> chama
    /// <c>Aplicar(marcador)</c> para cada item, e este, sem a coluna e o <c>@@</c> final, não
    /// casaria a regex e cairia na exceção de "marcador sobrando".</para>
    /// </summary>
    public const string MarcadorFornecedoresForaDoEstoque = "@@FORNECEDORES_FORA_DO_ESTOQUE@@";

    // O grupo e a conta agrupadora do ICMS, como o Delphi os fixa (UBase.pas GetValorGrupo e
    // ULanc.pas): conta cujo nome tem ICMS e cujo grupo é 303 passa a ser a 3003007.
    private const int GrupoDeContasDoIcms = 303;
    private const int ContaAgrupadoraDoIcms = 3003007;

    // O rateio vira uma subconsulta que expõe as MESMAS quatro colunas que as consultas leem
    // de `RC` (recnum, codconta, valor, codigocentrocusto) — o Step 2 desta tarefa confere.
    private const string RateioComIcms =
        "(select rt.recnum, " +
        "case when upper(cta.conta) like '%ICMS%' and cta.grupoconta = 303 then 3003007 " +
        "else rt.codconta end as codconta, " +
        "rt.valor, rt.codigocentrocusto " +
        "from PCRATEIOCENTROCUSTO rt, PCCONTA cta where rt.codconta = cta.codconta)";

    private const string CodcontaComIcms =
        "(SELECT case when upper(conta) like '%ICMS%' and grupoconta = 303 then 3003007 " +
        "else codconta end FROM PCCONTA WHERE CODCONTA = PCLANC.CODCONTA) as codconta";

    /// <summary>
    /// Todo marcador que <see cref="Aplicar"/> sabe expandir. O programa
    /// <c>docs/plataforma/validacao/verificar_regras.cs</c> imprime a expansão de cada um, e
    /// o <c>dc86</c> a compara com o que a Época tinha no SQL original.
    /// </summary>
    public static readonly IReadOnlyList<string> Marcadores =
    [
        MarcadorSecaoSemCusto,
        MarcadorFiliaisForaDoFiltro,
        MarcadorFiliaisForaDaPermissao,
        MarcadorRateioRc,
        MarcadorCodcontaLanc,
        MarcadorOuContaSubida,
        MarcadorContaSubida,
        MarcadorDeptoForaDoEstoque,
    ];

    /// <summary>Código da seção cujo custo o DRE zera. Época: 1601. Minas Rural (fonte): 1401.</summary>
    public int SecaoSemCusto { get; set; } = 1601;

    /// <summary>Departamento que o estoque da Rentabilidade deixa de fora (Época 16, Minas Rural 14;
    /// UBase.pas:16311, :16428). Não vale com o FCont.</summary>
    public int DepartamentoForaDoEstoque { get; set; } = 16;

    /// <summary>Fornecedores que o estoque da Rentabilidade deixa de fora (Época: 3478; Minas
    /// Rural: nenhum; UBase.pas:16306, :16424).</summary>
    public List<int> FornecedoresForaDoEstoque { get; set; } = [];

    /// <summary>Se as contas de ICMS (grupo 303) viram uma conta só. Ver BASE_MINAS_RURAL.md.</summary>
    public bool AgrupaIcms { get; set; }

    /// <summary>Filiais que o filtro da tela NÃO oferece. Vazia = todas.</summary>
    public List<string> FiliaisForaDoFiltro { get; set; } = [];

    /// <summary>Filiais que a permissão (<c>PCLIB</c>) NÃO conta. Vazia = todas.</summary>
    public List<int> FiliaisForaDaPermissao { get; set; } = [];

    /// <summary>
    /// Contas que o cadastro deixa fora do DRE (não estão no <c>EPCPARDRE</c>) e que entram
    /// nas <b>despesas operacionais</b> a pedido, como se estivessem cadastradas antes do
    /// <c>RESULTADO OPERACIONAL</c>. Época: <c>3000067</c> (Manutencao De Veiculos) e
    /// <c>3000080</c> (PNEUS E CAMARAS). Minas Rural: nenhuma — a regra foi medida só na
    /// Época, e o mesmo código pode ser outra conta lá.
    ///
    /// <para>Fora da Conta Gerencial, cada lançamento cai na linha da análise — o centro de
    /// custo principal, o centro ou o grupo — e só o que não acha linha fica na da conta. Ver
    /// <c>docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md §14</c>.</para>
    /// </summary>
    public List<long> ContasSubidasParaOperacional { get; set; } = [];

    /// <summary>
    /// Centros de custo principal que passam das despesas operacionais (antes do
    /// <c>Sub-Total</c>) para o bloco entre <c>RESULTADO OPERACIONAL</c> e <c>LUCRO LIQUIDO</c>.
    /// Só em C. Custo Principal. Época: <c>8101</c> (DESPESAS FINANCEIRAS), a pedido do Gabriel
    /// em 03/12/2026. Minas Rural: nenhum — a regra só se liga depois de medida contra a 9815
    /// de lá. Muda o Sub-Total e o RESULTADO OPERACIONAL; o LUCRO LIQUIDO não muda. Ver
    /// <c>docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md §24</c>.
    /// </summary>
    public List<string> CentrosDepoisDoOperacional { get; set; } = [];

    /// <summary>As fontes do custo médio do simulador de preço (18/12/2026).</summary>
    public static readonly IReadOnlyList<string> FontesDoCustoMedio = ["WINTHOR", "TRES_ENTRADAS"];

    /// <summary>
    /// A fonte do custo médio com que a grade do simulador abre: <c>WINTHOR</c> (o <c>PCEST.CUSTOFIN</c>,
    /// o da 9815) ou <c>TRES_ENTRADAS</c> (a média das 3 últimas entradas de compra). As duas bases:
    /// <c>WINTHOR</c> (Gabriel, 18/12/2026; spec 2026-12-18-simulador-custo-medio).
    /// </summary>
    public string CustoMedioPadrao { get; set; } = "WINTHOR";

    /// <summary>
    /// Linhas do bloco pós-operacional (<c>AntesRo = 'N'</c>, entre <c>RESULTADO OPERACIONAL</c>
    /// e <c>LUCRO LIQUIDO</c>) que sobem para as <b>despesas operacionais</b>, por dimensão: a
    /// chave é o código da análise (<c>ccusto-principal</c>, <c>conta-gerencial</c>,
    /// <c>grupo-contas</c>, <c>centro-custo</c>) e o valor, as chaves de linha daquela dimensão.
    ///
    /// <para>Época: a <c>INDENIZACAO DE MERC. VENC. E AVARIA</c> — <c>9701</c> em C. Custo
    /// Principal, <c>3000165</c> em Conta Gerencial e Grupo de Contas —, a pedido do Gabriel em
    /// 21/12/2026. Minas Rural: nenhuma. <b>Muda o Sub-Total, o RESULTADO OPERACIONAL e o
    /// LUCRO LIQUIDO</b>. Ver <c>docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md §25</c>.</para>
    /// </summary>
    public Dictionary<string, List<string>> PosOperacionaisAntesDoSubTotal { get; set; } = [];

    /// <summary>
    /// Linhas que ficam <b>sempre logo abaixo de outra</b>, por dimensão: a chave da linha e a
    /// chave da linha de cima. Só muda a ordem, e só dentro do mesmo bloco — <b>nenhum valor
    /// muda</b>. Sem a linha de cima no bloco, a de baixo fica onde já estava.
    ///
    /// <para>Época: em C. Custo Principal, a <c>INDENIZACAO DE MERC. VENC. E AVARIA</c>
    /// (<c>9701</c>) abaixo da <c>COMPRAS - RAT</c> (<c>1101</c>), a pedido do Gabriel em
    /// 22/12/2026. As outras dimensões não têm a <c>COMPRAS - RAT</c>. Minas Rural: nenhuma.
    /// Ver <c>docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md §26</c>.</para>
    /// </summary>
    public Dictionary<string, Dictionary<string, string>> LinhasLogoAbaixoDe { get; set; } = [];

    /// <summary>Os pares de <see cref="LinhasLogoAbaixoDe"/> de uma dimensão; vazio se não houver.</summary>
    public IReadOnlyDictionary<string, string> LinhasLogoAbaixoDa(string? analise) =>
        LinhasLogoAbaixoDe
            .FirstOrDefault(p => string.Equals(p.Key, analise, StringComparison.OrdinalIgnoreCase))
            .Value ?? [];

    /// <summary>As dimensões que as regras por dimensão aceitam como chave.</summary>
    private static readonly HashSet<string> Dimensoes =
        new(StringComparer.OrdinalIgnoreCase) { "ccusto-principal", "conta-gerencial", "grupo-contas", "centro-custo" };

    /// <summary>As chaves de <see cref="PosOperacionaisAntesDoSubTotal"/> de uma dimensão; vazio se não houver.</summary>
    public IReadOnlyCollection<string> PosOperacionaisAntesDoSubTotalDa(string? analise) =>
        analise is null
            ? []
            : PosOperacionaisAntesDoSubTotal
                .Where(p => string.Equals(p.Key, analise, StringComparison.OrdinalIgnoreCase))
                .SelectMany(p => p.Value)
                .ToList();

    /// <summary>
    /// Derruba o boot com a mensagem certa quando a configuração está errada.
    ///
    /// <para><b>Código de filial é só dígito.</b> Esse valor entra no SQL por texto — não
    /// por bind —, e é esta validação que impede a configuração de virar porta de injeção.</para>
    /// </summary>
    public void Validar(string baseId)
    {
        if (SecaoSemCusto <= 0)
        {
            throw new InvalidOperationException(
                $"Bases:{baseId}:Regras:SecaoSemCusto está {SecaoSemCusto}. " +
                "Use o código da seção, que é positivo.");
        }

        if (!FontesDoCustoMedio.Contains(CustoMedioPadrao))
        {
            throw new InvalidOperationException(
                $"Bases:{baseId}:Regras:CustoMedioPadrao está '{CustoMedioPadrao}'. " +
                $"Use {string.Join(" ou ", FontesDoCustoMedio)}.");
        }

        if (DepartamentoForaDoEstoque <= 0)
        {
            throw new InvalidOperationException(
                $"Bases:{baseId}:Regras:DepartamentoForaDoEstoque está {DepartamentoForaDoEstoque}. " +
                "Use o código do departamento, que é positivo.");
        }

        foreach (var fornecedor in FornecedoresForaDoEstoque)
        {
            if (fornecedor <= 0)
            {
                throw new InvalidOperationException(
                    $"Bases:{baseId}:Regras:FornecedoresForaDoEstoque tem {fornecedor}. Use o " +
                    "código do fornecedor, que é positivo: o valor entra no SQL por texto.");
            }
        }

        foreach (var filial in FiliaisForaDoFiltro)
        {
            if (filial.Length == 0 || !filial.All(char.IsAsciiDigit))
            {
                throw new InvalidOperationException(
                    $"Bases:{baseId}:Regras:FiliaisForaDoFiltro tem \"{filial}\". Código de " +
                    "filial é só dígito: o valor entra no SQL por texto.");
            }
        }

        foreach (var filial in FiliaisForaDaPermissao)
        {
            if (filial <= 0)
            {
                throw new InvalidOperationException(
                    $"Bases:{baseId}:Regras:FiliaisForaDaPermissao tem {filial}. Use o código " +
                    "da filial, que é positivo.");
            }
        }

        foreach (var centro in CentrosDepoisDoOperacional)
        {
            if (centro.Length == 0 || !centro.All(char.IsAsciiDigit))
            {
                throw new InvalidOperationException(
                    $"Bases:{baseId}:Regras:CentrosDepoisDoOperacional tem \"{centro}\". Use o " +
                    "código do centro de custo principal, só dígitos.");
            }
        }

        foreach (var (dimensao, chaves) in PosOperacionaisAntesDoSubTotal)
        {
            if (!Dimensoes.Contains(dimensao))
            {
                throw new InvalidOperationException(
                    $"Bases:{baseId}:Regras:PosOperacionaisAntesDoSubTotal tem a dimensão " +
                    $"\"{dimensao}\". Use uma destas: {string.Join(", ", Dimensoes)}.");
            }

            foreach (var chave in chaves)
            {
                if (chave.Length == 0 || !chave.All(char.IsAsciiDigit))
                {
                    throw new InvalidOperationException(
                        $"Bases:{baseId}:Regras:PosOperacionaisAntesDoSubTotal:{dimensao} tem " +
                        $"\"{chave}\". Use a chave da linha naquela dimensão, só dígitos.");
                }
            }
        }

        foreach (var (dimensao, pares) in LinhasLogoAbaixoDe)
        {
            if (!Dimensoes.Contains(dimensao))
            {
                throw new InvalidOperationException(
                    $"Bases:{baseId}:Regras:LinhasLogoAbaixoDe tem a dimensão " +
                    $"\"{dimensao}\". Use uma destas: {string.Join(", ", Dimensoes)}.");
            }

            foreach (var (linha, deCima) in pares)
            {
                if (!SoDigitos(linha) || !SoDigitos(deCima) || linha == deCima)
                {
                    throw new InvalidOperationException(
                        $"Bases:{baseId}:Regras:LinhasLogoAbaixoDe:{dimensao} tem " +
                        $"\"{linha}\": \"{deCima}\". Use duas chaves de linha diferentes, só dígitos.");
                }
            }

            static bool SoDigitos(string? s) => !string.IsNullOrEmpty(s) && s.All(char.IsAsciiDigit);
        }

        foreach (var conta in ContasSubidasParaOperacional)
        {
            if (conta <= 0)
            {
                throw new InvalidOperationException(
                    $"Bases:{baseId}:Regras:ContasSubidasParaOperacional tem {conta}. Use o " +
                    "código da conta, que é positivo: o valor entra no SQL por texto.");
            }
        }
    }

    /// <summary>
    /// Troca os marcadores do SQL pelo que esta base manda. <b>Chame-a no SQL já montado</b>
    /// (depois do <c>string.Format</c>): os marcadores não têm chave, então o <c>Format</c>
    /// os deixa passar, e nenhuma expansão contém <c>:</c> — a ordem dos binds não muda.
    /// </summary>
    public string Aplicar(string sql)
    {
        var pronto = sql.Replace(
            MarcadorSecaoSemCusto,
            SecaoSemCusto.ToString(CultureInfo.InvariantCulture),
            StringComparison.Ordinal);

        // Lista vazia vira NADA — e não `NOT IN ()`, que o Oracle recusa. Os códigos do filtro
        // entram entre aspas porque `F.CODFIL` é texto; os da permissão entram como número,
        // como a 9815 faz (`CODIGOA NOT IN (2, 99)`). Os dois já foram validados (só dígito).
        pronto = pronto
            .Replace(
                MarcadorFiliaisForaDoFiltro,
                FiliaisForaDoFiltro.Count == 0
                    ? string.Empty
                    : $"AND F.CODFIL NOT IN ({string.Join(",", FiliaisForaDoFiltro.Select(f => $"'{f}'"))})",
                StringComparison.Ordinal)
            .Replace(
                MarcadorFiliaisForaDaPermissao,
                FiliaisForaDaPermissao.Count == 0
                    ? string.Empty
                    : $"AND CODIGOA NOT IN ({string.Join(", ", FiliaisForaDaPermissao)})",
                StringComparison.Ordinal);

        // O ICMS DESLIGADO devolve o texto que as consultas tinham: `PCRATEIOCENTROCUSTO` e
        // `codconta`. É por isso que a Época não muda — o dc86 prova que a expansão é essa.
        pronto = pronto
            .Replace(MarcadorRateioRc, AgrupaIcms ? RateioComIcms : "PCRATEIOCENTROCUSTO", StringComparison.Ordinal)
            .Replace(MarcadorCodcontaLanc, AgrupaIcms ? CodcontaComIcms : "codconta", StringComparison.Ordinal);

        // As contas subidas são `long` validado (positivo), por isso podem entrar como texto.
        // Sem nenhuma, o `or` some e a coluna vira um nulo tipado — o UNION ALL das consultas
        // de despesa precisa que os dois ramos concordem no tipo.
        var subidas = string.Join(", ", ContasSubidasParaOperacional);
        pronto = pronto
            .Replace(
                MarcadorOuContaSubida,
                subidas.Length == 0 ? string.Empty : $"or FIN.CODCONTA in ({subidas})",
                StringComparison.Ordinal)
            .Replace(
                MarcadorContaSubida,
                subidas.Length == 0
                    ? "cast(null as varchar2(20))"
                    : $"case when FIN.CODCONTA in ({subidas}) then to_char(FIN.CODCONTA) end",
                StringComparison.Ordinal);

        // O departamento é número validado; o fornecedor traz a coluna dentro do marcador e vira
        // `AND <coluna> <> N` quando é um só, como o Delphi escreve (UBase.pas:16424-16425); com
        // vários, `NOT IN (...)`; lista vazia vira nada, pelo mesmo motivo das filiais.
        pronto = pronto.Replace(
            MarcadorDeptoForaDoEstoque,
            DepartamentoForaDoEstoque.ToString(CultureInfo.InvariantCulture),
            StringComparison.Ordinal);
        pronto = Regex.Replace(pronto, @"@@FORNECEDORES_FORA_DO_ESTOQUE@@([A-Za-z_.]+)@@", m =>
            FornecedoresForaDoEstoque.Count switch
            {
                0 => string.Empty,
                1 => $"AND {m.Groups[1].Value} <> {FornecedoresForaDoEstoque[0].ToString(CultureInfo.InvariantCulture)}",
                _ => $"AND {m.Groups[1].Value} NOT IN ({string.Join(",", FornecedoresForaDoEstoque)})",
            });

        if (pronto.Contains("@@", StringComparison.Ordinal))
        {
            throw new InvalidOperationException(
                "A consulta ainda tem um marcador @@…@@ que Aplicar não expande. Um marcador " +
                "esquecido chegaria ao Oracle como texto — ou, pior, a consulta rodaria com o " +
                "valor de outra base.");
        }

        return pronto;
    }
}
