namespace Epoca.Kpi.Api.Application.Features.Autenticacao;

/// <summary>
/// Os códigos das rotinas do Winthor que este sistema oferece.
///
/// <para>São os mesmos números do ERP — <c>9815</c> é a GERENCIAL / DRE. Usar o código do
/// Winthor, e não um identificador nosso, evita uma tradução a mais entre o que a permissão
/// diz no banco e o que a sessão carrega.</para>
///
/// <para><b>Existe para o front não escrever a string solta.</b> A tela inicial decide o que
/// mostrar comparando com estes valores, e uma constante de um lado só não impede ninguém de
/// digitar <c>"9815 "</c> com um espaço no outro. É o mesmo cuidado que levou o
/// <c>LinhaDreDto.Papel</c> a existir — ver <c>docs/rotinas/9815-dre-gerencial/ESPECIFICACAO.md</c>.</para>
/// </summary>
public static class RotinasDoWinthor
{
    /// <summary>GERENCIAL / DRE. A rotina piloto.</summary>
    public const string DreGerencial = "9815";

    /// <summary>
    /// Rentabilidade — outra tela da mesma rotina 9815 (aba 2-Vendas, sub-aba 2.3). Não é um
    /// código do Winthor: a claim <c>rotina</c> carrega o nome da TELA, e este valor a distingue
    /// do DRE sem criar uma claim nova.
    /// </summary>
    public const string Rentabilidade = "9815-rentabilidade";
}
