namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// A validade mais próxima do que há em estoque de um produto numa filial (<c>VW_DTVALIDADE_HARPIA</c>;
/// 28/12/2026), o "Prox Vencimento" da 9815. Só existe linha para quem tem data na view: não haver linha não quer
/// dizer que o produto não vence. Só exibida: nenhuma conta usa.
/// </summary>
public class VencimentoDoProduto
{
    /// <summary>Texto, como em todo o Winthor (ver <see cref="Filial"/>).</summary>
    public string CodFilial { get; init; } = string.Empty;

    public decimal CodProd { get; init; }

    public DateTime? ProxVencimento { get; init; }
}
