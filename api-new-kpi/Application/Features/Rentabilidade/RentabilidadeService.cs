using System.Globalization;
using System.Runtime.CompilerServices;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// A apuração da Rentabilidade (rotina 9815, sub-aba 2.3), de ponta a ponta: liga as peças puras — o pedido, os acessos, o
/// montador, o %Desp e o rodapé — ao banco, e entrega o fluxo de pacotes da ESPECIFICACAO §4.1.
///
/// <para><b>A ordem dos passos</b> (a do brief da tarefa 12, com os acessos antes do pedido, porque o
/// <see cref="PedidoRentabilidade.De"/> precisa saber do acesso 20):</para>
/// <list type="number">
/// <item>o pedido é validado sem banco — o que é recusado por si só não chega ao Oracle;</item>
/// <item>os acessos: PCCONTROI, PCEMPR (codusur), PCLIB 7 e, sem o 10, PCLIB 3; as filiais liberadas são as da sessão;</item>
/// <item>o pedido de novo, agora com o acesso 20 (a recusa do estoque com RESULTADO sem deduzir a devolução);</item>
/// <item><see cref="AcessosDaRentabilidade.Permitir"/>;</item>
/// <item>o Exclusivo, se marcado: a <c>tab_ger_fornec_exclusivo</c> vira o filtro do fornecedor principal;</item>
/// <item>o %Desp, só com o acesso 17 — com <see cref="OpcoesDaRentabilidade.PercentualEmParalelo"/>, ele roda junto da apuração,
/// no passo 9;</item>
/// <item>o montador, com o "hoje" de Brasília;</item>
/// <item>as regras da base da sessão (<see cref="Domain.Entities.RegrasDaBase.Aplicar"/>);</item>
/// <item>a apuração, o rodapé e o resultado.</item>
/// </list>
/// <para>No comparativo, os passos 6 a 9 rodam uma vez por período (<see cref="ApurarPeriodoAsync"/>), com os acessos, o Exclusivo e o
/// "hoje" lidos uma vez só; depois a <see cref="JuncaoDosPeriodos"/> põe as linhas lado a lado.</para>
/// <para>Toda recusa vira um pacote <c>falha</c> com a razão, e nada toca o banco depois dela.</para>
/// </summary>
public sealed class RentabilidadeService
{
    /// <summary>As dimensões que têm lupa — as mesmas das consultas (<see cref="RentabilidadeQueries.DimensoesComBusca"/>).</summary>
    public static IReadOnlySet<string> DimensoesComBusca { get; } =
        new HashSet<string>(RentabilidadeQueries.DimensoesComBusca, StringComparer.Ordinal);

    /// <summary>O maior termo que a lupa aceita.</summary>
    public const int TamanhoMaximoDoTermo = 100;

    private const string NaoFoiPossivel = "Não foi possível apurar";

    private readonly IRentabilidadeRepository _repositorio;
    private readonly IBaseAtual _baseAtual;
    private readonly TimeProvider _relogio;
    private readonly ILogger<RentabilidadeService> _log;
    private readonly OpcoesDaRentabilidade _opcoes;
    private readonly OpcoesDeParalelismo? _paralelismo;

    public RentabilidadeService(
        IRentabilidadeRepository repositorio,
        IBaseAtual baseAtual,
        TimeProvider relogio,
        ILogger<RentabilidadeService> log,
        OpcoesDaRentabilidade? opcoes = null,
        OpcoesDeParalelismo? paralelismo = null)
    {
        _repositorio = repositorio;
        _baseAtual = baseAtual;
        _relogio = relogio;
        _log = log;
        _opcoes = opcoes ?? new OpcoesDaRentabilidade();
        _paralelismo = paralelismo;
    }

    /// <summary>
    /// De quanto em quanto tempo sai um <c>aguarde</c> enquanto a consulta roda: 15 s, o batimento do lote da DRE — abaixo do
    /// que um proxy espera antes de derrubar uma conexão calada. O teste o encurta.
    /// </summary>
    public TimeSpan Intervalo { get; init; } = LoteDeDetalhe.IntervaloDoBatimento;

