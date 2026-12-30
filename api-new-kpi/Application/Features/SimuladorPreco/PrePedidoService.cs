using System.Globalization;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;

namespace Epoca.Kpi.Api.Application.Features.SimuladorPreco;

/// <summary>
/// O pré-pedido da pré-compra (spec docs/superpowers/specs/2026-12-11-simulador-gravar-pre-pedido-design.md).
/// </summary>
public sealed class PrePedidoService
{
    private const int MaxItens = 9999;          // NROITEM NUMBER(4)
    private const decimal MaxQtd = 9_999_999_999m; // QTPEDIDA NUMBER(10,0)
    private const int MaxObs = 3;
    private const int TamanhoObs = 100;
    private const int CasasDaConta = 6;
    private const int ItensNaMensagem = 5;

    private readonly IPrePedidoRepository _repositorio;
    private readonly ISimuladorPrecoRepository _simulador;

    /// <param name="simulador">Os vínculos de região do comprador (D17 da etapa 4): o simulador só consulta filial vinculada.</param>
    public PrePedidoService(IPrePedidoRepository repositorio, ISimuladorPrecoRepository simulador)
    {
        _repositorio = repositorio;
        _simulador = simulador;
    }

    /// <summary>
    /// Confere e grava um pré-pedido (spec 7.2). Cada conferência devolve sem tocar no banco de
    /// escrita; só a última chama <c>GravarAsync</c>.
    /// </summary>
    /// <param name="nome">O nome de quem grava, do JWT: assina o termo de negociação.</param>
    /// <param name="filiaisDoToken">As filiais do JWT: a filial do item é conferida contra elas, nunca contra a requisição.</param>
    /// <param name="podeReduzirMargem">A permissão do JWT (item 17 da rotina 201). Sem ela, margem menor que a da <c>PCTABPR</c> é recusada.</param>
    public async Task<Result<RespostaDaGravacaoDto>> GravarAsync(
        GravarPrePedidoRequest pedido,
        int matricula,
        string nome,
        IReadOnlySet<string> filiaisDoToken,
        bool podeReduzirMargem,
        CancellationToken cancellationToken = default)
    {
        // 2. formato (o passo 1, a chave da base, saiu em 14/12/2026: a gravação está sempre ligada)
        var erroDeFormato = ErroDeFormato(pedido);
        if (erroDeFormato is not null)
        {
            return Result<RespostaDaGravacaoDto>.Invalido(erroDeFormato);
        }

        // 2b. o pré-pedido substituído (etapa 4, spec 7.3): visível, do mesmo fornecedor e sem impedimento.
        // A tela já bloqueia; a API confere de novo. A posição 'L' é conferida sob a trava, no repositório.
        if (pedido.Substitui is long substitui)
        {
            if (substitui <= 0 || !await _repositorio.VisivelAsync(substitui, filiaisDoToken.ToList(), cancellationToken))
            {
                return Result<RespostaDaGravacaoDto>.NaoEncontrado($"Pré-pedido {substitui} não encontrado nas suas filiais.");
            }

            var antigo = await _repositorio.CabecalhoAsync(substitui, cancellationToken);
            // A corrida mais comum (cancelaram ou exportaram o antigo antes de gravar) é 409, como na
            // trava do repositório (spec 7.3; revisão final, Important 4).
            if (antigo is not null && antigo.Posicao.Trim() != "L")
            {
                return Result<RespostaDaGravacaoDto>.Conflito(
                    $"O pré-pedido {substitui} não está mais liberado ({NomeDaPosicao(antigo.Posicao.Trim())}); nada foi gravado.");
            }

            if (antigo is null || antigo.CodFornec != pedido.CodFornec)
            {
                return Result<RespostaDaGravacaoDto>.Invalido($"A alteração só grava o fornecedor do pré-pedido {substitui}.");
            }

            var impedimentos = await ImpedimentosDeAlterarAsync(substitui, matricula, filiaisDoToken.ToList(), cancellationToken);
            if (impedimentos.Count > 0)
            {
                return Result<RespostaDaGravacaoDto>.Invalido(impedimentos[0]);
            }
        }

        var itens = pedido.Itens!.Select(i => i with { CodFilial = i.CodFilial!.Trim() }).ToList();

        // 3. filial (do JWT)
        var foraDoToken = itens.Select(i => i.CodFilial!).Distinct().Where(f => !filiaisDoToken.Contains(f)).ToList();
        if (foraDoToken.Count > 0)
        {
            return Result<RespostaDaGravacaoDto>.Proibido(
                $"Você não tem acesso à filial {string.Join(", ", foraDoToken)}.");
        }

        // 3b. prazos (spec 2026-12-16, seção 6): um plano para cada filial dos itens, e só para elas.
        var prazos = pedido.Prazos!.Select(p => p with { CodFilial = p.CodFilial!.Trim() }).ToList();
        var filiaisDosItens = itens.Select(i => i.CodFilial!).ToHashSet();
        var filiaisDosPrazos = prazos.Select(p => p.CodFilial!).ToHashSet();
        var semPlano = EmOrdemDeFilial(filiaisDosItens.Except(filiaisDosPrazos)).FirstOrDefault();
        if (semPlano is not null)
        {
            return Result<RespostaDaGravacaoDto>.Invalido($"Escolha o plano de pagamento da filial {semPlano}.");
        }
        var semItens = EmOrdemDeFilial(filiaisDosPrazos.Except(filiaisDosItens)).FirstOrDefault();
        if (semItens is not null)
        {
            return Result<RespostaDaGravacaoDto>.Invalido($"A filial {semItens} tem plano de pagamento mas não tem itens.");
        }

        // 4. repetidos (D2)
        var repetidos = itens
            .GroupBy(i => (i.CodProd, i.CodFilial))
            .Where(g => g.Count() > 1)
            .Select(g => new ProdutoFilialDto(g.Key.CodProd, g.Key.CodFilial!))
            .ToList();
        if (repetidos.Count > 0)
        {
            return Result<RespostaDaGravacaoDto>.Ok(new RespostaDaGravacaoDto("repetido", Repetidos: repetidos));
        }

        // 4b. margem (spec 2026-12-22-simulador-trava-da-margem): a tela já trava; a API confere de novo,
        // porque o carrinho fica guardado no navegador e a tabela de preço pode ter subido depois.
        if (!podeReduzirMargem)
        {
            var barrado = await ConferirMargensAsync(itens, matricula, cancellationToken);
            if (barrado is not null)
            {
                return barrado.Value;
            }
        }

        // 5. cadastro: o plano, e cada produto do fornecedor com PCEST na filial
        foreach (var plano in prazos.Select(p => p.CodPlPag).Distinct())
        {
            if (!await _repositorio.PlanoExisteAsync(plano, cancellationToken))
            {
                return Result<RespostaDaGravacaoDto>.Invalido($"Plano de pagamento {plano} não encontrado.");
            }
        }

        var contas = await _repositorio.ContasAsync(
            itens.Select(i => (i.CodProd, i.CodFilial!, i.NetDigitado, i.PercIpi)).ToList(),
            cancellationToken);

        var semCadastro = new List<string>();
        for (var n = 0; n < itens.Count; n++)
        {
            var conta = contas[n];
            if (conta is null)
            {
                semCadastro.Add($"{itens[n].CodProd} sem cadastro na filial {itens[n].CodFilial}");
            }
            else if (conta.CodFornecProduto != pedido.CodFornec)
            {
                semCadastro.Add($"{itens[n].CodProd} não é do fornecedor {pedido.CodFornec}");
            }
        }
        if (semCadastro.Count > 0)
        {
            return Result<RespostaDaGravacaoDto>.Invalido($"Produto fora do pré-pedido: {string.Join("; ", semCadastro)}.");
        }

        // 6. conta (D12): os quatro campos, 6 casas, sem tolerância
        var diferencas = new List<DiferencaDoItemDto>();
        for (var n = 0; n < itens.Count; n++)
        {
            var item = itens[n];
            var conta = contas[n]!;
            var esperado = item.Esperado!;
            Comparar(diferencas, item, "custo", esperado.Custo, conta.Custo);
            Comparar(diferencas, item, "net", esperado.Net, conta.Net);
            Comparar(diferencas, item, "stEntrada", esperado.StEntrada, conta.StEntrada);
            Comparar(diferencas, item, "vlIpi", esperado.VlIpi, conta.VlIpi);
        }
        if (diferencas.Count > 0)
        {
            return Result<RespostaDaGravacaoDto>.Ok(new RespostaDaGravacaoDto("mudou", Diferencas: diferencas));
        }

        // 7. termos (spec 2026-12-29, seção 7): cada item em um termo, com os números que acabaram de ser conferidos.
        var erroDosTermos = TermoGravado.ErroDeConferencia(pedido.Termos!, itens, contas);
        if (erroDosTermos is not null)
        {
            return Result<RespostaDaGravacaoDto>.Invalido(erroDosTermos);
        }

        // As partes vêm do cadastro, e não da tela (T8): ficam como estavam na hora de gravar.
        var (deFiliais, deFornecedores) = await _simulador.ObterPartesDoTermoAsync(
            EmOrdemDeFilial(filiaisDosItens).ToList(), [pedido.CodFornec], cancellationToken);
        var termos = TermoGravado.Montar(
            pedido.Termos!,
            new PartesDoTermoDto(SimuladorPrecoService.ParaDtos(deFiliais), SimuladorPrecoService.ParaDtos(deFornecedores)),
            pedido.CodFornec,
            nome);

        // Grava: NROITEM de 1 a n na ordem filial e produto (spec 7.2).
        var ordenados = itens
            .Select((item, n) => (item, conta: contas[n]!))
            .OrderBy(x => int.TryParse(x.item.CodFilial, out var f) ? f : int.MaxValue)
            .ThenBy(x => x.item.CodFilial, StringComparer.Ordinal)
            .ThenBy(x => x.item.CodProd)
            .ToList();

        var novos = ordenados.Select((x, n) =>
        {
            // PRCOMPRA = custo com ST + IPI: o VLULTPCOMPRA tem ST e não tem IPI (spec 7.3, sp48).
            var prCompra = x.conta.Custo + x.conta.VlIpi;
            return new ItemPrePedidoNovo(
                NroItem: n + 1,
                CodProd: x.item.CodProd,
                CodFilial: x.item.CodFilial!,
                QtPedida: x.item.Qtd,
                PrCompra: prCompra,
                PrNet: x.conta.Net,
                PrFinal: prCompra, // D16: PrFinal = prCompra
                VlSt: x.conta.Vlst4,
                VlIpi: Arredondar(x.conta.VlIpi, 4),
                PercIva: x.conta.PercIva,
                PercAliqInt: x.conta.PercAliqInt,
                PercAliqExt: x.conta.PercAliqExt);
        }).ToList();

        var obs = (pedido.Obs ?? []).Select(o => string.IsNullOrWhiteSpace(o) ? null : o.Trim()).ToList();
        var cabecalho = new CabecalhoPrePedidoNovo(
            pedido.CodFornec,
            PlanoDoCabecalho(prazos),
            matricula,
            obs.ElementAtOrDefault(0),
            obs.ElementAtOrDefault(1),
            obs.ElementAtOrDefault(2),
            pedido.Substitui);

        // P4: sempre uma linha por filial, na ordem das filiais.
        var prazosNovos = prazos
            .OrderBy(p => int.TryParse(p.CodFilial, out var f) ? f : int.MaxValue)
            .ThenBy(p => p.CodFilial, StringComparer.Ordinal)
            .Select(p => new PrazoPrePedidoNovo(p.CodFilial!, p.CodPlPag))
            .ToList();

        var gravado = await _repositorio.GravarAsync(cabecalho, novos, prazosNovos, termos, cancellationToken);
        if (gravado is null)
        {
            return Result<RespostaDaGravacaoDto>.Conflito(
                "O banco estava ocupado com outra gravação de pré-pedido. Nada foi gravado; tente de novo.");
        }

        if (gravado.Tipo == ResultadoDaGravacao.SubstituidoMudou)
        {
            return Result<RespostaDaGravacaoDto>.Conflito(
                $"O pré-pedido {pedido.Substitui} não está mais liberado ({NomeDaPosicao(gravado.PosicaoDoSubstituido ?? string.Empty)}); nada foi gravado.");
        }

        return Result<RespostaDaGravacaoDto>.Ok(new RespostaDaGravacaoDto(
            "gravado", gravado.CodPrePedido, gravado.Posicao, Substituido: pedido.Substitui));
    }

