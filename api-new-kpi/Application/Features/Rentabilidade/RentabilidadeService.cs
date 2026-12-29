using System.Runtime.CompilerServices;
using System.Threading.Channels;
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
/// montador, o %Desp e o rodapé — ao banco, e entrega o fluxo de pacotes da ESPECIFICACAO_MUITAS_LINHAS §4.2.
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
/// <item>a apuração: o cabeçalho sai com a primeira linha, as linhas em blocos, e o rodapé no fim.</item>
/// </list>
/// <para>Os passos 6 a 9 são a <see cref="LeituraDoPeriodo"/>. No comparativo eles rodam uma vez por período, com os acessos, o Exclusivo e o
/// "hoje" lidos uma vez só: o comparado é lido inteiro e fica no <see cref="PeriodoComparado"/>, e cada linha do principal sai com o seu
/// par.</para>
/// <para>Toda recusa vira um pacote <c>falha</c> com a razão, e nada toca o banco depois dela.</para>
/// </summary>
public sealed class RentabilidadeService
{
    /// <summary>As dimensões que têm lupa — as mesmas das consultas (<see cref="RentabilidadeQueries.DimensoesComBusca"/>).</summary>
    public static IReadOnlySet<string> DimensoesComBusca { get; } =
        new HashSet<string>(RentabilidadeQueries.DimensoesComBusca, StringComparer.Ordinal);

    /// <summary>O maior termo que a lupa aceita.</summary>
    public const int TamanhoMaximoDoTermo = 100;

    /// <summary>Quantas linhas vão em cada pacote.</summary>
    private const int LinhasPorBloco = 2_000;

    /// <summary>Quantos pacotes a leitura adianta: se o envio atrasar, ela espera, e a memória de uma apuração não passa de 20 MB.</summary>
    private const int PacotesNaFila = 4;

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
    /// Quanto tempo o fluxo pode ficar calado antes de sair um <c>aguarde</c>: 15 s, o batimento do lote da DRE — abaixo do
    /// que um proxy espera antes de derrubar uma conexão calada. O teste o encurta.
    /// </summary>
    public TimeSpan Intervalo { get; init; } = LoteDeDetalhe.IntervaloDoBatimento;