    /// <summary>
    /// Os acessos da sessão à 9815, lidos do banco agora (ESPECIFICACAO §3.4: a cada apuração, para uma mudança valer sem novo
    /// login). É também o que o <c>/opcoes</c> da tela devolve. Lança <see cref="ArgumentException"/> se o PCLIB ou as filiais
    /// da sessão têm código que não é número.
    /// </summary>
    public async Task<AcessosDaRentabilidade> ObterAcessosAsync(SessaoDaRentabilidade sessao, CancellationToken cancellationToken = default)
    {
        var controles = await _repositorio.ObterAcessosAsync(sessao.Matricula, cancellationToken);
        var codUsur = await _repositorio.ObterCodUsurAsync(sessao.Matricula, cancellationToken);
        var supervisores = await _repositorio.ObterLiberadosAsync(sessao.Matricula, RentabilidadeQueries.TabelaDeSupervisores, cancellationToken);

        var acessos = AcessosDaRentabilidade.De(controles, sessao.Matricula, codUsur, [], supervisores, sessao.Filiais);
        if (acessos.TodosFornecedores) return acessos;

        // Sem o acesso 10, a 9815 lê os fornecedores liberados (UBase.pas:15045-15065); com ele, nem os lê.
        var fornecedores = await _repositorio.ObterLiberadosAsync(sessao.Matricula, RentabilidadeQueries.TabelaDeFornecedores, cancellationToken);
        return AcessosDaRentabilidade.De(controles, sessao.Matricula, codUsur, fornecedores, supervisores, sessao.Filiais);
    }

    /// <summary>
    /// A lupa de uma dimensão (até 50 itens, por código exato ou pedaço do nome), já restrita pelos acessos 10, 21 e 22.
    /// Dimensão sem lupa: <see cref="ResultErrorType.NaoEncontrado"/>. Termo em branco: lista vazia, sem banco.
    /// </summary>
    public async Task<Result<IReadOnlyList<ItemDeBusca>>> BuscarAsync(
        string dimensao, string? termo, SessaoDaRentabilidade sessao, CancellationToken cancellationToken = default)
    {
        if (!DimensoesComBusca.Contains(dimensao))
            return Result<IReadOnlyList<ItemDeBusca>>.NaoEncontrado($"A dimensão \"{dimensao}\" não tem lupa.");

        var aparado = (termo ?? "").Trim();
        if (aparado.Length == 0) return Result<IReadOnlyList<ItemDeBusca>>.Ok([]);
        if (aparado.Length > TamanhoMaximoDoTermo)
            return Result<IReadOnlyList<ItemDeBusca>>.Invalido($"O termo da busca tem mais de {TamanhoMaximoDoTermo} caracteres.");

        var acessos = await ObterAcessosAsync(sessao, cancellationToken);
        var itens = await _repositorio.BuscarAsync(dimensao, aparado, acessos, cancellationToken);
        return Result<IReadOnlyList<ItemDeBusca>>.Ok(itens);
    }

    /// <summary>
    /// A apuração em fluxo (ESPECIFICACAO §4.1): <c>inicio</c>; <c>aguarde</c> a cada <see cref="Intervalo"/> enquanto a consulta
    /// roda; e <c>resultado</c> ou <c>falha</c>. O detalhe técnico de uma falha vai só para o log.
    ///
    /// <para><b>Cancelado</b> (o usuário fechou a aba, ou o controller desistiu), o token chega ao repositório — o ODP.NET
    /// cancela o comando no servidor — e o enumerador termina com <see cref="OperationCanceledException"/>, sem
    /// <c>resultado</c> nem <c>falha</c>: é o que o lote da DRE faz, e o que o controller e o
    /// <c>GlobalExceptionMiddleware</c> já sabem tratar.</para>
    /// </summary>
    public async IAsyncEnumerable<PacoteDaApuracao> ApurarAsync(
        ApuracaoRentabilidadeDto dto,
        SessaoDaRentabilidade sessao,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        var baseDaSessao = BaseDto.De(_baseAtual.Base);
        var comeco = _relogio.GetTimestamp();
        yield return PacoteDaApuracao.Inicio(baseDaSessao, HoraDeBrasilia.Em(_relogio.GetUtcNow()));

        cancellationToken.ThrowIfCancellationRequested();
        var tarefa = ProcessarAsync(dto, sessao, baseDaSessao, cancellationToken);

        await foreach (var _ in LoteDeDetalhe.Esperar(tarefa, Intervalo, cancellationToken))
            yield return PacoteDaApuracao.Aguarde((int)_relogio.GetElapsedTime(comeco).TotalSeconds);

        yield return await tarefa;
    }

