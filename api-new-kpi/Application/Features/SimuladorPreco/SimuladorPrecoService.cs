using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;

namespace Epoca.Kpi.Api.Application.Features.SimuladorPreco;

/// <summary>
/// O simulador de preço. A API só CONSULTA: o recálculo com o preço digitado é feito na tela
/// (decisão D1), e esta camada não faz conta nenhuma sobre o que o SQL devolve.
/// </summary>
public sealed class SimuladorPrecoService
{
    private readonly ISimuladorPrecoRepository _repositorio;
    private readonly ILogger<SimuladorPrecoService> _logger;

    public SimuladorPrecoService(ISimuladorPrecoRepository repositorio, ILogger<SimuladorPrecoService> logger)
    {
        _repositorio = repositorio;
        _logger = logger;
    }

    public async Task<Result<ConsultaSimuladorDto>> ConsultarAsync(
        SimuladorPrecoFiltroDto filtro,
        int matricula,
        CancellationToken cancellationToken = default)
    {
        var validado = await ValidarFiltroAsync(filtro, matricula, cancellationToken);
        if (validado.Falha)
        {
            return Result<ConsultaSimuladorDto>.Invalido(validado.Erro!);
        }

        var (pares, fornecedores, busca, classes, codigos, semResultado) = validado.Valor!;

        // A fonte do custo médio (18/12/2026). Nula só se ninguém resolveu o padrão: vale o Winthor.
        bool tresEntradas;
        switch (filtro.CustoMedio)
        {
            case null or "WINTHOR":
                tresEntradas = false;
                break;
            case "TRES_ENTRADAS":
                tresEntradas = true;
                break;
            default:
                return Result<ConsultaSimuladorDto>.Invalido("Custo médio inválido: use WINTHOR ou TRES_ENTRADAS.");
        }

        IReadOnlyList<ProdutoSimulado> linhas = [];
        var totalProdutos = 0;
        var totalLinhas = 0;
        if (!semResultado)
        {
            (linhas, totalProdutos, totalLinhas) = await _repositorio.ConsultarPaginaAsync(
                pares, filtro.IncluirForaDeLinha, fornecedores, matricula,
                filtro.Pagina, TamanhoDaPagina, busca, classes, codigos, tresEntradas, cancellationToken);
        }

        var vencimentos = await BuscarVencimentosAsync(linhas, cancellationToken);

        // Página vazia é resposta, nunca nulo: o front distingue "nenhum produto" de erro.
        return Result<ConsultaSimuladorDto>.Ok(new ConsultaSimuladorDto(
            new PagedResult<ProdutoSimuladoDto>
            {
                Itens = linhas
                    .Select(p => ParaDto(p) with
                    {
                        ProxVencimento = vencimentos?.GetValueOrDefault((p.CodFilial?.Trim() ?? "", p.CodProd)),
                    })
                    .ToList(),
                Pagina = filtro.Pagina,
                TamanhoPagina = TamanhoDaPagina,
                TotalItens = totalProdutos,
            },
            pares.Select(p => new RegiaoDaFilialDto(p.CodFilial, p.NumRegiao)).ToList(),
            totalLinhas,
            VencimentoIndisponivel: vencimentos is null));
    }

    /// <summary>
    /// O próximo vencimento das linhas da página, por filial e produto (28/12/2026). <b>Nulo quando a busca
    /// falha</b>: a view lê outro banco, por database link, e a queda dele não pode derrubar a grade (foi o que o
    /// ORA-02019 fez na homologação). No log, só o tipo e o código do erro: a mensagem do Oracle pode citar o outro
    /// banco. O cancelamento pedido pela pessoa sobe como sempre.
    /// </summary>
    private async Task<Dictionary<(string CodFilial, decimal CodProd), DateTime?>?> BuscarVencimentosAsync(
        IReadOnlyList<ProdutoSimulado> linhas,
        CancellationToken cancellationToken)
    {
        try
        {
            var lidos = await _repositorio.ObterProximosVencimentosAsync(
                linhas.Select(p => p.CodFilial?.Trim() ?? "").Distinct().ToList(),
                linhas.Select(p => p.CodProd).Distinct().ToList(),
                cancellationToken);

            return lidos.ToDictionary(v => (v.CodFilial.Trim(), v.CodProd), v => v.ProxVencimento);
        }
        catch (Exception e) when (!cancellationToken.IsCancellationRequested)
        {
            var codigo = e is Oracle.ManagedDataAccess.Client.OracleException oracle ? oracle.Number : 0;
            _logger.LogWarning(
                "Próximo vencimento indisponível: {Tipo} código {Codigo}. A grade segue sem a data.",
                e.GetType().Name, codigo);
            return null;
        }
    }

