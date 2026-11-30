using System.Data.Common;
using System.Globalization;
using System.Text.Json;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Microsoft.Extensions.Caching.Memory;

namespace Epoca.Kpi.Api.Application.Features.SimuladorPreco;

/// <summary>
/// As alíquotas e reduções de CBS e IBS de cada combinação NCM + CST + classe, perguntadas à
/// calculadora da Receita (spec 2026-11-27-simulador-calculadora-rtc, seção 2). A conta do preço
/// novo é da tela (D4): daqui sai só o percentual de cada combinação, com base fictícia 100.
///
/// <para><b>Um inválido não derruba os outros (D5).</b> Combinação fora do formato volta com erro
/// nosso, sem ir à calculadora; a que a calculadora recusa (ex.: <c>REG-011</c>) volta com o
/// <c>code</c> dela. Só o pedido inteiro recusado (422) ou a calculadora fora do ar viram
/// <c>Disponivel = false</c> — e nunca exceção nem 500: a falha é dela, não do pedido.</para>
///
/// <para><b>Memória no servidor</b> por 6 horas: o município por (base, filial) e cada combinação
/// por (data, município, NCM, CST, classe), válidas e inválidas. Indisponível, item sem resposta
/// e item lido pela metade (sem algum grupo de tributo) não entram.</para>
/// </summary>
public sealed class AliquotasRtcService
{
    /// <summary>De 1 a 100 combinações por pedido: o tamanho da página do simulador.</summary>
    public const int LimiteDeCombinacoes = 100;

    /// <summary>Quanto uma resposta fica na memória (D5, item 4).</summary>
    public static readonly TimeSpan PrazoDoCache = TimeSpan.FromHours(6);

    /// <summary>O código do NOSSO erro de formato, no lugar do <c>code</c> da calculadora.</summary>
    public const string CodigoFormatoInvalido = "FORMATO_INVALIDO";

    /// <summary>
    /// A combinação foi perguntada, mas a calculadora não devolveu item para ela. Não acontece
    /// nos testes registrados; existe para não inventar alíquota. Não entra no cache.
    /// </summary>
    public const string CodigoSemResposta = "SEM_RESPOSTA";

    public const string EstadoInconsistencia = "INCONSISTENCIA_ENTRADA";
    public const string EstadoCalculado = "CALCULADO";

    public const string MensagemIndisponivel = "Calculadora da Receita indisponível; preço novo não calculado.";

    /// <summary>
    /// A partir de 01/01/2027 a calculadora exige as alíquotas nominais (Teste 5): a data do fato
    /// gerador é a de hoje, limitada a 31/12/2026.
    /// </summary>
    private static readonly DateOnly UltimoDiaDe2026 = new(2026, 12, 31);

    /// <summary>
    /// Brasília sem horário de verão (desde 2019). Fixo porque a data vem do
    /// <see cref="TimeProvider"/>, que a sp22 controla; o <c>HoraDeBrasilia</c> lê o relógio da
    /// máquina e não daria para testar a virada de ano.
    /// </summary>
    private static readonly TimeSpan FusoDeBrasilia = TimeSpan.FromHours(-3);

    private readonly ISimuladorPrecoRepository _repositorio;
    private readonly ICalculadoraRtc _calculadora;
    private readonly IMemoryCache _cache;
    private readonly IBaseAtual _baseAtual;
    private readonly TimeProvider _relogio;
    private readonly ILogger<AliquotasRtcService> _logger;

    public AliquotasRtcService(
        ISimuladorPrecoRepository repositorio,
        ICalculadoraRtc calculadora,
        IMemoryCache cache,
        IBaseAtual baseAtual,
        TimeProvider relogio,
        ILogger<AliquotasRtcService> logger)
    {
        _repositorio = repositorio;
        _calculadora = calculadora;
        _cache = cache;
        _baseAtual = baseAtual;
        _relogio = relogio;
        _logger = logger;
    }