    /// <summary>
    /// A trava da margem para quem não tem a permissão: nenhum item abaixo da margem da <c>PCTABPR</c> do
    /// produto na região dele. Nulo = pode seguir. Produto sem linha na região tem piso zero, como o
    /// <c>NVL</c> da grade.
    /// <para>A região passa pela MESMA regra da consulta (<see cref="SimuladorPrecoService.ResolverRegiao"/>):
    /// sem isso, bastaria mandar uma região de margem menor.</para>
    /// </summary>
    private async Task<Result<RespostaDaGravacaoDto>?> ConferirMargensAsync(
        IReadOnlyList<ItemDoPrePedidoDto> itens, int matricula, CancellationToken cancellationToken)
    {
        var comMargem = itens.Where(i => i.Margem is not null).ToList();
        var abaixo = new List<string>();

        if (comMargem.Count > 0)
        {
            var cadastro = await _simulador.ObterVinculosDeRegiaoAsync(matricula, cancellationToken);
            var chaves = new List<(int CodProd, int NumRegiao)>(comMargem.Count);
            foreach (var item in comMargem)
            {
                var regiao = SimuladorPrecoService.ResolverRegiao(cadastro, item.CodFilial!, item.NumRegiao);
                if (regiao.Falha)
                {
                    return Result<RespostaDaGravacaoDto>.Invalido(regiao.Erro!);
                }

                chaves.Add((item.CodProd, regiao.Valor!.NumRegiao));
            }

            var pisos = await _repositorio.MargensDaTabelaAsync(chaves, cancellationToken);
            for (var n = 0; n < comMargem.Count; n++)
            {
                // Com as 6 casas da conta: o navegador corta o número depois da 17ª casa, e a margem que
                // ninguém mexeu não pode ser recusada por isso.
                var margem = Arredondar(comMargem[n].Margem!.Value, CasasDaConta);
                var piso = Arredondar(pisos[n] ?? 0, CasasDaConta);
                if (margem < piso)
                {
                    abaixo.Add($"produto {comMargem[n].CodProd} na filial {comMargem[n].CodFilial} com {Percentual(margem)} (mínimo {Percentual(piso)})");
                }
            }
        }

        var antigos = itens.Where(i => i.Margem is null).Select(i => $"produto {i.CodProd} na filial {i.CodFilial}").ToList();

        var partes = new List<string>();
        if (abaixo.Count > 0)
        {
            partes.Add($"Margem abaixo da tabela de preço: {Resumir(abaixo)}. Para reduzir, peça o item 17 da rotina 201.");
        }
        if (antigos.Count > 0)
        {
            partes.Add($"Entrou no carrinho antes da trava da margem: {Resumir(antigos)}. Adicione de novo pela grade.");
        }

        return partes.Count == 0 ? null : Result<RespostaDaGravacaoDto>.Proibido(string.Join(" ", partes));
    }