    /// <summary>
    /// O Relatório Pré-Compra (plano 2026-12-15): todos os produtos da consulta, com os mesmos
    /// filtros e a mesma validação, mais os campos da 9815 que a grade não tem e o cabeçalho de
    /// cada fornecedor. Só leitura. Acima de <see cref="LimiteDoRelatorio"/> produtos recusa logo
    /// na leitura dos produtos, antes do SQL dos campos da 9815.
    /// </summary>
    /// <remarks>
    /// <b>UMA leitura de produtos</b>, do tamanho do teto (23/12/2026, spec relatorio-mais-rapido). Antes
    /// eram páginas de 100 em fila, e cada uma custava quase o mesmo que a consulta inteira: o peso é
    /// rodar o SELECT, não a quantidade de linhas. Como era: commit <c>99d8dad</c>. A GRADE não passa
    /// por aqui: continua em <see cref="TamanhoDaPagina"/> produtos por consulta.
    /// </remarks>
    public async Task<Result<RelatorioPreCompraDto>> GerarRelatorioAsync(
        SimuladorPrecoFiltroDto filtro,
        int matricula,
        CancellationToken cancellationToken = default)
    {
        var validado = await ValidarFiltroAsync(filtro, matricula, cancellationToken);
        if (validado.Falha)
        {
            return Result<RelatorioPreCompraDto>.Invalido(validado.Erro!);
        }

        var (pares, fornecedores, busca, classes, codigos, semResultado) = validado.Valor!;

        IReadOnlyList<ProdutoSimulado> linhas = [];
        if (!semResultado)
        {
            (linhas, var totalProdutos, _) = await _repositorio.ConsultarPaginaAsync(
                pares, filtro.IncluirForaDeLinha, fornecedores, matricula,
                // O papel não lê o PCMOV: o C.Méd.F dele é o CUSTOFIN, com ou sem a flag (18/12/2026).
                pagina: 1, LimiteDoRelatorio, busca, classes, codigos, tresEntradas: false, cancellationToken);

            if (totalProdutos > LimiteDoRelatorio)
            {
                return Result<RelatorioPreCompraDto>.Invalido(
                    $"Mais de {LimiteDoRelatorio} produtos: filtre a consulta para imprimir.");
            }
        }

        IReadOnlyList<ExtraDaLinhaDto> extras = [];
        IReadOnlyList<FornecedorDoRelatorioDto> cabecalhos = [];
        var resumos = new List<ResumoDoFornecedorDto>();
        if (linhas.Count > 0)
        {
            // O SQL da 9815 roda só para os produtos da grade (revisão final, 15/12/2026: antes, o
            // fornecedor inteiro); ficam os pares produto × filial que a grade trouxe (D4).
            var naGrade = linhas.Select(l => ((l.CodFilial ?? "").Trim(), l.CodProd)).ToHashSet();
            var produtosDaGrade = linhas.Select(l => l.CodProd).Distinct().ToList();
            var lidos = await _repositorio.ObterExtrasDoRelatorioAsync(pares, fornecedores, produtosDaGrade, cancellationToken);
            extras = lidos
                .Where(e => naGrade.Contains((e.CodFilial.Trim(), e.CodProd)))
                .Select(ParaDto)
                .ToList();

            var dasLinhas = linhas
                .Select(l => l.CodFornec is { } c ? (int)c : 0)
                .Where(c => c > 0)
                .Distinct()
                .Order()
                .ToList();
            var lidosFornecedores = await _repositorio.ObterFornecedoresDoRelatorioAsync(dasLinhas, cancellationToken);
            cabecalhos = lidosFornecedores
                .Select(f => new FornecedorDoRelatorioDto(
                    (int)f.CodFornec, f.Fornecedor, f.Contato, f.TelRep, f.TelFab, f.PrazoPagamento))
                .ToList();

            // O resumo de cada fornecedor impresso (spec 2026-12-18): o fornecedor INTEIRO nas filiais
            // da consulta, mesmo com a tela filtrada (R1).
            foreach (var codFornec in dasLinhas)
            {
                var lido = await _repositorio.ObterResumoDoFornecedorAsync(codFornec, pares, cancellationToken);
                resumos.Add(ParaDto(codFornec, lido));
            }
        }

        return Result<RelatorioPreCompraDto>.Ok(new RelatorioPreCompraDto(
            linhas.Select(ParaDto).ToList(),
            pares.Select(p => new RegiaoDaFilialDto(p.CodFilial, p.NumRegiao)).ToList(),
            extras,
            cabecalhos,
            resumos));
    }

