using System.Runtime.CompilerServices;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;

namespace Epoca.Kpi.Api.Application.Features.DreGerencial;

/// <summary>
/// Casos de uso da rotina DRE Gerencial (9815 do Winthor).
/// </summary>
public sealed class DreGerencialService
{
    private readonly IDreGerencialRepository _repositorio;
    private readonly IBaseAtual _baseAtual;
    private readonly ILogger<DreGerencialService> _log;

    public DreGerencialService(
        IDreGerencialRepository repositorio,
        IBaseAtual baseAtual,
        ILogger<DreGerencialService> log)
    {
        _repositorio = repositorio;
        _baseAtual = baseAtual;
        _log = log;
    }

    /// <summary>
    /// Busca fornecedores para o filtro do DRE, por nome ou por código exato.
    ///
    /// <para><b>Busca vazia devolve lista vazia</b>, e não o cadastro inteiro. São treze mil
    /// fornecedores: devolver tudo seria caro para a API, pesado para a tela e inútil para
    /// quem está procurando um. A tela só consulta depois do segundo caractere.</para>
    ///
    /// <para>O <paramref name="limite"/> é preso entre 1 e 50. Quem pede mil está enganado
    /// sobre o que a busca faz, e deixar passar transformaria o campo num exportador do
    /// cadastro de fornecedores.</para>
    /// </summary>
    public async Task<Result<IReadOnlyList<FornecedorDto>>> BuscarFornecedoresAsync(
        string? busca,
        int limite = 20,
        CancellationToken cancellationToken = default)
    {
        var termo = (busca ?? string.Empty).Trim();
        if (termo.Length == 0)
        {
            return Result<IReadOnlyList<FornecedorDto>>.Ok([]);
        }

        var fornecedores = await _repositorio.BuscarFornecedoresAsync(
            termo, Math.Clamp(limite, 1, 50), cancellationToken);

        var dtos = fornecedores
            .Select(f => new FornecedorDto(f.CodFornec, f.Fornecedor, f.Cgc, f.CodFornecPrinc))
            .ToList();

        return Result<IReadOnlyList<FornecedorDto>>.Ok(dtos);
    }

    /// <summary>
    /// Filiais do filtro. Lista vazia é resultado válido, não erro — cadastro sem filial
    /// é problema de configuração do banco, e o front trata mostrando o filtro vazio.
    /// </summary>
    public async Task<Result<IReadOnlyList<FilialDto>>> ObterFiliaisAsync(
        CancellationToken cancellationToken = default)
    {
        var filiais = await _repositorio.ObterFiliaisAsync(cancellationToken);

        // EM ORDEM CRESCENTE DO NÚMERO DA FILIAL (22/10/2026, pedido do Gabriel): 7, 12, 25…
        // A consulta ordena por `ORDEM_PROCESSA`, um campo de cadastro que deixava a lista fora
        // de ordem para quem procura a filial pelo número. A ordem é decidida aqui, e não no
        // `ORDER BY`, para o SQL continuar o de referência (dc86). O código é texto no banco:
        // compara como NÚMERO — "12" depois de "7" —, e um código não numérico vai para o fim.
        var dtos = filiais
            .OrderBy(f => int.TryParse(f.CodFilial, out var numero) ? numero : int.MaxValue)
            .ThenBy(f => f.CodFilial, StringComparer.Ordinal)
            .Select(f => new FilialDto(
                f.CodFilial, f.Label, f.Empresa, f.EmpresaCodigo, f.Unidade, f.Uf, f.Ordem))
            .ToList();

        return Result<IReadOnlyList<FilialDto>>.Ok(dtos);
    }

    /// <summary>
    /// Estrutura de linhas do DRE, já com as contas órfãs do período. Precisa de filiais,
    /// período e regime porque o bloco de órfãs varre `PCLANC`.
    /// Cada dimensão tem seu próprio SQL na 9815 — ver <see cref="AnaliseDre"/>.
    /// </summary>
    public async Task<Result<IReadOnlyList<LinhaEstruturaDto>>> ObterEstruturaAsync(
        DespesasFiltroDto filtro,
        CancellationToken cancellationToken = default)
    {
        var erroBase = ValidarPeriodoEFiliais(filtro);
        if (erroBase is not null)
        {
            return Result<IReadOnlyList<LinhaEstruturaDto>>.Invalido(erroBase);
        }

        var regime = RegimeDre.Resolver(filtro.Regime);
        if (regime is null)
        {
            return Result<IReadOnlyList<LinhaEstruturaDto>>.Invalido(
                $"Regime '{filtro.Regime}' não existe.");
        }

        var analise = AnaliseDre.Resolver(filtro.Analise);
        if (analise is null)
        {
            return Result<IReadOnlyList<LinhaEstruturaDto>>.Invalido(
                MensagemAnaliseInexistente(filtro.Analise));
        }

        if (!analise.Implementada)
        {
            return Result<IReadOnlyList<LinhaEstruturaDto>>.Invalido(
                MensagemAnaliseNaoImplementada(analise));
        }

        var linhas = await _repositorio.ObterEstruturaAsync(
            filtro.Filiais, filtro.DataInicio, filtro.DataFim, regime, analise, cancellationToken);

        var dtos = linhas
            .Select(l => new LinhaEstruturaDto(
                Id: l.Id,
                Chave: l.CodGruConta,
                Descricao: l.Grupo,
                Totalizadora: l.InfContas == "S",
                // Chave negativa marca linha calculada pelo Delphi: cabeçalho, subtotais
                // e os três lucros. Positiva referencia grupo ou conta.
                Calculada: l.CodGruConta.StartsWith('-'),
                Cor: CorDelphi.ParaCss(l.Cor),
                AntesResultadoOperacional: l.AntesRo == "S",
                AntesLucroLiquido: l.AntesLl == "S",
                AntesLucroFinal: l.AntesLf == "S"))
            .ToList();

        return Result<IReadOnlyList<LinhaEstruturaDto>>.Ok(dtos);
    }

