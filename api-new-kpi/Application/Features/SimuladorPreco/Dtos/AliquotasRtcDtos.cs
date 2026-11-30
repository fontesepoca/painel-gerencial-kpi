namespace Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;

/// <summary>
/// O pedido das alíquotas RTC de uma página: a filial (o destino é o município dela, D11) e as
/// combinações NCM + CST + classe da página. Repetidas são perguntadas uma vez só.
/// </summary>
public record PedidoAliquotasRtcDto(string CodFilial, IReadOnlyList<CombinacaoRtcDto> Combinacoes);

/// <summary>Uma combinação: NCM com 8 dígitos, CST com 3, classe tributária com 6.</summary>
public record CombinacaoRtcDto(string Ncm, string Cst, string CClassTrib);

/// <summary>
/// A resposta. <c>Disponivel</c> falso = a calculadora não respondeu, ou recusou o pedido inteiro
/// (422): <c>Mensagem</c> diz qual, e <c>Itens</c> vem vazio — a tela mostra só o legado.
/// </summary>
public record RespostaAliquotasRtcDto(bool Disponivel, string? Mensagem, IReadOnlyList<AliquotaRtcDto> Itens);

/// <summary>
/// Uma combinação respondida, na ordem do pedido. <c>Estado</c> é o <c>estadoItem</c> da
/// calculadora (<c>CALCULADO</c>, <c>CALCULO_SIMULADO</c>, <c>INCONSISTENCIA_ENTRADA</c>), ou
/// <c>INCONSISTENCIA_ENTRADA</c> nosso, quando a combinação está fora do formato. Com erro, os
/// tributos vêm nulos. <c>Fundamento</c> é a <c>memoriaCalculo</c> do item, nula quando não vem.
/// </summary>
public record AliquotaRtcDto(
    string Ncm,
    string Cst,
    string CClassTrib,
    string Estado,
    TributoRtcDto? Cbs,
    TributoRtcDto? IbsUf,
    TributoRtcDto? IbsMun,
    string? Fundamento,
    ErroRtcDto? Erro);

/// <summary>
/// Um tributo, em percentuais: a alíquota CHEIA (<c>pCBS</c>, <c>pIBSUF</c>, <c>pIBSMun</c>) e a
/// redução de 0 a 100 (<c>gRed.pRedAliq</c>; 0 sem <c>gRed</c>; 100 com alíquota zero — menos no
/// IBS municipal, que sem <c>gRed</c> próprio segue a redução do IBS estadual). A tela
/// calcula a efetiva: alíquota × (1 − redução ÷ 100).
/// </summary>
public record TributoRtcDto(decimal Aliquota, decimal Reducao);

/// <summary>
/// Um erro de item. <c>Codigo</c> é o <c>code</c> da calculadora (ex.: <c>REG-011</c>) ou o nosso
/// (<c>FORMATO_INVALIDO</c>): a tela decide pelo código, nunca pelo texto (D5).
/// </summary>
public record ErroRtcDto(string Codigo, string Mensagem);