    private static ResumoDoFornecedorDto ParaDto(int codFornec, ResumoLido r) => new(
        codFornec,
        r.Faturamento.FirstOrDefault()?.Prazo,
        r.Faturamento.Select(f => new FaturamentoDoResumoDto(
            f.CodFilial.Trim(), f.VlRecebVenc, f.VlRecebAberto, f.VlCustoRep, f.VlPrVenda, f.MesesEst, f.MesesEstGer,
            [
                new(f.VlVendAtual, f.CmvAtual, f.PercLbAtual, f.PercLbGerAtual, f.PesoAtual, f.AgregadoAtual, f.AgregadoGerAtual, f.PercCktAtual),
                new(f.VlVendAnt1, f.CmvAnt1, f.PercLbAnt1, f.PercLbGerAnt1, f.PesoAnt1, f.AgregadoAnt1, f.AgregadoGerAnt1, f.PercCktAnt1),
                new(f.VlVendAnt2, f.CmvAnt2, f.PercLbAnt2, f.PercLbGerAnt2, f.PesoAnt2, f.AgregadoAnt2, f.AgregadoGerAnt2, f.PercCktAnt2),
                new(f.VlVendAnt3, f.CmvAnt3, f.PercLbAnt3, f.PercLbGerAnt3, f.PesoAnt3, f.AgregadoAnt3, f.AgregadoGerAnt3, f.PercCktAnt3),
            ])).ToList(),
        r.Estoque.Select(e => new EstoqueDoResumoDto(e.CodFilial.Trim(), e.Icms, e.PisCofins, e.VlCustoRep, e.VlPrVenda)).ToList(),
        r.Impostos.Select(i => new ImpostoDoResumoDto(
            i.CodFilial.Trim(), i.TipoOp, i.CstPisCof, i.LbIdeal,
            [
                new(i.VlFatAtual, i.VlCustoFinAtual, i.PLbAtual, i.StAtual, i.PStAtual, i.VlPisCofAtual, i.PPisCofAtual),
                new(i.VlFatAnt1, i.VlCustoFinAnt1, i.PLbAnt1, i.StAnt1, i.PStAnt1, i.VlPisCofAnt1, i.PPisCofAnt1),
                new(i.VlFatAnt2, i.VlCustoFinAnt2, i.PLbAnt2, i.StAnt2, i.PStAnt2, i.VlPisCofAnt2, i.PPisCofAnt2),
            ])).ToList(),
        r.Giro.Select(g => new GiroDoResumoDto(g.CodFilial.Trim(), g.Disp, g.Venda3m)).ToList());

    private static ExtraDaLinhaDto ParaDto(ExtraDoRelatorio e) => new(
        e.CodFilial.Trim(), e.CodProd, e.PesoBruto, e.QtUnitCx, e.QtTotPal, e.AlturaPal, e.LastroPal,
        e.CapacidadePicking, e.Repos, e.PisCofins, e.Icms, e.PercCkt, e.Classe, e.ValorUltEnt, e.QtUltEnt,
        e.DtUltEnt, e.CustoFin, e.Pendente, e.Transito, e.QtAvaria, e.QtFuro, e.QtVencido,
        e.PrVenda, e.Margem, e.PrecoSugFornec, e.PrConcorrente);