    /// <summary>
    /// Despesas do período. Cada dimensão tem sua própria expressão de agrupamento
    /// na 9815 — ver <see cref="AnaliseDre"/>.
    /// </summary>
    public async Task<Result<IReadOnlyList<DespesaDto>>> ObterDespesasAsync(
        DespesasFiltroDto filtro,
        CancellationToken cancellationToken = default)
    {
        if (filtro.Filiais.Count == 0)
        {
            return Result<IReadOnlyList<DespesaDto>>.Invalido("Selecione ao menos uma filial.");
        }

        if (filtro.DataFim < filtro.DataInicio)
        {
            return Result<IReadOnlyList<DespesaDto>>.Invalido(
                "A data final não pode ser anterior à inicial.");
        }

        // Protege o banco: a consulta varre PCLANC no período inteiro.
        if (filtro.DataInicio.AddMonths(12) < filtro.DataFim)
        {
            return Result<IReadOnlyList<DespesaDto>>.Invalido(
                "O período não pode passar de 12 meses.");
        }

        var regime = RegimeDre.Resolver(filtro.Regime);
        if (regime is null)
        {
            return Result<IReadOnlyList<DespesaDto>>.Invalido(
                $"Regime '{filtro.Regime}' não existe. Valores aceitos: " +
                $"{string.Join(", ", RegimeDre.Todos.Select(r => r.Codigo))}.");
        }

        var analise = AnaliseDre.Resolver(filtro.Analise);
        if (analise is null)
        {
            return Result<IReadOnlyList<DespesaDto>>.Invalido(
                MensagemAnaliseInexistente(filtro.Analise));
        }

        if (!analise.Implementada)
        {
            return Result<IReadOnlyList<DespesaDto>>.Invalido(
                MensagemAnaliseNaoImplementada(analise));
        }

        var despesas = await _repositorio.ObterDespesasAsync(
            filtro.Filiais, filtro.DataInicio, filtro.DataFim, regime, analise,
            filtro.Fornecedores, cancellationToken: cancellationToken);

        var dtos = despesas
            .Select(d => new DespesaDto(
                Chave: d.GrupoConta,
                MesAno: d.MesAno,
                AntesResultadoOperacional: d.AntesRo == "S",
                AntesLucroLiquido: d.AntesLl == "S",
                AntesLucroFinal: d.AntesLf == "S",
                Valor: d.VlRealizado,
                QuantidadeLancamentos: d.QdeReg))
            .ToList();

        return Result<IReadOnlyList<DespesaDto>>.Ok(dtos);
    }

    /// <summary>
    /// Cabeçalho do DRE. Não recebe regime — receita e CMV são iguais nos dois.
    /// </summary>
    public async Task<Result<IReadOnlyList<FaturamentoDto>>> ObterFaturamentoAsync(
        DespesasFiltroDto filtro,
        CancellationToken cancellationToken = default)
    {
        var erro = ValidarPeriodoEFiliais(filtro);
        if (erro is not null)
        {
            return Result<IReadOnlyList<FaturamentoDto>>.Invalido(erro);
        }

        var meses = await _repositorio.ObterFaturamentoPorMesAsync(
            filtro.Filiais, filtro.DataInicio, filtro.DataFim, filtro.Fornecedores,
            cancellationToken);

        var dtos = meses
            .Select(f => new FaturamentoDto(
                MesAno: f.MesAno,
                ReceitaBruta: f.ReceitaBruta,
                AbatDesc: f.AbatDesc,
                Devolucao: f.Devolucao,
                ReceitaLiquida: f.ReceitaLiquida,
                CmvLiq: f.CmvLiq,
                LucroBruto: f.LucroBruto,
                StLiq: f.StLiq,
                PisLiq: f.PisLiq,
                CofinsLiq: f.CofinsLiq))
            .ToList();

        return Result<IReadOnlyList<FaturamentoDto>>.Ok(dtos);
    }

    private static string MensagemAnaliseInexistente(string? codigo) =>
        $"Análise '{codigo}' não existe. Valores aceitos: {AnaliseDre.CodigosAceitos}.";

    private static string MensagemAnaliseNaoImplementada(AnaliseDre analise) =>
        $"A análise '{analise.Rotulo}' ainda não foi implementada. " +
        "Na 9815 cada dimensão tem consultas próprias de estrutura e de despesas.";

    /// <summary>Validações comuns a período e filiais. Devolve a mensagem, ou null.</summary>
    /// <summary>A participação do fornecedor no período: receita líquida filtrada sobre a da filial.</summary>
    private static decimal Participacao(IReadOnlyList<FaturamentoDre> faturamento)
    {
        var total = faturamento.Sum(f => f.ReceitaLiquidaTotal);
        return total == 0m ? 1m : faturamento.Sum(f => f.ReceitaLiquida) / total;
    }