    public async Task<Result<RespostaAliquotasRtcDto>> ConsultarAsync(
        PedidoAliquotasRtcDto pedido,
        CancellationToken ct)
    {
        // ── 1. Filial e quantidade. ──
        var codFilial = pedido?.CodFilial?.Trim() ?? string.Empty;
        if (codFilial.Length == 0 || !codFilial.All(char.IsAsciiDigit))
        {
            return Result<RespostaAliquotasRtcDto>.Invalido("Escolha uma filial.");
        }

        var pedidas = pedido!.Combinacoes;
        if (pedidas is null || pedidas.Count == 0)
        {
            return Result<RespostaAliquotasRtcDto>.Invalido(
                "Informe ao menos uma combinação de NCM, CST e classe tributária.");
        }

        if (pedidas.Count > LimiteDeCombinacoes)
        {
            return Result<RespostaAliquotasRtcDto>.Invalido(
                $"Mais de {LimiteDeCombinacoes} combinações num pedido: o limite é o tamanho da página.");
        }

        // ── 2. As distintas, na ordem do pedido; as fora do formato já saem respondidas. ──
        var distintas = pedidas
            .Select(c => new Combinacao(c?.Ncm?.Trim() ?? "", c?.Cst?.Trim() ?? "", c?.CClassTrib?.Trim() ?? ""))
            .Distinct()
            .ToList();

        var respondidas = new Dictionary<Combinacao, AliquotaRtcDto>();
        var validas = new List<Combinacao>();
        foreach (var combinacao in distintas)
        {
            var erro = ErroDeFormato(combinacao);
            if (erro is null)
            {
                validas.Add(combinacao);
            }
            else
            {
                respondidas[combinacao] = ComErro(combinacao, EstadoInconsistencia, CodigoFormatoInvalido, erro);
            }
        }

        // Nenhuma no formato: nada a perguntar, nem o município. Voltam só os erros de formato.
        if (validas.Count == 0)
        {
            return Result<RespostaAliquotasRtcDto>.Ok(new RespostaAliquotasRtcDto(
                true, null, distintas.Select(c => respondidas[c]).ToList()));
        }

        // ── 3. O município da filial (D11). ──
        var (municipio, erroDoMunicipio) = await ObterMunicipioAsync(codFilial, ct);
        if (municipio is null)
        {
            return Result<RespostaAliquotasRtcDto>.Invalido(erroDoMunicipio
                ?? $"A filial {codFilial} não tem um código IBGE único no cadastro (PCFILIAL × PCCIDADE).");
        }

        // ── 4. O que já está na memória. ──
        var data = DataDoFatoGerador();
        var faltam = new List<Combinacao>();
        foreach (var combinacao in validas)
        {
            if (_cache.TryGetValue(ChaveDaCombinacao(data, municipio.Value, combinacao), out AliquotaRtcDto? guardada)
                && guardada is not null)
            {
                respondidas[combinacao] = guardada;
            }
            else
            {
                faltam.Add(combinacao);
            }
        }

        // ── 5. Uma chamada só, com as que faltam. ──
        if (faltam.Count > 0)
        {
            var corpo = MontarCorpo(data, municipio.Value, faltam);
            var resposta = await ChamarAsync(corpo, codFilial, faltam.Count, ct);
            var (lidas, mensagem) = Interpretar(resposta, faltam, codFilial);

            if (mensagem is not null)
            {
                return Result<RespostaAliquotasRtcDto>.Ok(new RespostaAliquotasRtcDto(false, mensagem, []));
            }

            // ── 6. Guardar só o que é resposta de verdade (Disponivel). ──
            foreach (var (combinacao, item) in lidas!)
            {
                respondidas[combinacao] = item;
                if (item.Erro?.Codigo != CodigoSemResposta && !LidoPelaMetade(item))
                {
                    _cache.Set(ChaveDaCombinacao(data, municipio.Value, combinacao), item, PrazoDoCache);
                }
            }
        }

        return Result<RespostaAliquotasRtcDto>.Ok(new RespostaAliquotasRtcDto(
            true, null, distintas.Select(c => respondidas[c]).ToList()));
    }

