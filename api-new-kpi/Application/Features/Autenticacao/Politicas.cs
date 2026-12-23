namespace Epoca.Kpi.Api.Application.Features.Autenticacao;

/// <summary>
/// As políticas de autorização — uma por rotina do Winthor, lida da claim <c>rotina</c> do token
/// (<see cref="GeradorDeToken.ClaimRotina"/>).
///
/// <para><b>Fecha o furo de 18/09/2026</b> (ver <c>docs/plataforma/AUTENTICACAO.md</c>): até
/// 08/12/2026 o bloqueio era só de TELA, e quem tinha login mas não a 9815 alcançava os dados
/// montando a chamada à mão. Agora a API responde 403.</para>
///
/// <para>A claim nasce no login, das mesmas três condições que a tela usa (rotina, guia 4-DRE e
/// filial no <c>PCLIB</c>). Mudança de permissão no Winthor vale no próximo login, como antes.</para>
/// </summary>
public static class Politicas
{
    /// <summary>DRE Gerencial (9815) — e toda tela que mostre os números dela.</summary>
    public const string DreGerencial = "rotina-9815";

    /// <summary>Rentabilidade (9815, aba 2-Vendas, sub-aba 2.3).</summary>
    public const string Rentabilidade = "rotina-9815-rentabilidade";
}