    /// <summary>
    /// A validação do filtro, a MESMA da consulta e do relatório (plano 2026-12-15, Task 2): extraída
    /// do ConsultarAsync sem mudar mensagem nenhuma. Termina com a região de cada filial.
    /// </summary>
    private async Task<Result<FiltroValidado>> ValidarFiltroAsync(
        SimuladorPrecoFiltroDto filtro,
        int matricula,
        CancellationToken cancellationToken)
    {
        // ── Várias filiais (spec 2026-12-01-simulador-varias-filiais). Ao menos uma. ──
        if (filtro.Filiais is not { Count: > 0 })
        {
            return Result<FiltroValidado>.Invalido("Escolha ao menos uma filial.");
        }

        // Só dígitos: o código vai como bind, então não é questão de injeção — é de não mandar ao
        // Oracle uma consulta de minutos para uma filial que não pode existir.
        var digitadas = filtro.Filiais.Select(f => f?.Trim() ?? string.Empty).ToList();
        // E cabe num int (revisão de 01/12/2026): "99999999999" é só dígitos, mas o int.Parse de
        // baixo lançaria, e a API devolveria 500 em vez da recusa.
        if (digitadas.Any(f => f.Length == 0 || !f.All(char.IsAsciiDigit) || !int.TryParse(f, out _)))
        {
            return Result<FiltroValidado>.Invalido("Escolha uma filial.");
        }

        // "7", "07" e " 7 " são a mesma filial (MesmaFilial): uma só, na ordem do número.
        var filiais = digitadas
            .GroupBy(f => int.Parse(f))
            .OrderBy(g => g.Key)
            .Select(g => g.First())
            .ToList();
        if (filiais.Count > LimiteDeFiliais)
        {
            return Result<FiltroValidado>.Invalido($"Mais de {LimiteDeFiliais} filiais: divida a consulta.");
        }

        // Vários fornecedores (spec 2026-11-24-simulador-varios-fornecedores). Ao menos um:
        // obrigatório desde 01/12/2026 (Gabriel) — antes, a lista vazia era "todos".
        if (filtro.Fornecedores is not { Count: > 0 })
        {
            return Result<FiltroValidado>.Invalido("Escolha ao menos um fornecedor.");
        }

        IReadOnlyList<int> fornecedores;
        {
            if (filtro.Fornecedores.Count > LimiteDeFornecedores)
            {
                return Result<FiltroValidado>.Invalido(
                    $"Mais de {LimiteDeFornecedores} fornecedores: divida a consulta.");
            }

            // Zero ou negativo é recusado.
            if (filtro.Fornecedores.Any(f => f <= 0))
            {
                return Result<FiltroValidado>.Invalido("Código de fornecedor inválido.");
            }

            fornecedores = filtro.Fornecedores.Distinct().Order().ToList();
        }

        // ── A paginação no back-end (spec 2026-11-24-simulador-paginacao-no-backend). ──
        if (filtro.Pagina < 1)
        {
            return Result<FiltroValidado>.Invalido("Página inválida.");
        }

        var busca = filtro.Busca?.Trim();

        // ── A busca por LISTA de códigos (Gabriel, 25/11/2026): "49555,49556,66635". ──
        // Vira o mesmo filtro de códigos do "ver só os simulados" (:codigos), e o SQL não muda.
        // Um código sozinho, sem vírgula, continua na busca de sempre (código exato ou descrição).
        var listaDaBusca = LerListaDeCodigos(busca);
        if (listaDaBusca is not null)
        {
            if (busca!.Length > TamanhoMaximoDaLista)
            {
                return Result<FiltroValidado>.Invalido(
                    $"Lista de códigos muito longa (máximo {TamanhoMaximoDaLista} caracteres).");
            }

            if (listaDaBusca.Count == 0)
            {
                return Result<FiltroValidado>.Invalido("Informe ao menos um código na lista.");
            }

            if (listaDaBusca.Count > LimiteDeCodigos)
            {
                return Result<FiltroValidado>.Invalido(
                    $"Mais de {LimiteDeCodigos} códigos na lista: divida em partes.");
            }

            busca = null;
        }
        else if (busca is { Length: > TamanhoMaximoDaBusca })
        {
            return Result<FiltroValidado>.Invalido(
                $"Busca muito longa (máximo {TamanhoMaximoDaBusca} caracteres).");
        }

        IReadOnlyList<string>? classes = null;
        if (filtro.Classes is not null)
        {
            if (filtro.Classes.Count == 0)
            {
                return Result<FiltroValidado>.Invalido("Marque ao menos uma classe.");
            }

            var normalizadas = filtro.Classes.Select(c => c?.Trim().ToUpperInvariant() ?? "").Distinct().ToList();
            if (normalizadas.Any(c => !ClassesDeVenda.Contains(c)))
            {
                return Result<FiltroValidado>.Invalido("Classe inválida.");
            }

            // As três marcadas = sem filtro de classe: assim uma linha sem classe (ou de outra
            // letra, numa base ainda não medida) não some do total (spec, casos de borda).
            classes = ClassesDeVenda.All(normalizadas.Contains) ? null : normalizadas;
        }

        IReadOnlyList<string>? codigos = null;
        if (filtro.Codigos is not null)
        {
            if (filtro.Codigos.Count > LimiteDeCodigos)
            {
                return Result<FiltroValidado>.Invalido(
                    $"Mais de {LimiteDeCodigos} produtos simulados: use a busca.");
            }

            // Só dígitos: os códigos entram num INSTR por vírgula, e uma vírgula dentro de um
            // "código" quebraria a lista. Como bind, não é questão de injeção.
            var limpos = filtro.Codigos.Select(c => c?.Trim() ?? "").ToList();
            if (limpos.Any(c => c.Length == 0 || !c.All(char.IsAsciiDigit)))
            {
                return Result<FiltroValidado>.Invalido("Código de produto inválido.");
            }

            codigos = limpos.Distinct().ToList();
        }

        // A lista da busca e o "ver só os simulados" juntos: só os códigos que estão nos dois.
        // Comparados pelo NÚMERO ("049555" é o 49555), como o TO_CHAR(CODPROD) do SQL os escreve.
        var semResultado = false;
        if (listaDaBusca is not null)
        {
            if (codigos is null)
            {
                codigos = listaDaBusca;
            }
            else
            {
                var simulados = codigos.Select(c => long.TryParse(c, out var n) ? n.ToString() : c).ToHashSet();
                codigos = listaDaBusca.Where(simulados.Contains).ToList();

                // Interseção vazia: nada a buscar. NÃO pode ir ao SQL como texto vazio — no Oracle
                // '' é nulo, e o :codigosNulo nulo quer dizer "sem filtro", o contrário.
                semResultado = codigos.Count == 0;
            }
        }

        // A região escolhida (30/11/2026): número inválido nem vai ao banco.
        if (filtro.NumRegiao is <= 0)
        {
            return Result<FiltroValidado>.Invalido("Região inválida.");
        }

        // Com várias filiais, cada uma usa a região do SEU vínculo (F3): escolher uma região não
        // vale. A tela não manda; a API não confia na tela.
        if (filtro.NumRegiao is not null && filiais.Count > 1)
        {
            return Result<FiltroValidado>.Invalido("Com várias filiais, cada uma usa a região do seu vínculo.");
        }

        // ── A região: do vínculo do comprador, nunca digitada (spec 2026-11-25-simulador-regiao-
        // pelo-vinculo-do-comprador). Por ÚLTIMO entre as validações: só vai ao banco um pedido
        // que já passou nas outras. E ANTES da consulta pesada: sem vínculo, ela nem roda.
        var cadastro = await _repositorio.ObterVinculosDeRegiaoAsync(matricula, cancellationToken);

        // Filial por filial, com as recusas de hoje. Uma recusa recusa a consulta inteira: meia
        // grade sem aviso seria pior que nenhuma (spec).
        var pares = new List<FilialRegiao>(filiais.Count);
        foreach (var codFilial in filiais)
        {
            var resolvida = ResolverRegiao(cadastro, codFilial, filtro.NumRegiao);
            if (resolvida.Falha)
            {
                return Result<FiltroValidado>.Invalido(resolvida.Erro!);
            }

            pares.Add(resolvida.Valor);
        }

        return Result<FiltroValidado>.Ok(new FiltroValidado(pares, fornecedores, busca, classes, codigos, semResultado));
    }