    /// <summary>
    /// O detalhamento de lançamentos, como o duplo clique e a exportação em lote o entregam —
    /// um lugar só, para as duas telas não divergirem num campo.
    /// </summary>
    private static DetalhamentoDto DetalhamentoDeLancamentos(
        string tipo,
        DateOnly inicio,
        DateOnly fim,
        IEnumerable<(DetalheLancamentoDre Lancamento, bool EmAberto)> linhas,
        long duracaoMs,
        IReadOnlyList<decimal> eco,
        decimal participacao,
        bool provisionado,
        bool ambos) =>
        new(tipo, inicio, fim, null, null,
            linhas.Select(par => { var l = par.Lancamento; return new DetalheLancamentoDto(
                l.Exclusivo != 0m,
                l.RecNum, l.CodFilial, l.CodCcPrinc, l.DescCcPrinc,
                l.CodCentroCusto, l.DescCentroCusto, l.CodGrupo, l.Grupo,
                l.CodConta, l.Conta, l.VPago, l.Historico, l.DtLanc,
                l.DtCompetencia, l.DtCompensacao, l.DtPagto, l.NumTrans,
                l.NumNota, l.Duplic, l.Indice, l.CodProjeto, l.CodFornec,
                l.Fornecedor, l.NumBanco, l.NumCheque, l.NumBordero,
                l.NumSeqBordero, l.NumCheque2, l.NumCar, l.Localizacao,
                l.NomeFunc, l.NomeFuncBaixa, l.DtReclassific,
                l.CodFuncReclassific, l.DtEstornoBaixa,
                l.CodRotinaBaixa, l.DtVenc, par.EmAberto); }).ToList(),
            null, duracaoMs, Fornecedores: eco, Participacao: participacao,
            Provisionado: provisionado,
            RealizadoEProvisionado: ambos);

    /// <summary>O motivo da recusa do lote, ou nulo. Ver <see cref="LoteDeDetalhe.Validar"/>.</summary>
    public string? ValidarLote(LoteFiltroDto lote) => LoteDeDetalhe.Validar(lote);

    /// <summary>
    /// A exportação em lote (06/11/2026): as unidades de <see cref="LoteDeDetalhe.Planejar"/>,
    /// UMA DE CADA VEZ — não disputar o Oracle com a operação —, cada parte entregue assim que
    /// a unidade termina.
    ///
    /// <para><b>À prova de timeout.</b> Enquanto uma unidade roda, um <c>aguarde</c> a cada
    /// 15 s mantém a conexão viva em toda camada. Falha transitória (tempo esgotado, conexão
    /// caída) ganha UMA nova tentativa; se falhar de novo, ou se for outro erro, a unidade vira
    /// um pacote <c>falha</c> e o lote SEGUE — o front monta o zip parcial com o LEIA.</para>
    ///
    /// <para>Pedido já validado por <see cref="ValidarLote"/>.</para>
    /// </summary>
    public async IAsyncEnumerable<PacoteDoLote> ExecutarLoteAsync(
        LoteFiltroDto lote,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        var unidades = LoteDeDetalhe.Planejar(lote);
        var linhas = lote.Linhas.ToDictionary(l => l.Id);
        var participacoes = new Dictionary<int, decimal>();

        yield return PacoteDoLote.Inicio(lote.Linhas.Count * lote.Colunas.Count, BaseDto.De(_baseAtual.Base));

        foreach (var unidade in unidades)
        {
            IReadOnlyList<(int Linha, DetalhamentoDto Dados)>? partes = null;
            string? falha = null;

            for (var tentativa = 1; partes is null && falha is null; tentativa++)
            {
                var tarefa = RodarUnidadeAsync(lote, unidade, linhas, participacoes, cancellationToken);

                await foreach (var _ in LoteDeDetalhe.Esperar(tarefa, LoteDeDetalhe.IntervaloDoBatimento, cancellationToken))
                {
                    yield return PacoteDoLote.Aguarde;
                }

                try
                {
                    partes = await tarefa;
                }
                catch (FalhaDoLote e)
                {
                    falha = e.Message;
                }
                catch (Exception e) when (!cancellationToken.IsCancellationRequested && _repositorio.EhFalhaTransitoria(e))
                {
                    _log.LogWarning(e, "Lote do detalhamento: {Tipo} {Bloco}, coluna {Coluna}, tentativa {Tentativa}",
                        unidade.Tipo, unidade.Bloco, unidade.Coluna, tentativa);
                    if (tentativa >= 2)
                    {
                        falha = "O banco não respondeu a tempo, nem na segunda tentativa.";
                    }
                }
                catch (Exception e) when (!cancellationToken.IsCancellationRequested)
                {
                    _log.LogError(e, "Lote do detalhamento: {Tipo} {Bloco}, coluna {Coluna}",
                        unidade.Tipo, unidade.Bloco, unidade.Coluna);
                    falha = "Erro inesperado ao consultar o banco.";
                }
            }

            if (falha is not null)
            {
                yield return PacoteDoLote.Falha(unidade.Linhas, unidade.Coluna, falha);
                continue;
            }

            foreach (var (linha, dados) in partes!)
            {
                yield return PacoteDoLote.Parte(linha, unidade.Coluna, dados);
            }
        }

        yield return PacoteDoLote.Fim;
    }