    /// <summary>Os primeiros da lista e quantos ficaram de fora: a mensagem cabe no quadro.</summary>
    private static string Resumir(List<string> textos) =>
        string.Join("; ", textos.Take(ItensNaMensagem))
        + (textos.Count > ItensNaMensagem ? $" e mais {textos.Count - ItensNaMensagem}" : string.Empty);

    /// <summary>"17,5%": vírgula, sem zeros à direita.</summary>
    private static string Percentual(decimal valor) =>
        valor.ToString("0.######", CultureInfo.InvariantCulture).Replace('.', ',') + "%";

    /// <summary>As filiais em ordem numérica ("7" antes de "27"); as não numéricas no fim, em ordem de texto.</summary>
    private static IEnumerable<string> EmOrdemDeFilial(IEnumerable<string> filiais) =>
        filiais.OrderBy(f => int.TryParse(f, out var n) ? n : int.MaxValue).ThenBy(f => f, StringComparer.Ordinal);

    /// <summary>
    /// O plano do cabeçalho (P3): o da menor filial, em ordem numérica (<c>"7"</c> antes de <c>"27"</c>).
    /// O cabeçalho existe para a 9815 e o job <c>ATUALIZA_VENC_PED_COMPRA</c>; o plano de cada filial
    /// está na <c>TAB_PRE_PEDIDO_PRAZO</c>.
    /// </summary>
    private static int PlanoDoCabecalho(IReadOnlyList<PrazoDaFilialDto> prazos) =>
        prazos
            .OrderBy(p => int.TryParse(p.CodFilial, out var n) ? n : int.MaxValue)
            .ThenBy(p => p.CodFilial, StringComparer.Ordinal)
            .First()
            .CodPlPag;