    /// <summary>
    /// Quanto uma apuração pode levar, da leitura dos acessos à última linha: os quarenta minutos que cada comando já tinha. O tempo do
    /// comando não conta o envio das linhas, e uma tela parada seguraria a conexão. O teste o encurta.
    /// </summary>
    public TimeSpan TempoLimite { get; init; } = TimeSpan.FromSeconds(2_400);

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
    /// A apuração em fluxo (ESPECIFICACAO_MUITAS_LINHAS §4.2): <c>inicio</c>; <c>cabecalho</c>, quando a primeira linha chega;
    /// <c>linhas</c>, em blocos; e <c>fim</c>. O <c>aguarde</c> sai a cada <see cref="Intervalo"/> de silêncio, e a <c>falha</c> pode vir em
    /// qualquer ponto. O detalhe técnico dela vai só para o log.
    ///
    /// <para><b>Cancelado</b> (o usuário fechou a aba, ou o controller desistiu), o token chega ao repositório — o ODP.NET
    /// cancela o comando no servidor — e o enumerador termina com <see cref="OperationCanceledException"/>, sem
    /// <c>fim</c> nem <c>falha</c>: é o que o lote da DRE faz, e o que o controller e o
    /// <c>GlobalExceptionMiddleware</c> já sabem tratar. Largado no meio, também: a consulta já está fechada quando ele termina.</para>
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
        // A leitura e o envio andam cada um no seu passo, com a fila no meio. A parada leva à consulta a desistência de quem lê o fluxo.
        var fila = Channel.CreateBounded<PacoteDaApuracao>(PacotesNaFila);
        using var parada = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        var leitura = EncherAsync(fila.Writer, dto, sessao, baseDaSessao, comeco, parada.Token);
        try
        {
            while (true)
            {
                var proximo = fila.Reader.WaitToReadAsync(cancellationToken).AsTask();
                await foreach (var _ in LoteDeDetalhe.Esperar(proximo, Intervalo, cancellationToken))
                    yield return PacoteDaApuracao.Aguarde((int)_relogio.GetElapsedTime(comeco).TotalSeconds);
                if (!await proximo) break;
                while (fila.Reader.TryRead(out var pacote)) yield return pacote;
            }
        }
        finally
        {
            Cancelar(parada);
            await leitura;
        }
    }

    /// <summary>
    /// Cancela a consulta sem deixar passar um erro do cancelamento: o do ODP.NET pode lançar, se a conexão já caiu. Num temporizador
    /// esse erro não teria quem o tratasse, e o .NET encerra o processo. No log, só o tipo: a mensagem pode citar o host.
    /// </summary>
    private void Cancelar(CancellationTokenSource consulta)
    {
        try
        {
            consulta.Cancel();
        }
        catch (AggregateException e)
        {
            _log.LogWarning("Rentabilidade: o cancelamento da consulta falhou ({Erros})",
                string.Join(", ", e.Flatten().InnerExceptions.Select(x => x.GetType().Name)));
        }
    }

    /// <summary>Põe na fila tudo o que vem depois do <c>inicio</c>, e a fecha.</summary>
    private async Task EncherAsync(
        ChannelWriter<PacoteDaApuracao> fila, ApuracaoRentabilidadeDto dto, SessaoDaRentabilidade sessao, BaseDto baseDaSessao, long comeco,
        CancellationToken cancellationToken)
    {
        try
        {
            await fila.WriteAsync(await ProcessarAsync(fila, dto, sessao, baseDaSessao, comeco, cancellationToken), cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // Quem lia o fluxo já foi embora.
        }
        finally
        {
            fila.Complete();
        }
    }

    /// <summary>
    /// Os passos da apuração, numa tarefa só, para o <see cref="ApurarAsync"/> poder bater o <c>aguarde</c> enquanto ela roda. O cabeçalho e
    /// as linhas vão para a fila; o pacote final, <c>fim</c> ou <c>falha</c>, é o que ele devolve. Só lança se o token foi cancelado.
    /// </summary>
    private async Task<PacoteDaApuracao> ProcessarAsync(
        ChannelWriter<PacoteDaApuracao> fila, ApuracaoRentabilidadeDto dto, SessaoDaRentabilidade sessao, BaseDto baseDaSessao, long comeco,
        CancellationToken cancellationToken)
    {
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        // Um temporizador nosso, e não o CancelAfter: ver o Cancelar.
        await using var prazo = new Timer(_ => Cancelar(limite), null, TempoLimite, Timeout.InfiniteTimeSpan);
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
                acessos = await ObterAcessosAsync(sessao, limite.Token);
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
                var exclusivos = await _repositorio.ObterFornecedoresExclusivosAsync(pedido.Filiais, limite.Token);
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

            // 6 a 9. A leitura do período; no comparativo, dos dois, com o mesmo "hoje" de Brasília.
            var hoje = DateOnly.FromDateTime(HoraDeBrasilia.Em(_relogio.GetUtcNow()).DateTime);
            LeituraDoPeriodo Ler(Periodo periodo, CancellationToken ct) =>
                new(_repositorio, _baseAtual.Base.Regras, _opcoes, _paralelismo, pedido.SoDoPeriodo(periodo), acessos, hoje, ct);

            await using var principal = Ler(new Periodo(pedido.Inicio, pedido.Fim), limite.Token);
            Comparado? comparado = null;
            if (pedido.Comparacao is not { } outro)
            {
                await principal.AbrirAsync(limite.Token);
            }
            else if (_opcoes.PeriodosEmParalelo)
            {
                (_, comparado) = await AoMesmoTempo.ExecutarAsync(principal.AbrirAsync, ct => GuardarAsync(Ler(outro, ct), ct), limite.Token);
            }
            else
            {
                comparado = await GuardarAsync(Ler(outro, limite.Token), limite.Token);
                await principal.AbrirAsync(limite.Token);
            }

            // 10. O cabeçalho, as linhas e o fim. No comparativo, as colunas são as mesmas nos dois: dependem dos acessos, do agrupamento e do
            //     tipo de análise, e não das datas. Cada total é o de antes dos zeros da junção: o Pz. Médio é a média simples das linhas.
            var primeira = _relogio.GetElapsedTime(comeco);
            await fila.WriteAsync(PacoteDaApuracao.Cabecalho(new CabecalhoDaApuracao(
                [.. principal.Colunas.Select(ColunaDto.De)], principal.PercentualDespesas, principal.EstoqueApuradoEm,
                FiltroAplicado(pedido, dto.FornecedorExclusivo), baseDaSessao, Total: null,
                comparado is null ? null : new CabecalhoDoComparado(comparado.PercentualDespesas, comparado.EstoqueApuradoEm))), limite.Token);

            var quantidade = 0;
            await foreach (var bloco in LadoALado(principal, comparado?.Linhas).Chunk(LinhasPorBloco))
            {
                await fila.WriteAsync(PacoteDaApuracao.Linhas(new LinhasDaApuracao(
                    [.. bloco.Select(l => l.Linha)], comparado is null ? null : [.. bloco.Select(l => l.Par)])), limite.Token);
                quantidade += bloco.Length;
            }

            _log.LogInformation("Rentabilidade: {Linhas} linhas, a primeira em {Primeira:0.0} s e a última em {Ultima:0.0} s. " + Contexto,
                [quantidade, primeira.TotalSeconds, _relogio.GetElapsedTime(comeco).TotalSeconds, .. Argumentos(dto, sessao)]);
            return PacoteDaApuracao.Fim(new FimDaApuracao(quantidade, principal.Total(), comparado?.Total));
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
        catch (Exception e) when (e is OperationCanceledException || limite.IsCancellationRequested)
        {
            // O tempo limite: o da apuração, que cancela a consulta (e o ODP.NET pode avisar com ORA-01013), ou o commandTimeout do ODP.NET
            // (o repositório converte o ORA-01013 dele em OperationCanceledException).
            _log.LogWarning(e, "Rentabilidade: a apuração passou do tempo limite. " + Contexto, Argumentos(dto, sessao));
            return PacoteDaApuracao.Falha(
                $"{NaoFoiPossivel}: a consulta passou do tempo limite. Reduza o período ou o número de filiais e tente de novo.");
        }
        catch (Exception e)
        {
            _log.LogError(e, "Rentabilidade: erro na apuração. " + Contexto, Argumentos(dto, sessao));
            return PacoteDaApuracao.Falha($"{NaoFoiPossivel}. Tente de novo; se o erro continuar, avise o suporte.");
        }
    }

    /// <summary>O período comparado, já lido inteiro: as linhas, o total das métricas, o %Desp e a data do estoque.</summary>
    private sealed record Comparado(
        PeriodoComparado Linhas, IReadOnlyList<object?> Total, decimal? PercentualDespesas, DateOnly? EstoqueApuradoEm);

    private static async Task<Comparado> GuardarAsync(LeituraDoPeriodo leitura, CancellationToken cancellationToken)
    {
        await using var aberta = leitura;
        await leitura.AbrirAsync(cancellationToken);
        var linhas = new PeriodoComparado(leitura.Colunas);
        await foreach (var linha in leitura.LinhasAsync()) linhas.Guardar(linha);
        var metricas = leitura.Colunas.Count(c => c.Tipo != TipoDeColuna.Texto);
        return new Comparado(linhas, [.. leitura.Total().TakeLast(metricas)], leitura.PercentualDespesas, leitura.EstoqueApuradoEm);
    }

    /// <summary>As linhas do principal, cada uma com o seu par; no fim, as que só o comparado tem.</summary>
    private static async IAsyncEnumerable<(object?[] Linha, LinhaPronta Par)> LadoALado(LeituraDoPeriodo principal, PeriodoComparado? comparado)
    {
        await foreach (var linha in principal.LinhasAsync()) yield return (linha, comparado?.ParDe(linha) ?? default);
        foreach (var soDele in comparado?.SoDoComparado() ?? []) yield return soDele;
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