    private async Task<IReadOnlyList<(int Linha, DetalhamentoDto Dados)>> RodarUnidadeAsync(
        LoteFiltroDto lote,
        UnidadeDoLote unidade,
        IReadOnlyDictionary<int, LoteLinhaDto> linhas,
        Dictionary<int, decimal> participacoes,
        CancellationToken cancellationToken)
    {
        var coluna = lote.Colunas[unidade.Coluna];
        var fornecedores = lote.Fornecedores is { Count: > 0 } f ? f : null;

        // Receita, devolução, impostos e contas com sobra: o detalhamento de uma célula, sem
        // mudança nenhuma — e o resultado serve a todas as linhas com o mesmo destino.
        if (!unidade.Agrupada)
        {
            var modelo = linhas[unidade.Linhas[0]];
            var resultado = await ObterDetalheAsync(new DetalheFiltroDto(
                lote.Filiais, coluna.DataInicio, coluna.DataFim, lote.Regime, lote.Analise,
                modelo.Tipo, modelo.Bloco, modelo.Chave, fornecedores, modelo.Sobra),
                cancellationToken);

            if (resultado.Falha)
            {
                throw new FalhaDoLote(resultado.Erro!);
            }

            return unidade.Linhas.Select(id => (id, resultado.Valor!)).ToList();
        }

        var cronometro = System.Diagnostics.Stopwatch.StartNew();
        var lancamentos = await _repositorio.ObterDetalheLancamentosDoLoteAsync(
            lote.Filiais, coluna.DataInicio, coluna.DataFim,
            RegimeDre.Resolver(lote.Regime)!, AnaliseDre.Resolver(lote.Analise)!,
            unidade.Bloco!, unidade.Chaves, fornecedores, cancellationToken);

        // A participação é da COLUNA, e as unidades da mesma coluna a dividem.
        var participacao = 1m;
        if (fornecedores is not null && !participacoes.TryGetValue(unidade.Coluna, out participacao))
        {
            participacao = Participacao(await _repositorio.ObterFaturamentoPorMesAsync(
                lote.Filiais, coluna.DataInicio, coluna.DataFim, fornecedores, cancellationToken));
            participacoes[unidade.Coluna] = participacao;
        }

        cronometro.Stop();

        var foraDoLote = lancamentos.Count(l => l.ChaveLote is null || !unidade.Chaves.Contains(l.ChaveLote));
        if (foraDoLote > 0)
        {
            // Não deveria acontecer: é a chave que o Oracle devolveu diferente da que entrou.
            _log.LogWarning(
                "Lote do detalhamento: {Fora} lançamentos com chave fora do lote ({Bloco}, coluna {Coluna})",
                foraDoLote, unidade.Bloco, unidade.Coluna);
        }

        var porChave = lancamentos.ToLookup(l => l.ChaveLote ?? string.Empty);
        return unidade.Linhas
            .Select(id => (id, DetalhamentoDeLancamentos(
                "lancamentos", coluna.DataInicio, coluna.DataFim,
                porChave[linhas[id].Chave!].Select(l => (l, false)),
                cronometro.ElapsedMilliseconds, fornecedores ?? [], participacao,
                provisionado: false, ambos: false)))
            .ToList();
    }

    private static string? ValidarPeriodoEFiliais(DespesasFiltroDto filtro)
    {
        if (filtro.Filiais.Count == 0)
        {
            return "Selecione ao menos uma filial.";
        }

        if (filtro.DataFim < filtro.DataInicio)
        {
            return "A data final não pode ser anterior à inicial.";
        }

        if (filtro.DataInicio.AddMonths(12) < filtro.DataFim)
        {
            return "O período não pode passar de 12 meses.";
        }

        // Teto de CINCO anos — subiu de três em 18/09/2026, a pedido do Gabriel.
        //
        // O três de 10/09 foi calibrado contra um custo que não existe mais: um ano de uma
        // filial custava 316 s medidos, e cada coluna do modo `anos` é uma varredura de doze
        // meses. Com o PARALLEL(4) na consulta de faturamento, a mesma varredura ficou
        // cerca de três vezes mais rápida — ver docs/plataforma/PARALELISMO.md. Cinco anos hoje custam
        // menos que os três de então.
        //
        // O teto continua existindo porque o custo continua linear no número de anos: cada
        // um é uma varredura a mais. O que mudou foi onde a conta fecha.
        //
        // O comparativo NÃO entra neste teto desde 11/09/2026: ele deixou de repetir um
        // molde em N anos e passou a ter dois intervalos livres, cada um custando o mesmo
        // que uma apuração mensal comum. Dois intervalos de três meses são mais baratos que
        // um único ano.
        var anos = filtro.Anos?.Distinct().Count() ?? 0;
        if (filtro.Modo is "anos" && anos > MaximoDeAnos)
        {
            return $"Escolha no máximo {MaximoDeAnos} anos para comparar — " +
                   $"foram {anos}. Cada ano é uma varredura da base.";
        }

        // O segundo intervalo do comparativo passa pelas MESMAS regras do primeiro. Sem
        // isto, um intervalo B invertido ou de cinco anos entraria por uma porta que o A
        // tem fechada — e o erro apareceria como consulta eterna, não como mensagem.
        if (filtro.Modo == "comparar-anos"
            && filtro.ComparacaoInicio is { } inicio2
            && filtro.ComparacaoFim is { } fim2)
        {
            if (fim2 < inicio2)
            {
                return "No segundo intervalo, a data final não pode ser anterior à inicial.";
            }

            if (inicio2.AddMonths(12) < fim2)
            {
                return "O segundo intervalo não pode passar de 12 meses.";
            }
        }

        return null;
    }