    private static string? ErroDeFormato(GravarPrePedidoRequest pedido)
    {
        if (pedido.CodFornec <= 0) return "Informe o fornecedor.";
        if (pedido.Prazos is null || pedido.Prazos.Count == 0) return "Escolha o plano de pagamento.";
        var filiaisComPlano = new HashSet<string>(StringComparer.Ordinal);
        foreach (var p in pedido.Prazos)
        {
            var filial = p?.CodFilial?.Trim();
            if (p is null || string.IsNullOrEmpty(filial) || filial.Length > 3) return "Plano de pagamento com filial inválida.";
            if (p.CodPlPag <= 0) return $"Escolha o plano de pagamento da filial {filial}.";
            if (!filiaisComPlano.Add(filial)) return $"A filial {filial} tem mais de um plano de pagamento.";
        }
        if (pedido.Itens is null || pedido.Itens.Count == 0) return "O pré-pedido não tem itens.";
        if (pedido.Itens.Count > MaxItens) return $"O pré-pedido aceita até {MaxItens} itens.";
        if (pedido.Obs is { Count: > MaxObs }) return $"São no máximo {MaxObs} observações.";
        if (pedido.Obs?.Any(o => (o?.Trim().Length ?? 0) > TamanhoObs) == true)
        {
            return $"Cada observação tem até {TamanhoObs} caracteres.";
        }

        foreach (var i in pedido.Itens)
        {
            if (i is null || i.Esperado is null) return "Item sem os valores do carrinho.";
            if (i.CodProd <= 0) return "Item sem produto.";
            var filial = i.CodFilial?.Trim();
            if (string.IsNullOrEmpty(filial) || filial.Length > 3) return $"Produto {i.CodProd}: filial inválida.";
            if (i.Qtd <= 0 || i.Qtd != decimal.Truncate(i.Qtd) || i.Qtd > MaxQtd)
            {
                return $"Produto {i.CodProd}, filial {filial}: a quantidade tem de ser inteira e maior que zero.";
            }
            if (i.PercIpi < 0 || i.PercIpi > 100) return $"Produto {i.CodProd}, filial {filial}: IPI entre 0 e 100%.";
            if (i.NetDigitado is <= 0) return $"Produto {i.CodProd}, filial {filial}: o NET digitado tem de ser maior que zero.";
        }

        return TermoGravado.ErroDeFormato(pedido.Termos);
    }

    private static void Comparar(List<DiferencaDoItemDto> diferencas, ItemDoPrePedidoDto item, string campo, decimal carrinho, decimal hoje)
    {
        var c = Arredondar(carrinho, CasasDaConta);
        var h = Arredondar(hoje, CasasDaConta);
        if (c != h) diferencas.Add(new DiferencaDoItemDto(item.CodProd, item.CodFilial!, campo, c, h));
    }

    /// <summary>Como o <c>ROUND</c> do Oracle (metade para longe do zero), não o arredondamento bancário do .NET.</summary>
    private static decimal Arredondar(decimal valor, int casas) => Math.Round(valor, casas, MidpointRounding.AwayFromZero);

    /// <summary>A lista mostra 50 pré-pedidos por página (spec 6).</summary>
    public const int TamanhoDaPagina = 50;