    /// <summary>
    /// Item que não é <c>INCONSISTENCIA_ENTRADA</c> mas veio sem algum grupo de tributo (CBS, IBS
    /// UF ou IBS municipal): a leitura não achou o grupo — formato novo, ou resposta pela metade.
    /// A tela mostra "não calculado", mas o item NÃO entra no cache: senão seriam 6 horas sem
    /// preço novo por um tropeço de leitura.
    /// </summary>
    private static bool LidoPelaMetade(AliquotaRtcDto item) =>
        item.Estado != EstadoInconsistencia && (item.Cbs is null || item.IbsUf is null || item.IbsMun is null);

    // ── Validação ─────────────────────────────────────────────────────────────────────────────

    /// <summary>NCM com 8 dígitos, CST com 3, classe com 6. Nulo = no formato.</summary>
    private static string? ErroDeFormato(Combinacao c)
    {
        var problemas = new List<string>();
        if (!SoDigitos(c.Ncm, 8)) problemas.Add("o NCM tem de ter 8 dígitos");
        if (!SoDigitos(c.Cst, 3)) problemas.Add("o CST tem de ter 3 dígitos");
        if (!SoDigitos(c.Classe, 6)) problemas.Add("a classe tributária tem de ter 6 dígitos");

        return problemas.Count == 0
            ? null
            : $"Cadastro fora do formato: {string.Join("; ", problemas)}. Não enviado à calculadora.";
    }

    private static bool SoDigitos(string texto, int tamanho) =>
        texto.Length == tamanho && texto.All(char.IsAsciiDigit);

    // ── O município da filial ─────────────────────────────────────────────────────────────────

    /// <summary>
    /// Exatamente uma linha, com código IBGE de 7 dígitos e UF de 2 letras; senão, nulo. Na
    /// memória por (base, filial): a mesma filial tem municípios diferentes na Época e na Minas
    /// Rural. Só o caso bom é guardado — corrigido o cadastro, a próxima consulta já vê.
    ///
    /// <para><b>Erro do banco</b> (<see cref="DbException"/>, como o <c>OracleException</c> do
    /// ORA-00942 sem o grant no PCCIDADE): nulo com a mensagem própria, nunca um 500. No log, só
    /// o tipo e o código do erro (a mensagem do Oracle pode citar o esquema). Não entra no cache:
    /// dado o grant, a próxima consulta já funciona. O cancelamento sobe como sempre.</para>
    /// </summary>
    private async Task<(Municipio? Municipio, string? Erro)> ObterMunicipioAsync(string codFilial, CancellationToken ct)
    {
        var chave = $"aliquotas-rtc:municipio:{_baseAtual.Base.Id}:{codFilial}";
        if (_cache.TryGetValue(chave, out Municipio guardado))
        {
            return (guardado, null);
        }

        IReadOnlyList<MunicipioDaFilial> linhas;
        try
        {
            linhas = await _repositorio.ObterMunicipioDaFilialAsync(codFilial, ct);
        }
        catch (DbException e)
        {
            // O código ORA (942 = tabela ou view não existe / sem grant) está no Number do ODP.NET.
            var codigo = e is Oracle.ManagedDataAccess.Client.OracleException oracle ? oracle.Number : e.ErrorCode;
            _logger.LogError(
                "Falha ao ler o município da filial {CodFilial}: {Tipo} código {Codigo}.",
                codFilial, e.GetType().Name, codigo);
            return (null, $"Não foi possível ler o cadastro de cidades (PCCIDADE) para a filial {codFilial}.");
        }

        if (linhas.Count != 1)
        {
            return (null, null);
        }

        var codIbge = linhas[0].CodIbge?.Trim() ?? "";
        var uf = linhas[0].Uf?.Trim().ToUpperInvariant() ?? "";
        if (!SoDigitos(codIbge, 7) || uf.Length != 2 || !uf.All(char.IsAsciiLetterUpper))
        {
            return (null, null);
        }

        var municipio = new Municipio(long.Parse(codIbge, CultureInfo.InvariantCulture), uf);
        _cache.Set(chave, municipio, PrazoDoCache);
        return (municipio, null);
    }

