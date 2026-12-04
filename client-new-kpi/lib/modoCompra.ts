/**
 * O MODO do simulador (spec 2026-12-03-simulador-modo-compra-design; Gabriel, 03/12/2026):
 * Simulação ou Compra.
 *
 * Desde 04/12/2026 os dois modos têm UMA EDIÇÃO SÓ (Gabriel: "sincronize as edições da simulação
 * com o modo compra"): a grade mostra a simulação salva e o rascunho nos dois, e o "Salvar simulação"
 * grava nos dois. O que o modo muda é o resto da tela: na Compra, o carrinho e o termo; na Simulação,
 * os produtos novos. Antes a Compra abria limpa, com edições só dela na memória da aba, e trazia a
 * simulação pelo "Importar simulação" — isso saiu, com o teste dele (sp37).
 */
export type ModoDoSimulador = "simulacao" | "compra";