    /// <summary>
    /// Uma página da lista da 9815 (etapa 3, spec 7.1), só das filiais do JWT. O número filtra junto com
    /// o período (D18).
    /// </summary>
    public async Task<Result<PagedResult<LinhaDaListaDto>>> ListaAsync(
        DateOnly? de,
        DateOnly? ate,
        long? numero,
        int pagina,
        IReadOnlyList<string> filiaisDoToken,
        CancellationToken cancellationToken = default)
    {
        if (de is null || ate is null)
        {
            return Result<PagedResult<LinhaDaListaDto>>.Invalido("Informe o período de emissão.");
        }

        if (de > ate)
        {
            return Result<PagedResult<LinhaDaListaDto>>.Invalido("A data inicial é depois da final.");
        }

        if (pagina < 1)
        {
            return Result<PagedResult<LinhaDaListaDto>>.Invalido("Página inválida.");
        }

        if (numero is <= 0)
        {
            return Result<PagedResult<LinhaDaListaDto>>.Invalido("Número de pré-pedido inválido.");
        }

        var (linhas, total) = await _repositorio.ListaAsync(
            de.Value, ate.Value, numero, filiaisDoToken, pagina, TamanhoDaPagina, cancellationToken);

        // Prazo por filial (spec 2026-12-16): uma consulta para a página inteira.
        var prazos = (await _repositorio.PrazosAsync(linhas.Select(l => l.CodPrePedido).ToList(), cancellationToken))
            .ToLookup(p => p.CodPrePedido);

        return Result<PagedResult<LinhaDaListaDto>>.Ok(new PagedResult<LinhaDaListaDto>
        {
            Itens = linhas.Select(l => ParaDto(l, PrazosLidos(prazos[l.CodPrePedido]))).ToList(),
            Pagina = pagina,
            TamanhoPagina = TamanhoDaPagina,
            TotalItens = total,
        });
    }

    // ── Etapa 4: alterar e cancelar (spec docs/superpowers/specs/2026-12-14-simulador-alterar-cancelar-pre-pedido-design.md) ──

    /// <summary>`MOTIVOPOS` é VARCHAR2(200) (sp60).</summary>
    private const int TamanhoDoMotivo = 200;

    private static readonly Dictionary<string, string> NomesDasPosicoes = new()
    {
        ["L"] = "liberado", ["E"] = "exportado", ["C"] = "cancelado", ["D"] = "em digitação", ["A"] = "em análise",
    };

    /// <summary>O nome da posição em minúsculas, como a tela mostra; letra desconhecida volta ela mesma.</summary>
    private static string NomeDaPosicao(string posicao) =>
        NomesDasPosicoes.TryGetValue(posicao.Trim(), out var nome) ? nome : posicao.Trim();

    /// <summary>
    /// Um pré-pedido pelo número, sem filtro de período (spec 7.1): 404 se não tem item numa filial do JWT.
    /// </summary>
    public async Task<Result<PrePedidoCompletoDto>> ObterAsync(
        long numero,
        int matricula,
        IReadOnlyList<string> filiaisDoToken,
        CancellationToken cancellationToken = default)
    {
        var naoEncontrado = $"Pré-pedido {numero} não encontrado nas suas filiais.";
        if (numero <= 0 || !await _repositorio.VisivelAsync(numero, filiaisDoToken, cancellationToken))
        {
            return Result<PrePedidoCompletoDto>.NaoEncontrado(naoEncontrado);
        }

        var cab = await _repositorio.CabecalhoAsync(numero, cancellationToken);
        if (cab is null)
        {
            return Result<PrePedidoCompletoDto>.NaoEncontrado(naoEncontrado);
        }

        var itens = await ItensAsync(numero, filiaisDoToken, cancellationToken);
        var impedimentos = await ImpedimentosDeAlterarAsync(numero, matricula, filiaisDoToken, cancellationToken);
        var prazos = await _repositorio.PrazosAsync([numero], cancellationToken);
        var termos = await _repositorio.TermosAsync(numero, cancellationToken);

        return Result<PrePedidoCompletoDto>.Ok(new PrePedidoCompletoDto(
            cab.CodPrePedido,
            cab.Posicao.Trim(),
            cab.CodFornec,
            cab.Fornecedor?.Trim() ?? string.Empty,
            cab.CodPlPag,
            [cab.Obs1 ?? string.Empty, cab.Obs2 ?? string.Empty, cab.Obs3 ?? string.Empty],
            itens.Valor ?? [],
            impedimentos,
            PrazosLidos(prazos),
            TermoGravado.ParaAlterar(termos)));
    }