    /// <summary>O filtro já validado: o que a consulta da grade recebe.</summary>
    private sealed record FiltroValidado(
        IReadOnlyList<FilialRegiao> Pares,
        IReadOnlyList<int> Fornecedores,
        string? Busca,
        IReadOnlyList<string>? Classes,
        IReadOnlyList<string>? Codigos,
        bool SemResultado);

    /// <summary>
    /// A região que vale para UMA filial: a do vínculo do comprador (spec 2026-11-25) ou, com uma
    /// filial só, outra ativa do cadastro dele (spec 2026-11-30). O código da filial sai do
    /// vínculo ("07" pedido vira "7", como está na TAB_REG_PR_FILIAL e na PCEST).
    /// </summary>
    internal static Result<FilialRegiao> ResolverRegiao(
        IReadOnlyList<VinculoDeRegiao> cadastro, string codFilial, int? escolhida)
    {
        var daFilial = cadastro.Where(v => MesmaFilial(v.CodFilial, codFilial)).ToList();
        var vinculos = daFilial.Select(v => (int)v.NumRegiao).Distinct().ToList();

        if (vinculos.Count == 0)
        {
            return Result<FilialRegiao>.Invalido(
                $"Você não tem região vinculada na filial {codFilial}. O vínculo é feito na TAB_REG_PR_FILIAL.");
        }

        // Hoje não acontece (conferido em 25/11/2026), mas a tabela não impede. No join da rotina
        // em operação, cada produto viria uma vez por região; aqui, recusar é melhor que duplicar
        // sem ninguém perceber.
        if (vinculos.Count > 1)
        {
            return Result<FilialRegiao>.Invalido(
                $"Mais de uma região vinculada na filial {codFilial} ({string.Join(", ", vinculos.Order())}). " +
                "Corrija o vínculo na TAB_REG_PR_FILIAL.");
        }

        var numRegiao = vinculos[0];
        var codigoDoVinculo = daFilial[0].CodFilial.Trim();

        // ── Outra região escolhida pelo comprador (spec 2026-11-30-simulador-escolher-regiao). ──
        // Vale uma região do cadastro DELE (de qualquer filial) que esteja ativa. A do vínculo da
        // filial vale sempre, mesmo inativa: é a que a tela abre. A tela não é confiável.
        if (escolhida is { } outra && outra != numRegiao)
        {
            if (!cadastro.Any(v => (int)v.NumRegiao == outra && RegiaoAtiva(v.StatusRegiao)))
            {
                return Result<FilialRegiao>.Invalido($"A região {outra} não está ativa no seu cadastro.");
            }

            numRegiao = outra;
        }

        return Result<FilialRegiao>.Ok(new FilialRegiao(codigoDoVinculo, numRegiao));
    }

