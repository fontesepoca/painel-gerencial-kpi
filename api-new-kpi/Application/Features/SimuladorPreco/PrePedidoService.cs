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

    private readonly IPrePedidoRepository _repositorio;

    public PrePedidoService(IPrePedidoRepository repositorio) => _repositorio = repositorio;

    /// <summary>
    /// Confere e grava um pré-pedido (spec 7.2). Cada conferência devolve sem tocar no banco de
    /// escrita; só a última chama <c>GravarAsync</c>.
    /// </summary>
    /// <param name="baseGrava">A chave <c>GravaPrePedido</c> da base da sessão (D17).</param>
    /// <param name="filiaisDoToken">As filiais do JWT: a filial do item é conferida contra elas, nunca contra a requisição.</param>
    public async Task<Result<RespostaDaGravacaoDto>> GravarAsync(
        GravarPrePedidoRequest pedido,
        int matricula,
        IReadOnlySet<string> filiaisDoToken,
        bool baseGrava,
        CancellationToken cancellationToken = default)
    {
        // 1. chave da base
        if (!baseGrava)
        {
            return Result<RespostaDaGravacaoDto>.Proibido("A gravação do pré-pedido está desligada nesta base.");
        }

        // 2. formato
        var erroDeFormato = ErroDeFormato(pedido);
        if (erroDeFormato is not null)
        {
            return Result<RespostaDaGravacaoDto>.Invalido(erroDeFormato);
        }

        var itens = pedido.Itens!.Select(i => i with { CodFilial = i.CodFilial!.Trim() }).ToList();

        // 3. filial (do JWT)
        var foraDoToken = itens.Select(i => i.CodFilial!).Distinct().Where(f => !filiaisDoToken.Contains(f)).ToList();
        if (foraDoToken.Count > 0)
        {
            return Result<RespostaDaGravacaoDto>.Proibido(
                $"Você não tem acesso à filial {string.Join(", ", foraDoToken)}.");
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

        // 5. cadastro: o plano, e cada produto do fornecedor com PCEST na filial
        if (!await _repositorio.PlanoExisteAsync(pedido.CodPlPag, cancellationToken))
        {
            return Result<RespostaDaGravacaoDto>.Invalido($"Plano de pagamento {pedido.CodPlPag} não encontrado.");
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
            pedido.CodPlPag,
            matricula,
            obs.ElementAtOrDefault(0),
            obs.ElementAtOrDefault(1),
            obs.ElementAtOrDefault(2));

        var gravado = await _repositorio.GravarAsync(cabecalho, novos, cancellationToken);
        if (gravado is null)
        {
            return Result<RespostaDaGravacaoDto>.Conflito(
                "O banco estava ocupado com outra gravação de pré-pedido. Nada foi gravado; tente de novo.");
        }

        var (codPrePedido, posicao) = gravado.Value;
        return Result<RespostaDaGravacaoDto>.Ok(new RespostaDaGravacaoDto("gravado", codPrePedido, posicao));
    }

    private static string? ErroDeFormato(GravarPrePedidoRequest pedido)
    {
        if (pedido.CodFornec <= 0) return "Informe o fornecedor.";
        if (pedido.CodPlPag <= 0) return "Escolha o plano de pagamento.";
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

        return null;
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

        return Result<PagedResult<LinhaDaListaDto>>.Ok(new PagedResult<LinhaDaListaDto>
        {
            Itens = linhas.Select(ParaDto).ToList(),
            Pagina = pagina,
            TamanhoPagina = TamanhoDaPagina,
            TotalItens = total,
        });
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
    /// ordem: a chave da base (403), o pré-pedido visível nas filiais do JWT (404); depois o repositório.
    /// </summary>
    /// <param name="baseExporta">A chave <c>ExportaPrePedido</c> da base da sessão (D11), da configuração do servidor.</param>
    public async Task<Result<RespostaDaExportacaoDto>> ExportarAsync(
        long numero,
        int matricula,
        IReadOnlyList<string> filiaisDoToken,
        bool baseExporta,
        CancellationToken cancellationToken = default)
    {
        if (!baseExporta)
        {
            return Result<RespostaDaExportacaoDto>.Proibido("A exportação do pré-pedido está desligada nesta base.");
        }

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

    private static LinhaDaListaDto ParaDto(LinhaDaListaPrePedido l) => new(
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
            .ToList());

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