    /// <summary>
    /// Por que o pré-pedido não pode ser alterado (vazio = pode): a posição (D6), filial dos itens fora
    /// do JWT ou sem região vinculada no simulador (D17), e valores que a web não grava ou produto
    /// repetido (D18). Usada pelo GET e, de novo, pela gravação com <c>substitui</c>.
    /// </summary>
    public async Task<IReadOnlyList<string>> ImpedimentosDeAlterarAsync(
        long numero,
        int matricula,
        IReadOnlyList<string> filiaisDoToken,
        CancellationToken cancellationToken = default)
    {
        var motivos = new List<string>();

        var cab = await _repositorio.CabecalhoAsync(numero, cancellationToken);
        if (cab is null)
        {
            motivos.Add($"Pré-pedido {numero} não encontrado.");
            return motivos;
        }

        var posicao = cab.Posicao.Trim();
        if (posicao == "E")
        {
            motivos.Add("Exportado: edite na 220");
        }
        else if (posicao != "L")
        {
            motivos.Add($"Só pré-pedido liberado é alterado; este está {NomeDaPosicao(posicao)}.");
        }

        // D17: filial que o usuário não acessa (JWT) ou em que não tem região vinculada (o simulador não a consulta).
        var doToken = filiaisDoToken.Select(f => f.Trim()).ToHashSet();
        var vinculadas = (await _simulador.ObterVinculosDeRegiaoAsync(matricula, cancellationToken))
            .Select(v => v.CodFilial.Trim())
            .ToHashSet();
        foreach (var filial in (await _repositorio.FiliaisDosItensAsync(numero, cancellationToken))
                     .Select(f => f.Trim())
                     .OrderBy(f => int.TryParse(f, out var n) ? n : int.MaxValue))
        {
            if (!doToken.Contains(filial) || !vinculadas.Contains(filial))
            {
                motivos.Add($"Tem itens na filial {filial}, que você não acessa. Quem acessa todas as filiais pode alterar; ou cancele e grave de novo.");
            }
        }

        // D18: o que a web não grava, e o produto repetido na filial.
        var itens = await _repositorio.ImpedimentosAsync(numero, cancellationToken);
        if (itens.ComExtras > 0)
        {
            motivos.Add("Tem bonificação, frete ou despesas gravados pela 9815; cancele e grave de novo.");
        }

        foreach (var par in (itens.Repetidos ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries))
        {
            var partes = par.Split('/');
            if (partes.Length == 2)
            {
                motivos.Add($"Tem o produto {partes[0].Trim()} repetido na filial {partes[1].Trim()}; cancele e grave de novo.");
            }
        }

        return motivos;
    }

    /// <summary>
    /// Cancela o pré-pedido (spec 7.2). Ordem: o motivo (400), visível nas filiais
    /// do JWT (404); depois o repositório, que trava e confere a posição (409 se mudou).
    /// </summary>
    public async Task<Result<RespostaDoCancelamentoDto>> CancelarAsync(
        long numero,
        string? motivo,
        int matricula,
        IReadOnlyList<string> filiaisDoToken,
        CancellationToken cancellationToken = default)
    {
        var texto = (motivo ?? string.Empty).Trim();
        if (texto.Length == 0)
        {
            return Result<RespostaDoCancelamentoDto>.Invalido("Escreva o motivo do cancelamento.");
        }

        if (texto.Length > TamanhoDoMotivo)
        {
            return Result<RespostaDoCancelamentoDto>.Invalido($"O motivo tem até {TamanhoDoMotivo} caracteres.");
        }

        if (numero <= 0 || !await _repositorio.VisivelAsync(numero, filiaisDoToken, cancellationToken))
        {
            return Result<RespostaDoCancelamentoDto>.NaoEncontrado($"Pré-pedido {numero} não encontrado nas suas filiais.");
        }

        var r = await _repositorio.CancelarAsync(numero, matricula, texto, cancellationToken);
        if (r is null)
        {
            return Result<RespostaDoCancelamentoDto>.Conflito("O banco estava ocupado. Nada foi cancelado; tente de novo.");
        }

        if (r.Tipo == ResultadoDoCancelamento.MudouDePosicao)
        {
            return Result<RespostaDoCancelamentoDto>.Conflito(
                $"O pré-pedido {numero} mudou de posição ({NomeDaPosicao(r.Posicao ?? string.Empty)}); nada foi cancelado.");
        }

        return Result<RespostaDoCancelamentoDto>.Ok(new RespostaDoCancelamentoDto(numero, "C"));
    }

    /// <summary>Os itens do pré-pedido, se ele tiver item numa filial do JWT; senão 404, sem dizer que existe.</summary>
    public async Task<Result<IReadOnlyList<ItemDaListaDto>>> ItensAsync(
        long numero,
        IReadOnlyList<string> filiaisDoToken,
        CancellationToken cancellationToken = default)
    {
        if (numero <= 0 || !await _repositorio.VisivelAsync(numero, filiaisDoToken, cancellationToken))
        {
            return Result<IReadOnlyList<ItemDaListaDto>>.NaoEncontrado($"Pré-pedido {numero} não encontrado nas suas filiais.");
        }

        var itens = await _repositorio.ItensAsync(numero, cancellationToken);

        return Result<IReadOnlyList<ItemDaListaDto>>.Ok(itens
            .Select(i => new ItemDaListaDto(
                i.CodFilial.Trim(), i.CodProd, i.Descricao?.Trim(),
                i.PrCompra, i.PrNet, i.VlSt, i.PercIva, i.PercAliqInt, i.PercAliqExt,
                i.QtPedida, i.VlIpi, i.PrFinal))
            .ToList());
    }