    private const int MaximoDeAnos = 5;

    /// <summary>
    /// Apura o DRE completo: estrutura, despesas e faturamento, montados pelo
    /// <see cref="MontadorDre"/>.
    ///
    /// <para>As três consultas rodam <b>em sequência</b>, não em paralelo. Elas competem
    /// pelas mesmas tabelas e pelo mesmo pool; paralelizar aumenta a contenção sem reduzir
    /// o tempo de parede de forma previsível. Se virar gargalo, medir antes de mudar.</para>
    /// </summary>
    public async Task<Result<ApuracaoDto>> ApurarAsync(
        DespesasFiltroDto filtro,
        CancellationToken cancellationToken = default)
    {
        var erro = ValidarPeriodoEFiliais(filtro);
        if (erro is not null)
        {
            return Result<ApuracaoDto>.Invalido(erro);
        }

        var regime = RegimeDre.Resolver(filtro.Regime);
        if (regime is null)
        {
            return Result<ApuracaoDto>.Invalido(
                $"Regime '{filtro.Regime}' não existe. Valores aceitos: " +
                $"{string.Join(", ", RegimeDre.Todos.Select(r => r.Codigo))}.");
        }

        var analise = AnaliseDre.Resolver(filtro.Analise);
        if (analise is null)
        {
            return Result<ApuracaoDto>.Invalido(MensagemAnaliseInexistente(filtro.Analise));
        }

        if (!analise.Implementada)
        {
            return Result<ApuracaoDto>.Invalido(MensagemAnaliseNaoImplementada(analise));
        }

        var recortes = RecorteDre.Resolver(filtro);
        if (recortes.Count == 0)
        {
            return Result<ApuracaoDto>.Invalido(
                "Escolha pelo menos um período para apurar.");
        }

        var cronometro = System.Diagnostics.Stopwatch.StartNew();

        // A estrutura é UMA consulta, sobre o período que cobre todos os recortes. As linhas
        // do DRE são as mesmas em qualquer coluna, e o bloco de contas órfãs sai da união —
        // uma conta que só teve movimento em 2025 precisa aparecer quando 2025 é uma das
        // colunas comparadas.
        //
        // TUDO QUE NÃO DEPENDE DE NADA COMEÇA JUNTO (16/10/2026). A estrutura (~18 s medidos,
        // docs/plataforma/PARALELISMO.md) rodava SOZINHA antes das consultas de valor, e cada
        // recorte esperava as despesas para só então pedir o faturamento. Nenhuma das quatro
        // lê o resultado de outra — quem junta é o montador, no fim —, então o tempo da
        // apuração passa a ser o da MAIS LENTA, e não a soma. Cada chamada abre a própria
        // conexão do pool (uma consulta por conexão; o ODP.NET não aceita duas ao mesmo tempo
        // na mesma).
        //
        // Conexões ao mesmo tempo, por apuração: 1 da estrutura + 4 por recorte em competência
        // (despesas, faturamento, em aberto e, desde 24/11/2026, os confirmados) — 5 no modo
        // mensal, 21 no teto de cinco anos; em caixa, 3 por recorte. O pool do
        // appsettings.example é 20: no teto de cinco anos em competência, uma chamada espera
        // a primeira que terminar.
        var estruturaTask = _repositorio.ObterEstruturaAsync(
            filtro.Filiais,
            recortes.Min(r => r.DataInicio),
            recortes.Max(r => r.DataFim),
            regime,
            analise,
            cancellationToken);

        // Uma consulta de despesas e uma de faturamento POR RECORTE, e os recortes rodam
        // EM PARALELO — decisão do Gabriel em 10/09/2026, com o custo declarado: três anos
        // significam três varreduras simultâneas de PCLANC e PCNFSAID no mesmo Oracle que
        // a operação usa. Em troca, três anos saem em ~6 min em vez de ~16.
        //
        // A medição que motivou a escolha: um ano de uma filial levou 316 s sequencial.
        //
        // COMO VOLTAR AO SEQUENCIAL, se a concorrência incomodar em produção: trocar o
        // `Task.WhenAll` por um `foreach` que aguarde cada recorte antes do próximo. O
        // resto do fluxo não muda — a ordem das colunas vem de `recortes`, não da ordem em
        // que as consultas terminam, então o resultado é idêntico nos dois modos.
        var porRecorteTask = Task.WhenAll(recortes.Select(async recorte =>
        {
            // O PROVISIONADO (14/10/2026): os títulos em aberto do mesmo recorte, só em
            // competência — em caixa a data do filtro é a do pagamento, e título em aberto
            // não tem mês. Começa ANTES de esperar os pagos: é outra varredura de PCLANC, e
            // em paralelo ela custa quase nada a mais no tempo total. Cada chamada abre a
            // própria conexão, como os recortes já fazem.
            var abertosTask = regime == RegimeDre.Competencia
                ? _repositorio.ObterDespesasAsync(
                    filtro.Filiais, recorte.DataInicio, recorte.DataFim, regime, analise,
                    filtro.Fornecedores, emAberto: true, cancellationToken: cancellationToken)
                : null;

            // Os CONFIRMADOS não pagos (24/11/2026): quanto do Valor em competência é título
            // com TIPOLANC = 'C' ainda sem pagamento — o checkbox "Confirmados" separa em
            // coluna própria. Sempre consultado em competência, para marcar e desmarcar não
            // custar reapuração; em paralelo, como o provisionado.
            var confirmadosTask = regime == RegimeDre.Competencia
                ? _repositorio.ObterDespesasAsync(
                    filtro.Filiais, recorte.DataInicio, recorte.DataFim, regime, analise,
                    filtro.Fornecedores, cancellationToken: cancellationToken, soConfirmados: true)
                : null;

            // Despesas e faturamento também juntos: até 16/10/2026 o faturamento — o mais
            // caro, 92,5% da apuração — só começava quando as despesas terminavam.
            var despesasTask = _repositorio.ObterDespesasAsync(
                filtro.Filiais, recorte.DataInicio, recorte.DataFim, regime, analise,
                filtro.Fornecedores, cancellationToken: cancellationToken);

            var faturamentoTask = _repositorio.ObterFaturamentoPorMesAsync(
                filtro.Filiais, recorte.DataInicio, recorte.DataFim, filtro.Fornecedores,
                cancellationToken);

            var despesas = await despesasTask;
            var faturamento = await faturamentoTask;
            var abertos = abertosTask is null ? null : await abertosTask;
            var confirmados = confirmadosTask is null ? null : await confirmadosTask;

            return recorte.EmColunas(despesas, faturamento, abertos, confirmados);
        }));

        // Esperar as duas frentes JUNTAS: se a estrutura falhar, o erro aparece sem esperar o
        // faturamento de cinco anos terminar — e vice-versa.
        await Task.WhenAll(estruturaTask, porRecorteTask);
        var estrutura = await estruturaTask;
        var porRecorte = await porRecorteTask;

        var colunas = porRecorte.SelectMany(c => c).ToList();

        cronometro.Stop();

        // As contas subidas são regra da BASE: a mesma lista que expandiu os marcadores das
        // consultas de despesa tem de chegar ao montador, ou os dois lados discordam.
        var apuracao = MontadorDre.Montar(
            estrutura, colunas, filtro, cronometro.ElapsedMilliseconds,
            _baseAtual.Base.Regras.ContasSubidasParaOperacional,
            _baseAtual.Base.Regras.CentrosDepoisDoOperacional,
            _baseAtual.Base.Regras.PosOperacionaisAntesDoSubTotalDa(filtro.Analise),
            _baseAtual.Base.Regras.LinhasLogoAbaixoDa(filtro.Analise));

        // O MESMO DRE SEM AS BAIXAS ESTORNADAS E AS DA ROTINA 737 (30/10/2026, pedido do
        // Gabriel): a tela mostra este por padrão e troca para o de cima ao desmarcar o
        // checkbox. Sai da MESMA consulta — ela já traz a parte oculta de cada despesa — e do
        // mesmo montador, então totalizadores, %AV, %AH e Média são recalculados aqui, e não
        // na tela. Não custa ida ao banco. Ver a divergência 21 em DIVERGENCIAS.md.
        var semEstornos = MontadorDre.Montar(
            estrutura, colunas.Select(c => c.SemBaixasOcultaveis()).ToList(), filtro,
            cronometro.ElapsedMilliseconds, _baseAtual.Base.Regras.ContasSubidasParaOperacional,
            _baseAtual.Base.Regras.CentrosDepoisDoOperacional,
            _baseAtual.Base.Regras.PosOperacionaisAntesDoSubTotalDa(filtro.Analise),
            _baseAtual.Base.Regras.LinhasLogoAbaixoDa(filtro.Analise));

        return Result<ApuracaoDto>.Ok(apuracao with { LinhasSemEstornos = semEstornos.Linhas });
    }

