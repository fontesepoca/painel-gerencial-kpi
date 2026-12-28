using System.Text;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// As colunas calculadas de quem está logado (ESPECIFICACAO_COLUNAS_CALCULADAS): lê e grava na <c>TAB_GER_FORMULA</c>, a mesma tabela
/// da 9815, para quem já tem coluna lá continuar com ela aqui.
///
/// <para><b>O que se grava é sempre o texto da <see cref="ContaDaColuna"/></b>, nunca um que a tela mandou: a 9815 o cola no SQL dela.</para>
/// </summary>
public sealed class ColunasCalculadasService
{
    /// <summary>O tamanho do <c>NOME_CAMPO</c>. O banco é de um byte por letra: 30 letras, com ou sem acento.</summary>
    public const int TamanhoMaximoDoNome = 30;

    /// <summary>Quantas vezes pegar outro código quando o do <c>max + 1</c> já foi usado no meio do caminho.</summary>
    private const int TentativasDeCodigo = 5;

    private const string SemColunas = "Esta base não guarda colunas calculadas.";
    private const string NaoExiste = "Esta coluna não existe mais. Ela pode ter sido excluída na 9815.";

    /// <summary>O <c>WE8MSWIN1252</c> do banco: o que não cabe nele viraria <c>¿</c> ao gravar.</summary>
    private static readonly Encoding LetrasDoBanco = CodePagesEncodingProvider.Instance.GetEncoding(
        1252, EncoderFallback.ExceptionFallback, DecoderFallback.ExceptionFallback)!;

    private readonly IColunasCalculadasRepository _repositorio;
    private readonly IBaseAtual _baseAtual;

    public ColunasCalculadasService(IColunasCalculadasRepository repositorio, IBaseAtual baseAtual)
    {
        _repositorio = repositorio;
        _baseAtual = baseAtual;
    }

    /// <summary>As colunas da pessoa e o que uma conta pode usar. Base sem a tabela: nada, e sem consultar.</summary>
    public async Task<ColunasCalculadasDto> ListarAsync(int matricula, CancellationToken cancellationToken = default)
    {
        if (!_baseAtual.Base.ColunasCalculadas) return new ColunasCalculadasDto(false, [], [], []);

        var gravadas = await _repositorio.ListarAsync(matricula, cancellationToken);
        return new ColunasCalculadasDto(
            true,
            [.. gravadas.Select(ComoDto)],
            [.. CatalogoDaConta.Colunas.Select(c => new ColunaDaContaDto(c.Chave, c.Rotulo, c.Acesso == 15))],
            [.. CatalogoDaConta.Contagens.Select(c => new ContagemDaContaDto(c.Campo, c.Rotulo))]);
    }

    /// <summary>Cria a coluna, já ativa. O código da rotina sai da conta: com contagem dentro, a 9815 não pode enxergá-la.</summary>
    public async Task<Result<ColunaCalculadaDto>> CriarAsync(
        int matricula, NovaColunaCalculadaDto nova, CancellationToken cancellationToken = default)
    {
        if (!_baseAtual.Base.ColunasCalculadas) return Result<ColunaCalculadaDto>.Invalido(SemColunas);
        var nome = NomeValido(nova.Nome);
        if (nome.Falha) return Result<ColunaCalculadaDto>.Invalido(nome.Erro!);
        var conta = Conta(nova.Itens);
        if (conta.Falha) return Result<ColunaCalculadaDto>.Invalido(conta.Erro!);
        if (ContagemRepetida(conta.Valor!, await _repositorio.ListarAsync(matricula, cancellationToken)) is { } repetida)
            return Result<ColunaCalculadaDto>.Invalido(repetida);

        for (var i = 0; i < TentativasDeCodigo; i++)
        {
            var linha = new FormulaGravada
            {
                CodFormula = await _repositorio.ProximoCodigoAsync(cancellationToken),
                CodRotina = RotinaDa(conta.Valor!),
                Formula = conta.Valor!.Texto,
                NomeCampo = nome.Valor,
                Ativo = "S",
            };
            if (await _repositorio.InserirAsync(matricula, linha, cancellationToken))
                return Result<ColunaCalculadaDto>.Ok(ComoDto(linha));
        }
        return Result<ColunaCalculadaDto>.Conflito("Muitas colunas estão sendo criadas agora. Tente de novo.");
    }