    /// <summary>
    /// Exporta o pré-pedido para o WinThor (etapa 3, spec 7.3). Conferências antes da transação, nesta
    /// ordem: o pré-pedido visível nas filiais do JWT (404); depois o repositório.
    /// </summary>
    public async Task<Result<RespostaDaExportacaoDto>> ExportarAsync(
        long numero,
        int matricula,
        IReadOnlyList<string> filiaisDoToken,
        CancellationToken cancellationToken = default)
    {
        if (numero <= 0 || !await _repositorio.VisivelAsync(numero, filiaisDoToken, cancellationToken))
        {
            return Result<RespostaDaExportacaoDto>.NaoEncontrado($"Pré-pedido {numero} não encontrado nas suas filiais.");
        }

        var r = await _repositorio.ExportarAsync(numero, matricula, cancellationToken);
        if (r is null)
        {
            return Result<RespostaDaExportacaoDto>.Conflito(
                "O banco estava ocupado com outra exportação. Nada foi exportado; tente de novo.");
        }

        return r.Tipo switch
        {
            ResultadoDaExportacao.Exportado or ResultadoDaExportacao.JaTemSugestao =>
                Result<RespostaDaExportacaoDto>.Ok(new RespostaDaExportacaoDto(
                    r.Tipo,
                    Sugestoes: (r.Sugestoes ?? []).Select(s => new SugestaoDto(s.CodFilial.Trim(), s.NumSugestao)).ToList())),
            ResultadoDaExportacao.NaoLiberado =>
                Result<RespostaDaExportacaoDto>.Ok(new RespostaDaExportacaoDto(r.Tipo, Posicao: r.Posicao)),
            ResultadoDaExportacao.SemCadastro =>
                Result<RespostaDaExportacaoDto>.Invalido(
                    $"Produto sem cadastro na PCPRODUT: {string.Join(", ", r.ProdutosSemCadastro ?? [])}. Nada foi exportado."),
            ResultadoDaExportacao.ItemRepetido =>
                Result<RespostaDaExportacaoDto>.Invalido(
                    "O pré-pedido tem o mesmo produto, com o mesmo preço, duas vezes na mesma filial; o WinThor não aceita. Nada foi exportado."),
            _ => Result<RespostaDaExportacaoDto>.NaoEncontrado($"Pré-pedido {numero} não encontrado."),
        };
    }

    /// <summary>
    /// A folha do pré-pedido (spec 2026-12-17-simulador-imprimir-pre-pedido), se ele tiver item numa filial
    /// do JWT; senão 404, sem dizer que existe (como o <see cref="ItensAsync"/>). Só leitura.
    /// </summary>
    public async Task<Result<ImpressaoDoPrePedidoDto>> ImpressaoAsync(
        long numero,
        IReadOnlyList<string> filiaisDoToken,
        CancellationToken cancellationToken = default)
    {
        if (numero <= 0 || !await _repositorio.VisivelAsync(numero, filiaisDoToken, cancellationToken))
        {
            return Result<ImpressaoDoPrePedidoDto>.NaoEncontrado($"Pré-pedido {numero} não encontrado nas suas filiais.");
        }

        var dados = await _repositorio.ImpressaoAsync(numero, cancellationToken);
        if (dados is null)
        {
            return Result<ImpressaoDoPrePedidoDto>.NaoEncontrado($"Pré-pedido {numero} não encontrado nas suas filiais.");
        }

        var prazos = await _repositorio.PrazosAsync([numero], cancellationToken);
        var c = dados.Cabecalho;

        // O "Fornecedor:" do cabeçalho, como o CASE do tracer: <VARIOS> com mais de um fornecedor nos produtos
        // (o COUNT(DISTINCT) do Oracle ignora o nulo: produto sem cadastro não conta como outro fornecedor).
        var fornecedores = dados.Itens.Where(i => i.CodFornec is not null).Select(i => i.CodFornec).Distinct().ToList();
        var primeiro = dados.Itens.FirstOrDefault(i => i.CodFornec is not null);
        var fornecedorDoCabecalho = fornecedores.Count > 1
            ? "<VARIOS>"
            : primeiro is null || primeiro.CodFornec is null
                ? string.Empty
                : $"{primeiro.CodFornec}-{primeiro.Fornecedor?.Trim()}";

        return Result<ImpressaoDoPrePedidoDto>.Ok(new ImpressaoDoPrePedidoDto(
            c.CodPrePedido,
            c.Posicao.Trim(),
            c.DtLanc,
            c.CodComprador is null ? string.Empty : $"{c.CodComprador} - {c.NomeComprador?.Trim()}",
            fornecedorDoCabecalho,
            string.IsNullOrWhiteSpace(c.DescricaoDoPlano) ? string.Empty : $"{c.DescricaoDoPlano.Trim()} dias",
            new[] { c.Obs1, c.Obs2, c.Obs3, c.Obs4 }
                .Where(o => !string.IsNullOrWhiteSpace(o))
                .Select(o => o!.Trim())
                .ToList(),
            PrazosLidos(prazos),
            dados.Itens
                .Select(i => new ItemDaImpressaoDto(
                    i.NroItem, i.CodProd, i.Descricao?.Trim(), i.CodFilial.Trim(), i.RazaoFilial?.Trim(), i.CnpjFilial?.Trim(),
                    i.CodFornec, i.Fornecedor?.Trim(), i.QtPedida, i.PrNet, i.PrCompra, i.PesoBruto, i.Volume,
                    i.BnfDin, i.BnfMerc, i.PrFinal, i.QtUnitCx, i.CodFab?.Trim(), i.CodBarras))
                .ToList(),
            dados.Contatos
                .Select(k => new ContatoDaFilialDto(
                    k.CodFilial.Trim(), k.Fantasia?.Trim(), k.Contato?.Trim(), k.EmailAgendamento?.Trim(), k.EmailXml?.Trim()))
                .ToList()));
    }