    /// <summary>
    /// Detalhamento de uma célula — o que a 9815 abre com duplo clique no valor.
    ///
    /// <para>São três telas com formatos diferentes, e o tipo vem pronto do
    /// <see cref="DetalheDisponivelDto"/> que a apuração colocou na linha. O front não
    /// escolhe: ele devolve o destino que recebeu.</para>
    ///
    /// <para><b>Nada aqui é concatenado a partir do que chega.</b> `Tipo` e `Bloco` passam
    /// por listas fechadas antes de virar SQL, e a chave vai como bind.</para>
    /// </summary>
    public async Task<Result<DetalhamentoDto>> ObterDetalheAsync(
        DetalheFiltroDto filtro,
        CancellationToken cancellationToken = default)
    {
        var basico = new DespesasFiltroDto(
            filtro.Filiais, filtro.DataInicio, filtro.DataFim, filtro.Regime, filtro.Analise);

        var erro = ValidarPeriodoEFiliais(basico);
        if (erro is not null)
        {
            return Result<DetalhamentoDto>.Invalido(erro);
        }

        var cronometro = System.Diagnostics.Stopwatch.StartNew();

        // Os códigos filtrados, ecoados em toda resposta: a tela do detalhe abre fora do
        // contexto da apuração e precisa dizer de quem é o recorte que mostra.
        var fornecedores = filtro.Fornecedores is { Count: > 0 } ? filtro.Fornecedores : null;
        var eco = fornecedores ?? [];

        switch (filtro.Tipo)
        {
            case "receita-por-cliente":
            {
                var linhas = await _repositorio.ObterDetalheReceitaPorClienteAsync(
                    filtro.Filiais, filtro.DataInicio, filtro.DataFim, fornecedores,
                    cancellationToken);

                cronometro.Stop();
                return Result<DetalhamentoDto>.Ok(new DetalhamentoDto(
                    filtro.Tipo, filtro.DataInicio, filtro.DataFim,
                    linhas.Select(c => new DetalheClienteDto(
                        c.CodCli, c.Cliente, c.Cidade, c.QdeNf, c.ReceitaBruta,
                        c.Desconto, c.Devolucao, c.ReceitaLiquida, c.CustoLiq)).ToList(),
                    null, null, null, cronometro.ElapsedMilliseconds, Fornecedores: eco));
            }

            case "devolucao-por-motivo":
            {
                var linhas = await _repositorio.ObterDetalheDevolucaoPorMotivoAsync(
                    filtro.Filiais, filtro.DataInicio, filtro.DataFim, fornecedores,
                    cancellationToken);

                cronometro.Stop();
                return Result<DetalhamentoDto>.Ok(new DetalhamentoDto(
                    filtro.Tipo, filtro.DataInicio, filtro.DataFim, null,
                    linhas.Select(m => new DetalheMotivoDto(
                        m.CodMotivo, m.Motivo, m.CulpaRca, m.QdeNf,
                        m.VlDevolucao, m.PPart)).ToList(),
                    null, null, cronometro.ElapsedMilliseconds, Fornecedores: eco));
            }

            case "notas-por-motivo":
            {
                // A chave carrega o código do motivo. VAZIA É CASO LEGÍTIMO, e não erro: a
                // tela de motivos tem uma linha "sem motivo cadastrado" -- a junção com
                // PCTABDEV é externa e aquelas notas entram no total. Exigir chave aqui
                // deixaria justamente essa linha sem detalhamento.
                int? codMotivo = null;

                if (!string.IsNullOrWhiteSpace(filtro.Chave))
                {
                    if (!int.TryParse(filtro.Chave, out var lido))
                    {
                        return Result<DetalhamentoDto>.Invalido(
                            "O código do motivo precisa ser um número inteiro.");
                    }

                    codMotivo = lido;
                }

                var notas = await _repositorio.ObterDetalheNotasDaDevolucaoAsync(
                    codMotivo, filtro.Filiais, filtro.DataInicio, filtro.DataFim,
                    cancellationToken);

                cronometro.Stop();
                return Result<DetalhamentoDto>.Ok(new DetalhamentoDto(
                    filtro.Tipo, filtro.DataInicio, filtro.DataFim,
                    null, null, null, null, cronometro.ElapsedMilliseconds,
                    notas.Select(n => new DetalheNotaDto(
                        n.NumNota, n.Serie, n.DtEnt, n.NumTransEnt, n.CodParceiro,
                        n.Parceiro, n.Itens, n.VlDevolucao, n.PPart)).ToList()));
            }

            case "lancamentos":
            {
                if (string.IsNullOrWhiteSpace(filtro.Chave))
                {
                    return Result<DetalhamentoDto>.Invalido(
                        "O detalhamento de lançamentos precisa da chave da linha.");
                }

                if (filtro.Bloco is not ("operacional" or "pos-operacional" or "antes-do-lucro" or "orfa"))
                {
                    return Result<DetalhamentoDto>.Invalido(
                        $"Bloco '{filtro.Bloco}' não existe. Valores aceitos: " +
                        "operacional, pos-operacional, antes-do-lucro, orfa.");
                }

                var regime = RegimeDre.Resolver(filtro.Regime);
                if (regime is null)
                {
                    return Result<DetalhamentoDto>.Invalido(
                        $"Regime '{filtro.Regime}' não existe.");
                }

                var analise = AnaliseDre.Resolver(filtro.Analise);
                if (analise is null || !analise.Implementada)
                {
                    return Result<DetalhamentoDto>.Invalido(
                        $"Análise '{filtro.Analise}' não existe ou não está implementada.");
                }

                // A SOBRA de uma conta subida: as chaves da análise que não acharam linha
                // operacional (`MontadorDre.Destino`). Vêm da apuração, ida e volta pelo
                // front, e por isso passam por uma forma fechada — entram como bind, mas uma
                // lista sem limite ainda seria uma consulta sem limite.
                if (filtro.Sobra is { } sobra && !LoteDeDetalhe.SobraValida(sobra))
                {
                    return Result<DetalhamentoDto>.Invalido(
                        "A sobra do detalhamento tem de ser de 1 a 200 códigos, só com dígitos e ponto.");
                }

                // Títulos em aberto só existem em competência: em caixa o mês é o do
                // pagamento, e um título não pago não tem mês para estar.
                var ambos = filtro.RealizadoEProvisionado;
                if ((filtro.Provisionado || ambos) && regime != RegimeDre.Competencia)
                {
                    return Result<DetalhamentoDto>.Invalido(
                        "O provisionado só existe no regime competência.");
                }

                // A parte do realizado (checkbox "Confirmados", 24/11/2026): lista fechada, e
                // só em competência — em caixa o realizado já é só o pago.
                var parte = filtro.Parte;
                if (parte is not null && parte is not ("pagos" or "confirmados"))
                {
                    return Result<DetalhamentoDto>.Invalido(
                        $"Parte '{parte}' não existe. Valores aceitos: pagos, confirmados.");
                }

                if (parte is not null && regime != RegimeDre.Competencia)
                {
                    return Result<DetalhamentoDto>.Invalido(
                        "Os confirmados só existem no regime competência.");
                }

                // Pagos, em aberto, ou os dois (Total R + P, 16/10/2026). Os dois lados são a
                // MESMA consulta trocando só o filtro de DTPAGTO (`ConsultasEmAberto`), em
                // paralelo — cada chamada abre a própria conexão, como na apuração.
                Task<IReadOnlyList<DetalheLancamentoDre>> Buscar(bool emAberto) =>
                    _repositorio.ObterDetalheLancamentosAsync(
                        filtro.Filiais, filtro.DataInicio, filtro.DataFim, regime, analise,
                        filtro.Bloco, filtro.Chave, fornecedores, filtro.Sobra,
                        emAberto: emAberto, cancellationToken: cancellationToken,
                        // A parte vale só para o lado REALIZADO, e só fora do Total (R + P).
                        parte: emAberto || ambos ? null : parte);

                var nenhum = Task.FromResult<IReadOnlyList<DetalheLancamentoDre>>([]);
                var pagosTask = ambos || !filtro.Provisionado ? Buscar(false) : nenhum;
                var abertosTask = ambos || filtro.Provisionado ? Buscar(true) : nenhum;

                // A participação (ver abaixo) também começa já: até 16/10/2026 ela só era
                // pedida depois dos lançamentos, e com fornecedor filtrado o faturamento é a
                // consulta mais cara das duas.
                var faturamentoTask = fornecedores is not null
                    ? _repositorio.ObterFaturamentoPorMesAsync(
                        filtro.Filiais, filtro.DataInicio, filtro.DataFim, fornecedores,
                        cancellationToken)
                    : null;

                await Task.WhenAll(pagosTask, abertosTask);

                var linhas = pagosTask.Result.Select(l => (Lancamento: l, EmAberto: false))
                    .Concat(abertosTask.Result.Select(l => (Lancamento: l, EmAberto: true)))
                    .ToList();

                // ── A PARTICIPAÇÃO, QUE É O QUE FAZ A TELA FECHAR COM A CÉLULA ──────
                //
                // A célula de despesa com fornecedor filtrado não é a soma dos lançamentos:
                // é `(total − exclusivo) × participação + exclusivo`. Sem este número a
                // lista mostraria a despesa inteira da filial e não explicaria a linha que
                // o usuário clicou — que é o que a 9815 faz, e o que decidimos não repetir.
                //
                // A conta sai da MESMA consulta da apuração, não de uma cópia: o
                // faturamento já devolve a receita líquida filtrada e a da filial inteira,
                // e a participação é o quociente das duas somadas no período. Custa uma
                // consulta a mais, e só quando há filtro.
                var participacao = 1m;
                if (fornecedores is not null)
                {
                    participacao = Participacao(await faturamentoTask!);
                }

                cronometro.Stop();
                return Result<DetalhamentoDto>.Ok(DetalhamentoDeLancamentos(
                    filtro.Tipo, filtro.DataInicio, filtro.DataFim, linhas,
                    cronometro.ElapsedMilliseconds, eco, participacao,
                    provisionado: filtro.Provisionado && !ambos, ambos: ambos));
            }

            case "imposto-por-produto":
            {
                // O imposto vem em `Bloco`, e passa por lista fechada antes de chegar ao
                // SQL — o mesmo tratamento que `Bloco` já recebia nos lançamentos.
                if (filtro.Bloco is not ("st" or "pis" or "cofins"))
                {
                    return Result<DetalhamentoDto>.Invalido(
                        $"Imposto '{filtro.Bloco}' não existe. Valores aceitos: st, pis, cofins.");
                }

                var linhas = await _repositorio.ObterDetalheImpostoPorProdutoAsync(
                    filtro.Bloco, filtro.Filiais, filtro.DataInicio, filtro.DataFim,
                    fornecedores, cancellationToken);

                // A participação é do LÍQUIDO sobre o total da tela, como na devolução por
                // motivo. Total zero não vira divisão por zero: a coluna sai zerada.
                var total = linhas.Sum(i => i.Liquido);

                cronometro.Stop();
                return Result<DetalhamentoDto>.Ok(new DetalhamentoDto(
                    filtro.Tipo, filtro.DataInicio, filtro.DataFim, null, null, null,
                    linhas.Select(i => new DetalheImpostoDto(
                        i.CodProd, i.Produto, i.QdeNf, i.Vendas, i.Devolucoes, i.Liquido,
                        total == 0m ? 0m : Math.Round(i.Liquido / total * 100m, 2))).ToList(),
                    cronometro.ElapsedMilliseconds, Fornecedores: eco));
            }

            default:
                return Result<DetalhamentoDto>.Invalido(
                    $"Detalhamento '{filtro.Tipo}' não existe. Valores aceitos: " +
                    "receita-por-cliente, devolucao-por-motivo, notas-por-motivo, " +
                    "lancamentos, imposto-por-produto.");
        }
    }
}