    /// <summary>
    /// Os passos da apuração, numa tarefa só, para o <see cref="ApurarAsync"/> poder bater o <c>aguarde</c> enquanto ela roda.
    /// Devolve o pacote final; só lança se o token foi cancelado.
    /// </summary>
    private async Task<PacoteDaApuracao> ProcessarAsync(
        ApuracaoRentabilidadeDto dto, SessaoDaRentabilidade sessao, BaseDto baseDaSessao, CancellationToken cancellationToken)
    {
        try
        {
            // 1. O que o pedido recusa por si só não chega ao banco. Sem o acesso 20 o De não recusa o estoque — essa
            //    recusa espera os acessos (passo 3).
            var previa = PedidoRentabilidade.De(dto, veEstoque: false);
            if (previa.Falha) return PacoteDaApuracao.Falha(previa.Erro!);

            // 2. Os acessos.
            AcessosDaRentabilidade acessos;
            try
            {
                acessos = await ObterAcessosAsync(sessao, cancellationToken);
            }
            catch (ArgumentException e)
            {
                _log.LogError(e, "Rentabilidade: código inválido nos acessos da matrícula {Matricula}", sessao.Matricula);
                return PacoteDaApuracao.Falha(
                    $"{NaoFoiPossivel}: há um código que não é número no PCLIB ou nas filiais da sua sessão. Avise o suporte.");
            }

            // 3. O pedido, agora sabendo se a sessão vê o estoque.
            var validado = PedidoRentabilidade.De(dto, veEstoque: acessos.VeEstoque);
            if (validado.Falha) return PacoteDaApuracao.Falha(validado.Erro!);

            // 4. O que os acessos recusam (FCont sem o 15, CKT sem o 48, nenhum fornecedor liberado).
            var permitido = acessos.Permitir(validado.Valor!);
            if (permitido.Falha) return PacoteDaApuracao.Falha(permitido.Erro!);
            var pedido = permitido.Valor!;

            // 5. O Exclusivo: a tabela vira o filtro do fornecedor principal (UBase.pas:20264-20310).
            if (pedido.FornecedorExclusivo)
            {
                var exclusivos = await _repositorio.ObterFornecedoresExclusivosAsync(pedido.Filiais, cancellationToken);
                try
                {
                    pedido = pedido.ComExclusivoResolvido(exclusivos);
                }
                catch (ArgumentException e)
                {
                    _log.LogError(e, "Rentabilidade: código inválido na tab_ger_fornec_exclusivo (filiais {Filiais})",
                        string.Join(",", pedido.Filiais));
                    return PacoteDaApuracao.Falha(
                        $"{NaoFoiPossivel}: a tab_ger_fornec_exclusivo tem um código de fornecedor que não é número. Avise o suporte.");
                }
            }

            // 6 a 9. A apuração do período; no comparativo, dos dois, com o mesmo "hoje" de Brasília.
            var hoje = DateOnly.FromDateTime(HoraDeBrasilia.Em(_relogio.GetUtcNow()).DateTime);
            var principal = pedido.SoDoPeriodo(new Periodo(pedido.Inicio, pedido.Fim));
            if (pedido.Comparacao is not { } periodoComparado)
            {
                var unico = await ApurarPeriodoAsync(principal, acessos, hoje, cancellationToken);
                return PacoteDaApuracao.Resultado(new ResultadoRentabilidadeDto(
                    [.. unico.Colunas.Select(ColunaDto.De)], unico.Linhas, unico.Rodape, unico.PercentualDespesas, unico.EstoqueApuradoEm,
                    FiltroAplicado(pedido, dto.FornecedorExclusivo), baseDaSessao));
            }

            var comparado = pedido.SoDoPeriodo(periodoComparado);
            ApuracaoDoPeriodo a, b;
            if (_opcoes.PeriodosEmParalelo)
            {
                (a, b) = await AoMesmoTempo.ExecutarAsync(
                    ct => ApurarPeriodoAsync(principal, acessos, hoje, ct),
                    ct => ApurarPeriodoAsync(comparado, acessos, hoje, ct),
                    cancellationToken);
            }
            else
            {
                a = await ApurarPeriodoAsync(principal, acessos, hoje, cancellationToken);
                b = await ApurarPeriodoAsync(comparado, acessos, hoje, cancellationToken);
            }

            // 10. Lado a lado. As colunas são as mesmas nos dois: dependem dos acessos, do agrupamento e do tipo de análise, e não das
            //     datas. Os rodapés já vieram prontos, de antes dos zeros da junção: o Pz. Médio é a média simples das linhas.
            var junto = JuncaoDosPeriodos.Juntar(a.Colunas, a.Linhas, b.Linhas, _opcoes.LimiteDeLinhas);
            var metricas = a.Colunas.Count(c => c.Tipo != TipoDeColuna.Texto);
            return PacoteDaApuracao.Resultado(new ResultadoRentabilidadeDto(
                [.. a.Colunas.Select(ColunaDto.De)], junto.Principal, a.Rodape, a.PercentualDespesas, a.EstoqueApuradoEm,
                FiltroAplicado(pedido, dto.FornecedorExclusivo), baseDaSessao,
                new ComparacaoDto(junto.Comparado, [.. b.Rodape.TakeLast(metricas)], b.PercentualDespesas, b.EstoqueApuradoEm)));
        }
        catch (Exception) when (cancellationToken.IsCancellationRequested)
        {
            // Cancelado, qualquer erro é efeito do cancelamento (o ODP.NET pode avisar com ORA-01013): sem falha, sem log de erro.
            throw new OperationCanceledException(cancellationToken);
        }
        catch (BaseIndisponivelException e)
        {
            // Só o código ORA: a exceção de dentro pode citar o host e o serviço da base.
            _log.LogWarning("Rentabilidade: base {Base} indisponível ({CodigoOra})", e.BaseId, e.CodigoOra ?? "sem código ORA");
            return PacoteDaApuracao.Falha($"{NaoFoiPossivel}: a base {e.Rotulo} não respondeu. Tente de novo em alguns minutos.");
        }
        catch (OperationCanceledException e)
        {
            // Cancelamento que não veio do token: é o commandTimeout do ODP.NET (o repositório converte o ORA-01013 dele nisto).
            _log.LogWarning(e, "Rentabilidade: a apuração passou do tempo limite. " + Contexto, Argumentos(dto, sessao));
            return PacoteDaApuracao.Falha(
                $"{NaoFoiPossivel}: a consulta passou do tempo limite. Reduza o período ou o número de filiais e tente de novo.");
        }
        catch (LimiteDeLinhasException e)
        {
            _log.LogWarning("Rentabilidade: a apuração passou de {Limite} linhas. " + Contexto, [e.Limite, .. Argumentos(dto, sessao)]);
            var limite = e.Limite.ToString("#,0", CultureInfo.InvariantCulture).Replace(',', '.');
            return PacoteDaApuracao.Falha(
                $"{NaoFoiPossivel}: o resultado passa de {limite} linhas, o limite da tela. Agrupe por menos campos, ou reduza o período ou as filiais, e tente de novo.");
        }
        catch (Exception e)
        {
            _log.LogError(e, "Rentabilidade: erro na apuração. " + Contexto, Argumentos(dto, sessao));
            return PacoteDaApuracao.Falha($"{NaoFoiPossivel}. Tente de novo; se o erro continuar, avise o suporte.");
        }
    }