    /// <summary>
    /// Os termos de negociação do pré-pedido para imprimir (spec 2026-12-29, seção 9), com a mesma conferência de filial da
    /// folha. Sem registro, ou com os itens mudados na 9815 (T13), volta só o motivo. Só leitura.
    /// </summary>
    public async Task<Result<TermosDoPrePedidoDto>> TermosAsync(
        long numero,
        IReadOnlyList<string> filiaisDoToken,
        CancellationToken cancellationToken = default)
    {
        var naoEncontrado = $"Pré-pedido {numero} não encontrado nas suas filiais.";
        if (numero <= 0 || !await _repositorio.VisivelAsync(numero, filiaisDoToken, cancellationToken))
        {
            return Result<TermosDoPrePedidoDto>.NaoEncontrado(naoEncontrado);
        }

        var cab = await _repositorio.CabecalhoAsync(numero, cancellationToken);
        if (cab is null)
        {
            return Result<TermosDoPrePedidoDto>.NaoEncontrado(naoEncontrado);
        }

        var termos = TermoGravado.ParaImprimir(await _repositorio.TermosAsync(numero, cancellationToken));
        var motivo = termos.Count == 0
            ? "Sem termo gravado: pré-pedido da 9815 ou de antes desta função."
            : TermoGravado.AindaValem(termos, await _repositorio.ItensAsync(numero, cancellationToken))
                ? null
                : "Os itens mudaram na 9815 depois que o termo foi gravado.";

        return Result<TermosDoPrePedidoDto>.Ok(new TermosDoPrePedidoDto(
            cab.CodPrePedido, cab.Posicao.Trim(), cab.DtLanc, motivo, motivo is null ? termos : []));
    }

    /// <summary>Os prazos lidos, na ordem da consulta; a descrição como a <c>Prazo</c> da lista ("… dias").</summary>
    private static IReadOnlyList<PrazoDaFilialLidoDto> PrazosLidos(IEnumerable<PrazoDoPrePedido> prazos) =>
        prazos
            .Select(p => new PrazoDaFilialLidoDto(
                p.CodFilial.Trim(),
                p.CodPlPag,
                string.IsNullOrWhiteSpace(p.Descricao) ? string.Empty : $"{p.Descricao.Trim()} dias"))
            .ToList();

    private static LinhaDaListaDto ParaDto(LinhaDaListaPrePedido l, IReadOnlyList<PrazoDaFilialLidoDto> prazos) => new(
        l.CodPrePedido,
        l.Posicao.Trim(),
        string.IsNullOrWhiteSpace(l.MotivoPos) ? null : l.MotivoPos.Trim(),
        l.CodComprador,
        l.Comprador?.Trim() ?? string.Empty,
        l.CodFornec,
        l.Fornecedor?.Trim() ?? string.Empty,
        l.CodPlPag,
        l.DescPrazo?.Trim() ?? string.Empty,
        l.Total ?? 0m,
        new FuncionarioEDataDto(l.CodFuncLanc, l.FuncLanc?.Trim(), l.DtLanc),
        Evento(l.CodFuncExp, l.FuncExp, l.DtExp),
        Evento(l.CodFuncCancela, l.FuncCan, l.DtCancela),
        Evento(l.CodFuncLibera, l.FuncLibera, l.DtLibera),
        new[] { l.Obs1, l.Obs2, l.Obs3, l.Obs4 }
            .Where(o => !string.IsNullOrWhiteSpace(o))
            .Select(o => o!.Trim())
            .ToList(),
        prazos);

    private static FuncionarioEDataDto? Evento(int? matricula, string? nome, DateTime? data) =>
        data is null ? null : new FuncionarioEDataDto(matricula, nome?.Trim(), data.Value);

    /// <summary>Os planos de pagamento e o plano padrão do fornecedor (D5).</summary>
    public async Task<Result<PlanosDePagamentoDto>> PlanosDePagamentoAsync(
        int codFornec,
        CancellationToken cancellationToken = default)
    {
        if (codFornec <= 0)
        {
            return Result<PlanosDePagamentoDto>.Invalido("Informe o fornecedor.");
        }

        var (existe, codParcela) = await _repositorio.PlanoDoFornecedorAsync(codFornec, cancellationToken);
        if (!existe)
        {
            return Result<PlanosDePagamentoDto>.NaoEncontrado($"Fornecedor {codFornec} não encontrado.");
        }

        var planos = await _repositorio.PlanosDePagamentoAsync(cancellationToken);

        return Result<PlanosDePagamentoDto>.Ok(new PlanosDePagamentoDto(
            planos.Select(p => new PlanoDto(p.Codigo, p.Descricao)).ToList(),
            codParcela));
    }
}