    // ── A chamada ─────────────────────────────────────────────────────────────────────────────

    /// <summary>Hoje em Brasília, limitado a 31/12/2026 (Teste 5).</summary>
    private DateOnly DataDoFatoGerador()
    {
        var hoje = DateOnly.FromDateTime(_relogio.GetUtcNow().ToOffset(FusoDeBrasilia).DateTime);
        return hoje > UltimoDiaDe2026 ? UltimoDiaDe2026 : hoje;
    }

    /// <summary>
    /// O corpo mínimo do Teste 1. <b>Só</b> NCM, CST, classe, município e UF saem da nossa rede,
    /// com a base fictícia 100: nenhum preço, cliente ou fornecedor. O <c>numero</c> de cada item
    /// é a posição dele em <paramref name="combinacoes"/> + 1, e é por ele que a resposta volta.
    /// </summary>
    private static string MontarCorpo(DateOnly data, Municipio municipio, IReadOnlyList<Combinacao> combinacoes) =>
        JsonSerializer.Serialize(new
        {
            id = "simulador-preco",
            versao = "0.0.1",
            // Meio-dia: longe da virada do dia em qualquer fuso que a calculadora use.
            dhFatoGerador = data.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) + "T12:00:00-03:00",
            municipio = municipio.CodIbge,
            uf = municipio.Uf,
            tpDoc = 55,
            itens = combinacoes.Select((c, i) => new
            {
                numero = i + 1,
                ncm = c.Ncm,
                cst = c.Cst,
                cClassTrib = c.Classe,
                baseCalculo = 100,
                quantidade = 1,
                unidade = "UN",
            }),
        });

    /// <summary>
    /// A calculadora não deveria lançar (contrato do <see cref="ICalculadoraRtc"/>), mas, se
    /// lançar, é o mesmo "sem resposta": o pedido do comprador não vira 500. Só o cancelamento do
    /// próprio pedido sobe.
    /// </summary>
    private async Task<RespostaDaCalculadora> ChamarAsync(
        string corpo, string codFilial, int quantidade, CancellationToken ct)
    {
        try
        {
            return await _calculadora.RegimeGeralAsync(corpo, ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception e)
        {
            // Sem a mensagem da exceção: ela pode citar o endereço ou trechos do corpo.
            _logger.LogWarning(
                "Calculadora RTC lançou {Tipo} (filial {CodFilial}, {Quantidade} combinações).",
                e.GetType().Name, codFilial, quantidade);
            return new RespostaDaCalculadora(null, null);
        }
    }

    // ── A resposta ────────────────────────────────────────────────────────────────────────────

    /// <summary>
    /// Ou os itens lidos (um por combinação perguntada), ou a mensagem de "não disponível".
    /// Nenhum log leva NCM ou corpo: só o status, a filial, a quantidade e os <c>code</c>.
    /// </summary>
    private (List<(Combinacao, AliquotaRtcDto)>? Itens, string? Mensagem) Interpretar(
        RespostaDaCalculadora resposta, IReadOnlyList<Combinacao> perguntadas, string codFilial)
    {
        if (resposta.Status is null)
        {
            _logger.LogWarning(
                "Calculadora RTC sem resposta (filial {CodFilial}, {Quantidade} combinações).",
                codFilial, perguntadas.Count);
            return (null, MensagemIndisponivel);
        }

        var status = resposta.Status.Value;
        if (status is 400 or 422)
        {
            // Erro global (Teste 6): data, UF ou município — o lote inteiro. O detail vai à tela;
            // ao log, só os códigos (um detail pode citar um NCM, como o do Teste 2). Só 400 e
            // 422 são "pedido recusado": 404 (UrlBase errado), 408, 429 e os outros 4xx são falha
            // do lado de lá e caem no "indisponível" abaixo.
            var (detalhe, codigos) = LerErroGlobal(resposta.Corpo);
            _logger.LogWarning(
                "Calculadora RTC recusou o pedido: HTTP {Status}, códigos [{Codigos}] (filial {CodFilial}, {Quantidade} combinações).",
                status, string.Join(",", codigos), codFilial, perguntadas.Count);
            return (null, detalhe is null
                ? $"A calculadora da Receita recusou o pedido (HTTP {status}); preço novo não calculado."
                : $"A calculadora da Receita recusou o pedido: {detalhe}");
        }

        if (status is < 200 or >= 300)
        {
            _logger.LogWarning(
                "Calculadora RTC indisponível: HTTP {Status} (filial {CodFilial}, {Quantidade} combinações).",
                status, codFilial, perguntadas.Count);
            return (null, MensagemIndisponivel);
        }

        try
        {
            return (LerItens(resposta.Corpo ?? "", perguntadas), null);
        }
        catch (Exception e)
        {
            // Formato que não conhecemos (JSON quebrado, número que estoura o decimal, "1,80"…):
            // melhor "indisponível" do que um 500 ou 6 horas de alíquota errada. Qualquer exceção:
            // a leitura é síncrona e não olha o ct, então não há cancelamento a deixar subir.
            _logger.LogWarning(
                "Calculadora RTC respondeu HTTP {Status} num formato inesperado ({Tipo}) (filial {CodFilial}, {Quantidade} combinações).",
                status, e.GetType().Name, codFilial, perguntadas.Count);
            return (null, MensagemIndisponivel);
        }
    }

    /// <summary>
    /// O <c>detail</c> do erro global (ou o do primeiro de <c>erros</c>, ou o <c>title</c>) e os
    /// <c>code</c> que vierem. Corpo que não é JSON: sem detalhe.
    /// </summary>
    private static (string? Detalhe, List<string> Codigos) LerErroGlobal(string? corpo)
    {
        var codigos = new List<string>();
        if (string.IsNullOrWhiteSpace(corpo)) return (null, codigos);

        try
        {
            using var documento = JsonDocument.Parse(corpo);
            var raiz = documento.RootElement;
            if (raiz.ValueKind != JsonValueKind.Object) return (null, codigos);

            var erros = Filho(raiz, "erros") ?? Filho(raiz, "errors");
            var primeiro = erros is { ValueKind: JsonValueKind.Array } lista && lista.GetArrayLength() > 0
                ? lista[0]
                : (JsonElement?)null;

            if (erros is { ValueKind: JsonValueKind.Array })
            {
                foreach (var erro in erros.Value.EnumerateArray())
                {
                    if (Texto(erro, "code") is { } codigo) codigos.Add(codigo);
                }
            }

            if (Texto(raiz, "code") is { } codigoDaRaiz) codigos.Insert(0, codigoDaRaiz);

            var detalhe = Texto(raiz, "detail")
                ?? (primeiro is { } p ? Texto(p, "detail") ?? Texto(p, "title") : null)
                ?? Texto(raiz, "title");
            return (detalhe, codigos);
        }
        catch (JsonException)
        {
            return (null, codigos);
        }
    }

    /// <summary>
    /// Os itens do 200. <b>Formato suposto</b> (o CALCULADORA_RTC.md registra os nomes dos
    /// campos, não o JSON inteiro): a lista em <c>objetos</c> (ou <c>itens</c>, ou a própria
    /// raiz), cada item com o número em <c>nObj</c> (ou <c>numero</c>), <c>estadoItem</c>,
    /// <c>erros[]</c> (<c>code</c>, <c>detail</c>) e <c>memoriaCalculo</c>. Os grupos
    /// <c>gCBS</c>, <c>gIBSUF</c> e <c>gIBSMun</c> são procurados pelo NOME em qualquer nível do
    /// item, para não depender do aninhamento (<c>tribCalc.IBSCBS.gIBSCBS</c> no leiaute da NF-e).
    /// Item sem número: vale a posição.
    /// </summary>
    private static List<(Combinacao, AliquotaRtcDto)> LerItens(string corpo, IReadOnlyList<Combinacao> perguntadas)
    {
        using var documento = JsonDocument.Parse(corpo);
        var raiz = documento.RootElement;

        var lista = raiz.ValueKind == JsonValueKind.Array
            ? raiz
            : Filho(raiz, "objetos") ?? Filho(raiz, "itens")
              ?? throw new InvalidOperationException("Resposta sem a lista de itens.");
        if (lista.ValueKind != JsonValueKind.Array)
        {
            throw new InvalidOperationException("A lista de itens não é uma lista.");
        }

        var lidos = new Dictionary<int, AliquotaRtcDto>();
        var posicao = 0;
        foreach (var item in lista.EnumerateArray())
        {
            posicao++;
            var numero = Inteiro(item, "nObj") ?? Inteiro(item, "numero") ?? posicao;
            if (numero < 1 || numero > perguntadas.Count || lidos.ContainsKey(numero)) continue;
            lidos[numero] = LerItem(item, perguntadas[numero - 1]);
        }

        return perguntadas
            .Select((combinacao, i) => (combinacao, lidos.TryGetValue(i + 1, out var lido)
                ? lido
                : ComErro(combinacao, EstadoInconsistencia, CodigoSemResposta,
                    "A calculadora da Receita não devolveu esta combinação.")))
            .ToList();
    }

    private static AliquotaRtcDto LerItem(JsonElement item, Combinacao combinacao)
    {
        // A decisão é pelo code, nunca pelo texto (D5). O detail só é mostrado.
        ErroRtcDto? erro = null;
        if (Filho(item, "erros") is { ValueKind: JsonValueKind.Array } erros && erros.GetArrayLength() > 0)
        {
            var primeiro = erros[0];
            erro = new ErroRtcDto(
                Texto(primeiro, "code") ?? "SEM_CODIGO",
                Texto(primeiro, "detail") ?? Texto(primeiro, "title") ?? "Recusado pela calculadora da Receita.");
        }

        var estado = Texto(item, "estadoItem") ?? (erro is null ? EstadoCalculado : EstadoInconsistencia);
        var fundamento = Procurar(item, "memoriaCalculo") is { ValueKind: JsonValueKind.String } memoria
            ? memoria.GetString()
            : null;

        if (estado == EstadoInconsistencia)
        {
            return new AliquotaRtcDto(combinacao.Ncm, combinacao.Cst, combinacao.Classe, estado,
                null, null, null, fundamento, erro);
        }

        var ibsUf = Tributo(item, "gIBSUF", "pIBSUF");
        return new AliquotaRtcDto(
            combinacao.Ncm, combinacao.Cst, combinacao.Classe, estado,
            Tributo(item, "gCBS", "pCBS"),
            ibsUf,
            Tributo(item, "gIBSMun", "pIBSMun", reducaoSemGRed: ibsUf?.Reducao),
            fundamento,
            erro);
    }

    /// <summary>
    /// A alíquota cheia e a redução (spec, "A redução de cada tributo"): com <c>gRed</c>, o
    /// <c>pRedAliq</c>; sem <c>gRed</c> e alíquota zero, 100 (o item não paga o tributo, e
    /// "nominal do cenário × (1 − redução)" também dá zero nos cenários estimados); sem
    /// <c>gRed</c> e alíquota maior que zero, 0. Grupo ausente: nulo.
    ///
    /// <para><b>Exceção do IBS municipal</b> (spec, 27/11/2026): em 2026 o <c>pIBSMun</c> é 0,00
    /// para TODO produto, por lei, e não por isenção. Sem <c>gRed</c> próprio, a redução dele é a
    /// do IBS estadual da mesma combinação (<paramref name="reducaoSemGRed"/>); senão, o IBS
    /// municipal sairia zerado em todos os cenários estimados. Sem IBS estadual na resposta, vale
    /// a regra geral.</para>
    /// </summary>
    private static TributoRtcDto? Tributo(JsonElement item, string grupo, string campo, decimal? reducaoSemGRed = null)
    {
        if (Procurar(item, grupo) is not { ValueKind: JsonValueKind.Object } g) return null;
        if (LerDecimal(g, campo) is not { } aliquota) return null;

        var reducao = Filho(g, "gRed") is { ValueKind: JsonValueKind.Object } gRed && LerDecimal(gRed, "pRedAliq") is { } pRedAliq
            ? pRedAliq
            : reducaoSemGRed ?? (aliquota == 0m ? 100m : 0m);

        return new TributoRtcDto(aliquota, reducao);
    }

    // ── Leitura de JSON ───────────────────────────────────────────────────────────────────────

    private static JsonElement? Filho(JsonElement objeto, string nome) =>
        objeto.ValueKind == JsonValueKind.Object && objeto.TryGetProperty(nome, out var valor) ? valor : null;

    /// <summary>Primeira propriedade com esse nome, em profundidade, a começar pelo próprio nível.</summary>
    private static JsonElement? Procurar(JsonElement elemento, string nome)
    {
        if (Filho(elemento, nome) is { } direto) return direto;

        IEnumerable<JsonElement> filhos = elemento.ValueKind switch
        {
            JsonValueKind.Object => elemento.EnumerateObject().Select(p => p.Value),
            JsonValueKind.Array => elemento.EnumerateArray(),
            _ => [],
        };

        foreach (var filho in filhos)
        {
            if (Procurar(filho, nome) is { } achado) return achado;
        }

        return null;
    }

    private static string? Texto(JsonElement objeto, string nome) =>
        Filho(objeto, nome) is { ValueKind: JsonValueKind.String } valor ? valor.GetString() : null;

    private static int? Inteiro(JsonElement objeto, string nome) => Filho(objeto, nome) switch
    {
        { ValueKind: JsonValueKind.Number } n when n.TryGetInt32(out var i) => i,
        { ValueKind: JsonValueKind.String } s when int.TryParse(s.GetString(), NumberStyles.None, CultureInfo.InvariantCulture, out var i) => i,
        _ => null,
    };

    /// <summary>
    /// Os valores vêm como texto (<c>"1.80"</c>, Teste 1), lidos com cultura invariante. Só ponto
    /// decimal e sinal: <c>"1,80"</c> NÃO é aceito (com separador de milhar seria lido como 180).
    /// Texto que não é número lança (<see cref="FormatException"/>, <see cref="OverflowException"/>):
    /// a resposta inteira vira "indisponível".
    /// </summary>
    private static decimal? LerDecimal(JsonElement objeto, string nome) => Filho(objeto, nome) switch
    {
        { ValueKind: JsonValueKind.Number } n => n.GetDecimal(),
        { ValueKind: JsonValueKind.String } s => decimal.Parse(
            s.GetString()!, NumberStyles.AllowDecimalPoint | NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture),
        _ => null,
    };

    // ── Tipos internos ────────────────────────────────────────────────────────────────────────

    private static AliquotaRtcDto ComErro(Combinacao c, string estado, string codigo, string mensagem) =>
        new(c.Ncm, c.Cst, c.Classe, estado, null, null, null, null, new ErroRtcDto(codigo, mensagem));

    private static string ChaveDaCombinacao(DateOnly data, Municipio municipio, Combinacao c) =>
        $"aliquotas-rtc:{data:yyyyMMdd}:{municipio.CodIbge}:{c.Ncm}:{c.Cst}:{c.Classe}";

    private readonly record struct Combinacao(string Ncm, string Cst, string Classe);

    private readonly record struct Municipio(long CodIbge, string Uf);
}