    /// <summary>O que uma apuração devolve de um período: as colunas lidas, as linhas, o rodapé, o %Desp e a data do estoque.</summary>
    private sealed record ApuracaoDoPeriodo(
        IReadOnlyList<Coluna> Colunas, IReadOnlyList<object?[]> Linhas, IReadOnlyList<object?> Rodape,
        decimal? PercentualDespesas, DateOnly? EstoqueApuradoEm);

    /// <summary>Os passos 6 a 9, para um período: é a apuração normal, e o comparativo a roda duas vezes.</summary>
    private async Task<ApuracaoDoPeriodo> ApurarPeriodoAsync(
        PedidoRentabilidade pedido, AcessosDaRentabilidade acessos, DateOnly hoje, CancellationToken cancellationToken)
    {
        var regras = _baseAtual.Base.Regras;

        // 6. O %Desp, só com o acesso 17, antes da apuração (como na 9815). NULL segue null até o montador, que escreve
        //    "PERC_LB - 0" (sPercDesp := '0', UBase.pas:15284-15297); na tela, o percentual é 0. Em paralelo, ele não
        //    entra no SQL: fica para o passo 9, e o LB_DE é calculado aqui.
        var sqlDoPercentual = acessos.VeDespesas ? regras.Aplicar(PercentualDeDespesas.Montar(pedido)) : null;
        var emParalelo = sqlDoPercentual is not null && _opcoes.PercentualEmParalelo;
        decimal? percentual = null;
        if (sqlDoPercentual is not null && !emParalelo)
            percentual = await _repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, cancellationToken);

