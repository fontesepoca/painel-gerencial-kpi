namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// Uma filial e a região que vale para ela numa consulta do simulador: a do vínculo do comprador
/// na <c>TAB_REG_PR_FILIAL</c> ou, com uma filial só, a escolhida (spec
/// 2026-12-01-simulador-varias-filiais, F3: cada filial usa a região do SEU vínculo).
/// </summary>
public readonly record struct FilialRegiao(string CodFilial, int NumRegiao);
