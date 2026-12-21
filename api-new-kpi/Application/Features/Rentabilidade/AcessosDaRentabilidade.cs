using Epoca.Kpi.Api.Application.Common;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>Uma linha do <c>PCCONTROI</c> da rotina 9815: o controle (<c>codcontrole</c>) e o <c>acesso</c> ('S' ou 'N'). Class com <c>init</c>, como as entidades do Dapper.</summary>
public sealed class AcessoRentabilidade
{
    public int CodControle { get; init; }
    public string Acesso { get; init; } = "";
}

/// <summary>
/// O que a sessão pode ver na Rentabilidade: os controles da 9815 (<c>PCCONTROI</c>) e as
/// liberações do <c>PCLIB</c>. A consulta ao banco é do serviço (tarefa 12); aqui está só a regra,
/// que <see cref="De"/> monta a partir das linhas lidas e que dá para testar sem banco.
/// </summary>
/// <param name="TodosFornecedores">acesso 10: sem ele, só os fornecedores do PCLIB 3.</param>
/// <param name="VeCusto">acesso 15: CMV, CMV Dev., CMV Liq., LB, %LB e %MKP; e o FCont.</param>
/// <param name="VeDespesas">acesso 17: o %Desp e o %LB−%DE.</param>
/// <param name="VeEstoque">acesso 20: o bloco de estoque.</param>
/// <param name="TodosCompradores">acesso 21: sem ele, só a própria matrícula como comprador.</param>
/// <param name="TodosRcas">acesso 22: sem ele, só o próprio código de RCA.</param>
/// <param name="VeCkt">acesso 48: a opção CKT.</param>
/// <param name="FornecedoresLiberados">PCLIB 3 (<c>CODTABELA = 3</c>, <c>CODFUNC</c> = matrícula).</param>
/// <param name="SupervisoresLiberados">PCLIB 7 junto com o PCSUPERV; <c>["9999"]</c> = todos.</param>
/// <param name="Matricula">a matrícula do usuário (<c>PCEMPR.MATRICULA</c>).</param>
/// <param name="CodUsur">o código de RCA do usuário (<c>sCodUsuarioComoRCA</c>); <c>0</c> = não é RCA, como na 9815, que lê <c>nvl(codusur,0)</c> do PCEMPR (UBase.pas:26310, 26314).</param>
/// <param name="FiliaisLiberadas">as filiais que o usuário pode ver (as mesmas da trava de filiais da API). Com o tipo
/// RESULTADO, a filial da NOTA é limitada a elas (DIVERGENCIAS nº 3, opção C).</param>
public sealed record AcessosDaRentabilidade(
    bool TodosFornecedores, bool VeCusto, bool VeDespesas, bool VeEstoque,
    bool TodosCompradores, bool TodosRcas, bool VeCkt,
    IReadOnlyList<string> FornecedoresLiberados,  // PCLIB 3
    IReadOnlyList<string> SupervisoresLiberados,  // PCLIB 7; ["9999"] = todos
    int Matricula, int CodUsur,
    IReadOnlyList<string> FiliaisLiberadas)
{
    /// <summary>O supervisor que, no PCLIB 7, vale por todos (UBase.pas:15769).</summary>
    public const string TodosOsSupervisores = "9999";

    /// <summary>O acesso de quem pode tudo. Sem filiais liberadas: o RESULTADO precisa delas, e quem o usa informa as do teste.</summary>
    public static readonly AcessosDaRentabilidade Total = new(true, true, true, true, true, true, true, [], [TodosOsSupervisores], 0, 0, []);

    /// <summary>Se a sessão vê todos os supervisores (PCLIB 7 com o 9999).</summary>
    public bool TodosSupervisores => SupervisoresLiberados.Contains(TodosOsSupervisores);

    /// <summary>
    /// Monta os acessos como a 9815 os lê. <c>Lib.TemAcesso(n)</c> (LIB.pas:1958-1972) é <c>PCCONTROI.ACESSO = 'S'</c> para
    /// <c>codrotina = 9815</c> e o controle <c>n</c>; sem linha, ou linha em branco, é <c>false</c>.
    /// Os códigos do PCLIB e as filiais entram no SQL por texto: só dígitos passam (<see cref="ArgumentException"/>).
    /// O serviço (tarefa 12) lê as linhas; codUsur sem valor (usuário que não é RCA) vira 0 (nvl(codusur,0)); o PCLIB 7 é o da consulta com o PCSUPERV (UBase.pas:15768-15769, 15793-15794): se o
    /// 9999 não existe no PCSUPERV, a 9815 não o enxerga e restringe.
    /// </summary>
    public static AcessosDaRentabilidade De(
        IReadOnlyList<AcessoRentabilidade> linhas, int matricula, int? codUsur,
        IEnumerable<string> fornecedoresPcLib3, IEnumerable<string> supervisoresPcLib7, IEnumerable<string> filiaisLiberadas)
    {
        bool Tem(int controle) => linhas.Any(l => l.CodControle == controle && string.Equals(l.Acesso.Trim(), "S", StringComparison.Ordinal));
        return new AcessosDaRentabilidade(
            TodosFornecedores: Tem(10), VeCusto: Tem(15), VeDespesas: Tem(17), VeEstoque: Tem(20),
            TodosCompradores: Tem(21), TodosRcas: Tem(22), VeCkt: Tem(48),
            FornecedoresLiberados: SoDigitos(fornecedoresPcLib3, "fornecedor liberado (PCLIB 3)"),
            SupervisoresLiberados: SoDigitos(supervisoresPcLib7, "supervisor liberado (PCLIB 7)"),
            Matricula: matricula, CodUsur: codUsur ?? 0,
            FiliaisLiberadas: SoDigitos(filiaisLiberadas, "filial liberada"));
    }

    /// <summary>Códigos sem vazios nem repetidos, na ordem em que vieram; o que não for só dígito é erro de programação.</summary>
    private static List<string> SoDigitos(IEnumerable<string> codigos, string oque)
    {
        var lista = new List<string>();
        foreach (var c in codigos.Select(c => c?.Trim() ?? ""))
        {
            if (c.Length == 0 || !c.All(char.IsAsciiDigit))
                throw new ArgumentException($"Código inválido em {oque}: \"{c}\". É só dígito: o valor entra no SQL por texto.");
            if (!lista.Contains(c)) lista.Add(c);
        }
        return lista;
    }

    /// <summary>
    /// Recusa o pedido que o acesso não permite, com a razão (a API reaplica o que a tela esconde):
    /// FCont sem o 15 (UBase.pas:26464), CKT sem o 48 (:26400) e fornecedor sem o 10 quando o PCLIB 3 está vazio
    /// (UBase.pas:15061-15065: "Usuário não tem permissão de acesso a nenhum Fornecedor"). O resto o montador resolve no SQL.
    /// </summary>
    public Result<PedidoRentabilidade> Permitir(PedidoRentabilidade pedido)
    {
        if (pedido.FCont && !VeCusto)
            return Result<PedidoRentabilidade>.Proibido("A opção FCont exige o acesso 15 da rotina 9815 (custo), que este usuário não tem.");
        if (pedido.Ckt && !VeCkt)
            return Result<PedidoRentabilidade>.Proibido("A opção CKT exige o acesso 48 da rotina 9815, que este usuário não tem.");
        if (!TodosFornecedores && FornecedoresLiberados.Count == 0)
            return Result<PedidoRentabilidade>.Proibido("Sem o acesso 10 da rotina 9815 e sem nenhum fornecedor liberado (PCLIB 3): o usuário não tem permissão de acesso a nenhum fornecedor.");
        return Result<PedidoRentabilidade>.Ok(pedido);
    }
}
