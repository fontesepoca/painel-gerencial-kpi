namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// O que a sessão pode ver na Rentabilidade: os controles da 9815 (<c>PCCONTROI</c>) e as
/// liberações do <c>PCLIB</c>. As regras que leem o banco e preenchem este record são da
/// tarefa 9; aqui está só a forma, e o <see cref="Total"/>, que é o acesso de quem pode tudo.
/// </summary>
/// <param name="TodosFornecedores">acesso 10: sem ele, só os fornecedores do PCLIB 3.</param>
/// <param name="VeCusto">acesso 15: CMV, CMV Dev., CMV Liq., LB, %LB e %MKP; e o FCont.</param>
/// <param name="VeDespesas">acesso 17: o %Desp e o %LB−%DE.</param>
/// <param name="VeEstoque">acesso 20: o bloco de estoque.</param>
/// <param name="TodosCompradores">acesso 21: sem ele, só a própria matrícula como comprador.</param>
/// <param name="TodosRcas">acesso 22: sem ele, só o próprio código de RCA.</param>
/// <param name="VeCkt">acesso 48: a opção CKT.</param>
/// <param name="FornecedoresLiberados">PCLIB 3.</param>
/// <param name="SupervisoresLiberados">PCLIB 7; <c>["9999"]</c> = todos.</param>
public sealed record AcessosDaRentabilidade(
    bool TodosFornecedores, bool VeCusto, bool VeDespesas, bool VeEstoque,
    bool TodosCompradores, bool TodosRcas, bool VeCkt,
    IReadOnlyList<string> FornecedoresLiberados,  // PCLIB 3
    IReadOnlyList<string> SupervisoresLiberados,  // PCLIB 7; ["9999"] = todos
    int Matricula, int? CodUsur)
{
    public static readonly AcessosDaRentabilidade Total = new(true, true, true, true, true, true, true, [], ["9999"], 0, null);
}