    /// <summary>Quantos códigos de cada lista o termo pede de uma vez: um carrinho real fica longe disto.</summary>
    internal const int LimiteDePartes = 100;

    /// <summary>
    /// As partes do Termo de Negociação (spec 2026-12-03-pre-compra-carrinho-e-termo, 6.4). As listas
    /// chegam como texto "7,12" e "815,902" (a query string); só dígitos, e ao menos um código no total.
    /// </summary>
    public async Task<Result<PartesDoTermoDto>> ObterPartesDoTermoAsync(
        string? filiais,
        string? fornecedores,
        CancellationToken cancellationToken = default)
    {
        var codFiliais = LerCodigos(filiais);
        var codFornecedores = LerCodigos(fornecedores);
        if (codFiliais is null || codFornecedores is null)
        {
            return Result<PartesDoTermoDto>.Invalido("Os códigos de filial e de fornecedor são números separados por vírgula.");
        }
        if (codFiliais.Count + codFornecedores.Count == 0)
        {
            return Result<PartesDoTermoDto>.Invalido("Informe ao menos uma filial ou um fornecedor.");
        }
        if (codFiliais.Count > LimiteDePartes || codFornecedores.Count > LimiteDePartes)
        {
            return Result<PartesDoTermoDto>.Invalido($"No máximo {LimiteDePartes} filiais e {LimiteDePartes} fornecedores por vez.");
        }

        var (deFiliais, deFornecedores) = await _repositorio.ObterPartesDoTermoAsync(
            codFiliais.Select(c => c.ToString(System.Globalization.CultureInfo.InvariantCulture)).ToList(),
            codFornecedores,
            cancellationToken);

        return Result<PartesDoTermoDto>.Ok(new PartesDoTermoDto(ParaDtos(deFiliais), ParaDtos(deFornecedores)));
    }

