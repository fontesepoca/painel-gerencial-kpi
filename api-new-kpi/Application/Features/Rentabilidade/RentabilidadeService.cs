using System.Runtime.CompilerServices;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Interfaces;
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
/// <item>o %Desp, só com o acesso 17;</item>
/// <item>o montador, com o "hoje" de Brasília;</item>
/// <item>as regras da base da sessão (<see cref="Domain.Entities.RegrasDaBase.Aplicar"/>);</item>
/// <item>a apuração, o rodapé e o resultado.</item>
/// </list>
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

    public RentabilidadeService(
        IRentabilidadeRepository repositorio,
        IBaseAtual baseAtual,
        TimeProvider relogio,
        ILogger<RentabilidadeService> log)
    {
        _repositorio = repositorio;
        _baseAtual = baseAtual;
        _relogio = relogio;
        _log = log;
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

            var regras = _baseAtual.Base.Regras;

            // 6. O %Desp, só com o acesso 17, antes da apuração (como na 9815). NULL segue null até o montador, que escreve
            //    "PERC_LB - 0" (sPercDesp := '0', UBase.pas:15284-15297); na tela, o percentual é 0.
            decimal? percentual = null;
            if (acessos.VeDespesas)
                percentual = await _repositorio.ObterPercentualDespesasAsync(
                    regras.Aplicar(PercentualDeDespesas.Montar(pedido)), cancellationToken);

            // 7 e 8. O SQL, com o "hoje" de Brasília (decide entre pcest e pchistest) e as regras da base da sessão.
            var hoje = DateOnly.FromDateTime(HoraDeBrasilia.Em(_relogio.GetUtcNow()).DateTime);
            var consulta = MontadorRentabilidade.Montar(pedido, acessos, percentual, hoje);
            var sql = regras.Aplicar(consulta.Sql);

            // 9. A apuração: as colunas de agrupamento (texto) e as métricas que a sessão vê, lidas por nome.
            IReadOnlyList<Coluna> colunas =
            [
                .. pedido.Agrupamentos.SelectMany(d => d.Colunas.Select((nome, i) =>
                    new Coluna(nome, CatalogoDeDimensoes.TituloDaColuna(d, i), TipoDeColuna.Texto, 0, null))),
                .. consulta.Colunas,
            ];
            var linhas = await _repositorio.ApurarAsync(sql, colunas, cancellationToken);

            // 10. O rodapé e o resultado.
            var rodape = RodapeDaRentabilidade.Calcular(colunas, linhas);
            return PacoteDaApuracao.Resultado(new ResultadoRentabilidadeDto(
                [.. colunas.Select(ColunaDto.De)],
                linhas,
                rodape,
                // Com as 3 casas que o SQL recebeu ("0.000"): a tela mostra o número que entrou no %LB−%DE, não a divisão inteira.
                acessos.VeDespesas ? Math.Round(percentual ?? 0m, 3, MidpointRounding.AwayFromZero) : null,
                consulta.EstoqueApuradoEm,
                FiltroAplicado(pedido, dto.FornecedorExclusivo),
                baseDaSessao));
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
            // Cancelamento que não veio do token: é o commandTimeout do ODP.NET (ver FalhaTransitoria).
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

    /// <summary>
    /// O que identifica a apuração no log — a base, a matrícula (como no log do login) e o pedido —, sem o SQL: o texto
    /// tem milhares de linhas e não diz mais do que o pedido, que o remonta.
    /// </summary>
    private const string Contexto =
        "Base {Base}, matrícula {Matricula}, filiais {Filiais}, período {Inicio} a {Fim}, tipo {Tipo}, agrupamentos {Agrupamentos}.";

    private object?[] Argumentos(ApuracaoRentabilidadeDto dto, SessaoDaRentabilidade sessao) =>
    [
        _baseAtual.Base.Id,
        sessao.Matricula,
        string.Join(",", dto.Filiais ?? []),
        dto.Inicio,
        dto.Fim,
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
        fornecedorExclusivo);
}