    /// <summary>Muda o nome, a conta ou se está ativa: só o que vier.</summary>
    public async Task<Result<ColunaCalculadaDto>> AlterarAsync(
        int matricula, int codigo, MudancaDaColunaCalculadaDto mudanca, CancellationToken cancellationToken = default)
    {
        if (!_baseAtual.Base.ColunasCalculadas) return Result<ColunaCalculadaDto>.Invalido(SemColunas);
        if (mudanca is { Nome: null, Itens: null, Ativa: null }) return Result<ColunaCalculadaDto>.Invalido("Nada a mudar na coluna.");

        string? nome = null;
        if (mudanca.Nome is not null)
        {
            var conferido = NomeValido(mudanca.Nome);
            if (conferido.Falha) return Result<ColunaCalculadaDto>.Invalido(conferido.Erro!);
            nome = conferido.Valor;
        }
        ContaDaColuna? nova = null;
        if (mudanca.Itens is not null)
        {
            var conferida = Conta(mudanca.Itens);
            if (conferida.Falha) return Result<ColunaCalculadaDto>.Invalido(conferida.Erro!);
            nova = conferida.Valor;
        }

        var gravadas = await _repositorio.ListarAsync(matricula, cancellationToken);
        var gravada = gravadas.FirstOrDefault(f => f.CodFormula == codigo);
        if (gravada is null) return Result<ColunaCalculadaDto>.NaoEncontrado(NaoExiste);
        // Ligar uma conta que a web não lê poria na apuração da 9815 um texto que ninguém conferiu.
        if ((nova ?? ContaDaColuna.DoTexto(gravada.Formula)) is not { } conta)
            return Result<ColunaCalculadaDto>.Invalido("A web não lê esta conta: só dá para excluí-la.");
        if (mudanca.Ativa == true && nova is null)
        {
            // Ligar também põe o texto no SQL da 9815: o antigo vai no formato que não a derruba (a divisão com NULLIF, a contagem com o espaço).
            var refeita = ContaDaColuna.DosItens(conta.Itens);
            if (refeita.Falha) return Result<ColunaCalculadaDto>.Invalido(refeita.Erro!);
            nova = refeita.Valor;
        }
        if (nova is not null && (mudanca.Ativa ?? gravada.Ativo == "S")
            && ContagemRepetida(conta, gravadas.Where(f => f.CodFormula != codigo)) is { } repetida)
            return Result<ColunaCalculadaDto>.Invalido(repetida);

        var mudou = await _repositorio.AlterarAsync(matricula, codigo,
            new MudancaDaFormula(nome, nova?.Texto, RotinaDa(conta), mudanca.Ativa is { } ativa ? (ativa ? "S" : "N") : null), cancellationToken);
        return mudou && await ObterAsync(matricula, codigo, cancellationToken) is { } atual
            ? Result<ColunaCalculadaDto>.Ok(ComoDto(atual))
            : Result<ColunaCalculadaDto>.NaoEncontrado(NaoExiste);
    }

    /// <summary>Exclui de verdade, das duas telas. O valor é o código excluído.</summary>
    public async Task<Result<int>> ExcluirAsync(int matricula, int codigo, CancellationToken cancellationToken = default)
    {
        if (!_baseAtual.Base.ColunasCalculadas) return Result<int>.Invalido(SemColunas);
        return await _repositorio.ExcluirAsync(matricula, codigo, cancellationToken)
            ? Result<int>.Ok(codigo)
            : Result<int>.NaoEncontrado(NaoExiste);
    }

    private async Task<FormulaGravada?> ObterAsync(int matricula, int codigo, CancellationToken cancellationToken) =>
        (await _repositorio.ListarAsync(matricula, cancellationToken)).FirstOrDefault(f => f.CodFormula == codigo);

    /// <summary>
    /// O erro, se a conta for uma contagem que outra coluna ligada da pessoa já faz. A 9815 põe o campo no SELECT de dentro uma vez por
    /// coluna: com duas iguais, a apuração da pessoa lá cai (ORA-00918). Contagem dentro de uma conta não entra: a 9815 não a vê.
    /// </summary>
    private static string? ContagemRepetida(ContaDaColuna conta, IEnumerable<FormulaGravada> outras)
    {
        if (ContagemPura(conta) is not { } campo) return null;
        return outras.Any(f => f.Ativo == "S" && ContaDaColuna.DoTexto(f.Formula) is { } outra && ContagemPura(outra) == campo)
            ? $"Já há uma coluna ligada que conta {CatalogoDaConta.ContagemPor(campo)!.Rotulo}, e a 9815 não aceita duas iguais."
            : null;
    }

    private static string? ContagemPura(ContaDaColuna conta) =>
        conta.Itens is [{ Tipo: TipoDeItem.Contagem } unica] ? unica.Valor : null;

    private static int RotinaDa(ContaDaColuna conta) => conta.SoNaWeb ? FormulaGravada.RotinaSoDaWeb : FormulaGravada.RotinaDa9815;

    private static Result<ContaDaColuna> Conta(IReadOnlyList<ItemDaContaDto?>? itens) =>
        ContaDaColuna.DosItens(itens?.Select(i => i?.ParaItem()!).ToList());

    private static Result<string> NomeValido(string? texto)
    {
        var nome = texto?.Trim() ?? "";
        if (nome.Length == 0) return Result<string>.Invalido("Dê um nome à coluna.");
        if (nome.Length > TamanhoMaximoDoNome) return Result<string>.Invalido($"O nome vai até {TamanhoMaximoDoNome} letras.");
        if (nome.Any(char.IsControl)) return Result<string>.Invalido("O nome tem uma quebra de linha ou tabulação.");
        try
        {
            LetrasDoBanco.GetByteCount(nome);
            return Result<string>.Ok(nome);
        }
        catch (EncoderFallbackException e)
        {
            var letra = e.CharUnknownHigh != 0 ? new string([e.CharUnknownHigh, e.CharUnknownLow]) : e.CharUnknown.ToString();
            return Result<string>.Invalido($"O banco não guarda o caractere \"{letra}\". Troque-o no nome.");
        }
    }

    private static ColunaCalculadaDto ComoDto(FormulaGravada gravada)
    {
        var conta = ContaDaColuna.DoTexto(gravada.Formula);
        return new ColunaCalculadaDto(
            gravada.CodFormula,
            gravada.NomeCampo?.Trim() ?? "",
            gravada.Ativo == "S",
            gravada.CodRotina == FormulaGravada.RotinaSoDaWeb,
            conta is null ? null : [.. conta.Itens.Select(ItemDaContaDto.De)],
            conta is null ? gravada.Formula?.Trim() ?? "" : null);
    }
}