    /// <summary>"7, 12,7" → [7, 12]. Nulo ou vazio → lista vazia; algo que não é número → nulo.</summary>
    internal static IReadOnlyList<int>? LerCodigos(string? texto)
    {
        if (string.IsNullOrWhiteSpace(texto)) return [];
        var codigos = new List<int>();
        foreach (var parte in texto.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries))
        {
            if (!parte.All(char.IsAsciiDigit) || !int.TryParse(parte, out var codigo)) return null;
            if (!codigos.Contains(codigo)) codigos.Add(codigo);
        }
        return codigos;
    }

    /// <summary>Texto aparado, vazio vira nulo; uma parte por código, na ordem do número.</summary>
    internal static IReadOnlyList<ParteDto> ParaDtos(IReadOnlyList<ParteDoTermo> partes)
    {
        static string? Limpo(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
        return partes
            .Where(p => !string.IsNullOrWhiteSpace(p.Codigo))
            .GroupBy(p => p.Codigo!.Trim())
            .Select(g => g.First())
            .Select(p => new ParteDto(
                p.Codigo!.Trim(),
                Limpo(p.RazaoSocial),
                Limpo(p.Cnpj),
                Limpo(p.Ie),
                Limpo(p.Endereco),
                Limpo(p.Numero),
                Limpo(p.Bairro),
                Limpo(p.Cep),
                Limpo(p.Cidade),
                Limpo(p.Uf),
                Limpo(p.PrazoPagamento)))
            .OrderBy(p => int.TryParse(p.Codigo, out var n) ? n : int.MaxValue)
            .ThenBy(p => p.Codigo, StringComparer.Ordinal)
            .ToList();
    }

    /// <summary>
    /// As filiais em que o comprador tem região vinculada, e qual. A tela oferece só estas no
    /// filtro (Gabriel, 25/11/2026). Ordem: código como número, como a lista do DRE.
    /// </summary>
    public async Task<Result<IReadOnlyList<VinculoDeRegiaoDto>>> ObterVinculosAsync(
        int matricula,
        CancellationToken cancellationToken = default)
    {
        var vinculos = await _repositorio.ObterVinculosDeRegiaoAsync(matricula, cancellationToken);

        IReadOnlyList<VinculoDeRegiaoDto> dtos = vinculos
            .Select(v => new VinculoDeRegiaoDto(
                v.CodFilial.Trim(),
                (int)v.NumRegiao,
                string.IsNullOrWhiteSpace(v.NomeRegiao) ? null : v.NomeRegiao.Trim(),
                RegiaoAtiva(v.StatusRegiao)))
            .OrderBy(v => int.TryParse(v.CodFilial, out var numero) ? numero : int.MaxValue)
            .ThenBy(v => v.CodFilial, StringComparer.Ordinal)
            .ToList();

        return Result<IReadOnlyList<VinculoDeRegiaoDto>>.Ok(dtos);
    }

    /// <summary>
    /// A filial do pedido vem da lista do DRE (<c>FILIAIS.CODFIL</c>), e a do vínculo vem da
    /// <c>TAB_REG_PR_FILIAL</c>. Nenhuma das duas promete a mesma grafia: <c>"07"</c> contra
    /// <c>"7"</c> passaria por "sem vínculo". Compara como número quando as duas são números — o
    /// mesmo cuidado do <c>normalizarCodigo</c> da tela.
    /// </summary>
    internal static bool MesmaFilial(string a, string b)
    {
        a = a.Trim();
        b = b.Trim();
        return int.TryParse(a, out var na) && int.TryParse(b, out var nb)
            ? na == nb
            : string.Equals(a, b, StringComparison.Ordinal);
    }

    /// <summary>
    /// <c>PCREGIAO.STATUS = 'A'</c>, sem os espaços que um <c>CHAR</c> traz. Nulo (região sem
    /// linha na <c>PCREGIAO</c>) não é ativa.
    /// </summary>
    internal static bool RegiaoAtiva(string? status) => status?.Trim() == "A";

    /// <summary>PRODUTOS por página (com todas as filiais de cada um, desde 01/12/2026). Fixo no
    /// servidor: a tela não escolhe (spec).</summary>
    public const int TamanhoDaPagina = 100;

    /// <summary>Filiais por consulta (spec 2026-12-01-simulador-varias-filiais).</summary>
    private const int LimiteDeFiliais = 10;

    /// <summary>
    /// O teto do Relatório Pré-Compra (plano 2026-12-15): 1000 produtos são 250 folhas. Acima disso
    /// a impressão pede filtro, em vez de rodar o SQL da 9815 por milhares de produtos.
    /// </summary>
    internal const int LimiteDoRelatorio = 1000;

    private const int TamanhoMaximoDaBusca = 60;

    /// <summary>
    /// A busca por lista de códigos pode ser bem mais longa: 500 códigos de até 7 dígitos, com as
    /// vírgulas, cabem com folga.
    /// </summary>
    private const int TamanhoMaximoDaLista = 4000;

    /// <summary>
    /// A busca é uma LISTA de códigos? Tem vírgula e só dígitos, vírgulas e espaços:
    /// <c>49555,49556,66635</c>, <c>49555, 49556</c>, <c>49555,</c>. Devolve os códigos sem
    /// repetição, na ordem digitada, escritos como número (<c>049555</c> vira <c>49555</c>) — ou
    /// <c>null</c> quando a busca não é uma lista. Pedaços vazios (vírgula sobrando) são ignorados.
    /// A tela tem a mesma regra em <c>lerListaDeCodigos</c> (lib/filtroSimulador.ts).
    /// </summary>
    internal static List<string>? LerListaDeCodigos(string? busca)
    {
        if (busca is null || !busca.Contains(',')) return null;

        var pedacos = busca.Split(',').Select(p => p.Trim()).Where(p => p.Length > 0).ToList();
        if (pedacos.Any(p => !p.All(char.IsAsciiDigit))) return null;

        return pedacos
            .Select(p => long.TryParse(p, out var n) ? n.ToString() : p)
            .Distinct()
            .ToList();
    }

    /// <summary>Acima disso, a lista de códigos não cabe com folga num VARCHAR2 de bind.</summary>
    private const int LimiteDeCodigos = 500;

    /// <summary>Fornecedores por consulta (decisão de 24/11/2026). Acima disso, divida a consulta.</summary>
    private const int LimiteDeFornecedores = 50;

    /// <summary>As classes de venda medidas na sp14 (24/11/2026): só A, B e C.</summary>
    private static readonly string[] ClassesDeVenda = ["A", "B", "C"];

    private static ProdutoSimuladoDto ParaDto(ProdutoSimulado p) => new(
        p.CodFilial, p.CodProd, p.Descricao, p.ClasseVenda,
        p.Ncm, p.CodigoTributacao, p.DescricaoTributacao, p.TipoImposto,
        p.VlUltPCompra, p.PercIpi, p.VlIpi, p.PercSt, p.VlSt,
        p.PercIva, p.PercAliqInt, p.PercAliqExt,
        p.PercIcmsEnt, p.PercBaseRedEnt, p.PercIcmCusto, p.VlIcmsEnt,
        p.PerPisEnt, p.VlPisEnt, p.PerCofinsEnt, p.VlCofinsEnt,
        p.PercFreteFobEnt, p.VlFreteFobEnt,
        p.CustoAntesCbs, p.PercCbs, p.BaseCbs, p.VlCbs, p.CustoCalc,
        p.Margem, p.PercIcmsSaid, p.PerPisSaid, p.PerCofinsSaid, p.Indice, p.PrFuturo, p.PrFinal,
        (int)p.Ocorrencia, p.CodFornec, p.Fornecedor, p.CClassTrib, p.Cst, p.ClasseComissao,
        p.SimplesNacional, p.CodFornecPrinc,
        p.QtEstGer, p.QtReserv, p.QtBloqueada, p.EstoqueDisponivel,
        p.QtVendMes, p.QtVendMes1, p.QtVendMes2, p.QtVendMes3,
        p.DiasUteisPassados, p.DiasUteisMes, p.DiasUteisGiro,
        p.ForaLinha?.Trim(), p.MotivoForaLinha?.Trim(),
        p.CustoMedioWinthor, p.CustoMedioTresEntradas, p.EntradasCustoMedio,
        p.QtUnitCx, p.QtTotPal, p.LastroPal, p.AlturaPal,
        p.PrecoRevista, p.PrecoOferta);
}
