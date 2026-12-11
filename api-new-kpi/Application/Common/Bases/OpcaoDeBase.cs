using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Application.Common.Bases;

/// <summary>A forma de uma entrada da seção <c>Bases</c> do <c>appsettings.json</c>.</summary>
public sealed class OpcaoDeBase
{
    public string Rotulo { get; set; } = string.Empty;

    public RegrasDaBase Regras { get; set; } = new();

    /// <summary>
    /// Liga a gravação das preferências de tela — só onde a <c>TAB_WEB_PREFERENCIA_TELA</c>
    /// existe. Ausente vale <c>false</c>. Ver docs/plataforma/PREFERENCIAS.md.
    /// </summary>
    public bool PreferenciasNoBanco { get; set; }

    /// <summary>
    /// Liga a gravação do pré-pedido da pré-compra (spec 2026-12-11, D17). Ausente vale
    /// <c>false</c>, e é <c>false</c> no <c>appsettings.json</c> versionado (produção): só o arquivo
    /// local da homologação liga. O guarda sp54 confere.
    /// </summary>
    public bool GravaPrePedido { get; set; }

    /// <summary>
    /// Liga a exportação do pré-pedido para a <c>PCSUGESTAOCOMPRAC/I</c> (spec 2026-12-11-simulador-exportar,
    /// D11). Ausente vale <c>false</c>, e é <c>false</c> no <c>appsettings.json</c> versionado (produção). Fica
    /// no nível da base, fora de <c>Regras</c>. O guarda sp58 confere.
    /// </summary>
    public bool ExportaPrePedido { get; set; }
}