        // 7 e 8. O SQL, com o "hoje" (decide entre pcest e pchistest) e as regras da base da sessão.
        var consulta = MontadorRentabilidade.Montar(pedido, acessos, hoje, new OpcoesDaMontagem(percentual, emParalelo, Hint(pedido), regras.DescontaCbsIbs));
        var sql = regras.Aplicar(consulta.Sql);

        // 9. A apuração: as colunas de agrupamento (texto) e as métricas que a sessão vê, lidas por nome.
        IReadOnlyList<Coluna> colunas =
        [
            .. pedido.Agrupamentos.SelectMany(d => d.Colunas.Select((nome, i) =>
                new Coluna(nome, CatalogoDeDimensoes.TituloDaColuna(d, i), TipoDeColuna.Texto, 0, null))),
            .. consulta.Colunas,
        ];
        IReadOnlyList<object?[]> linhas;
        if (emParalelo)
            (percentual, linhas) = await ApurarEmParaleloAsync(sqlDoPercentual!, sql, colunas, cancellationToken);
        else
            linhas = await _repositorio.ApurarAsync(sql, colunas, cancellationToken);

        return new ApuracaoDoPeriodo(
            colunas, linhas, RodapeDaRentabilidade.Calcular(colunas, linhas),
            // Com as 3 casas que o SQL recebeu ("0.000"): a tela mostra o número que entrou no %LB−%DE, não a divisão inteira.
            acessos.VeDespesas ? LbMenosDespesas.Arredondar(percentual ?? 0m) : null,
            consulta.EstoqueApuradoEm);
    }

    /// <summary>
    /// O hint do faturamento: sai quando o período toca <see cref="OpcoesDaRentabilidade.MesesParaParalelizar"/> meses-calendário
    /// ou mais; vai preso às tabelas do faturamento, com o grau e o liga/desliga do <see cref="OpcoesDeParalelismo"/>.
    /// </summary>
    private string Hint(PedidoRentabilidade p)
    {
        var meses = (p.Fim.Year - p.Inicio.Year) * 12 + p.Fim.Month - p.Inicio.Month + 1;
        return _paralelismo is not null && _opcoes.MesesParaParalelizar > 0 && meses >= _opcoes.MesesParaParalelizar
            ? _paralelismo.HintPara(meses, BlocosDaRentabilidade.ApelidosDoFaturamento)
            : "";
    }

    /// <summary>
    /// O %Desp e a apuração ao mesmo tempo (<see cref="AoMesmoTempo"/>), cada um na própria conexão, e o LB_DE calculado aqui.
    /// </summary>
    private async Task<(decimal? Percentual, IReadOnlyList<object?[]> Linhas)> ApurarEmParaleloAsync(
        string sqlDoPercentual, string sql, IReadOnlyList<Coluna> colunas, CancellationToken cancellationToken)
    {
        // A conta precisa da RECEITA_LIQUIDA e do PERC_LB, que a sessão pode não ver (acesso 15): o que faltar é lido no fim
        // da linha e não vai ao resultado.
        List<Coluna> lidas = [.. colunas.Where(c => c.Chave != "LB_DE")];
        lidas.AddRange(CatalogoDeColunas.Metricas.Where(m => m.Chave is "RECEITA_LIQUIDA" or "PERC_LB" && !lidas.Any(c => c.Chave == m.Chave)));

        var (desp, apuradas) = await AoMesmoTempo.ExecutarAsync(
            ct => _repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, ct),
            ct => _repositorio.ApurarAsync(sql, lidas, ct),
            cancellationToken);

        int receita = lidas.FindIndex(c => c.Chave == "RECEITA_LIQUIDA"), lb = lidas.FindIndex(c => c.Chave == "PERC_LB");
        var origem = colunas.Select(c => lidas.FindIndex(l => l.Chave == c.Chave)).ToArray(); // -1 = o LB_DE
        var linhas = apuradas.Select(lida =>
        {
            object? lbDe = lida[receita] is decimal rl && lida[lb] is decimal percLb ? LbMenosDespesas.Calcular(rl, percLb, desp ?? 0m) : null;
            return origem.Select(i => i < 0 ? lbDe : lida[i]).ToArray();
        }).ToList();
        return (desp, linhas);
    }

    /// <summary>
    /// O que identifica a apuração no log — a base, a matrícula (como no log do login) e o pedido —, sem o SQL: o texto
    /// tem milhares de linhas e não diz mais do que o pedido, que o remonta.
    /// </summary>
    private const string Contexto =
        "Base {Base}, matrícula {Matricula}, filiais {Filiais}, período {Inicio:yyyy-MM-dd} a {Fim:yyyy-MM-dd}{Comparacao}, tipo {Tipo}, agrupamentos {Agrupamentos}.";

    private object?[] Argumentos(ApuracaoRentabilidadeDto dto, SessaoDaRentabilidade sessao) =>
    [
        _baseAtual.Base.Id,
        sessao.Matricula,
        string.Join(",", dto.Filiais ?? []),
        dto.Inicio,
        dto.Fim,
        dto.Comparacao is { } c ? $" comparado com {c.Inicio:yyyy-MM-dd} a {c.Fim:yyyy-MM-dd}" : "",
        dto.TipoAnalise,
        string.Join(",", dto.Agrupamentos ?? []),
    ];

    /// <summary>
    /// O pedido normalizado, no formato em que a tela o mandou: filtros sem repetição e com o %ICMS de ponto, o Exclusivo já
    /// resolvido nos códigos do fornecedor principal (e a marca dele mantida, para a tela mostrar de onde vieram).
    /// </summary>
    private static ApuracaoRentabilidadeDto FiltroAplicado(PedidoRentabilidade p, bool fornecedorExclusivo) => new(
        p.Filiais,
        p.Inicio,
        p.Fim,
        p.Tipo switch
        {
            TipoAnalise.Faturamento => "faturamento",
            TipoAnalise.Venda => "venda",
            TipoAnalise.SoDevolucao => "so-devolucao",
            _ => "resultado",
        },
        p.SoFaturado ? ["faturado"] : p.SoNaoFaturado ? ["nao-faturado"] : [],
        p.ClienteEspecial switch
        {
            ClienteEspecial.Sim => "sim",
            ClienteEspecial.Apenas => "apenas",
            _ => "nao",
        },
        p.FCont,
        p.DeduzirDevolucao,
        p.Ckt,
        p.TipoCliente is null ? [] : [p.TipoCliente],
        p.TiposVenda,
        [.. p.Agrupamentos.Select(d => d.Chave)],
        p.Filtros.ToDictionary(
            f => f.Key,
            f => string.Join(CatalogoDeDimensoes.Por(f.Key)?.Filtro == TipoDeFiltro.Decimal ? ";" : ",", f.Value)),
        p.LimiteGrafico,
        fornecedorExclusivo,
        p.Comparacao is { } c ? new PeriodoDto(c.Inicio, c.Fim) : null,
        p.Contagens.Count == 0 ? null : [.. p.Contagens.Select(x => x.Campo)]);
}
