import type { ApuracaoRentabilidade, OpcoesRentabilidade } from "@/types/rentabilidade";

/**
 * O pedido com que a tela abre. **Os padrões vêm do `/opcoes`** (`padroes`), nunca de
 * constantes aqui: a API é a dona do que a 9815 abre (R00). O que ela não manda, o pedido
 * deixa no neutro:
 *
 * - **Período:** `null`. É obrigatório e a pessoa o informa; a API recusa sem ele.
 * - **Agrupamentos:** `[]`. A pessoa escolhe.
 * - **Filiais:** a única da sessão, se for uma só; senão `[]` — não se apura filial que a
 *   pessoa não marcou.
 * - **Filtros:** os travados pelos acessos, já preenchidos (a API os impõe de qualquer jeito).
 * - FCont, CKT, fornecedor exclusivo, situação da venda e comparação de períodos: desligados.
 */
export function pedidoPadrao(
  opcoes: Pick<OpcoesRentabilidade, "padroes" | "acessos" | "filiais">,
): ApuracaoRentabilidade {
  const { padroes, acessos, filiais } = opcoes;
  return {
    filiais: filiais.length === 1 ? filiais.map((f) => f.codFilial) : [],
    inicio: null,
    fim: null,
    tipoAnalise: padroes.tipoAnalise,
    situacaoVenda: [],
    clienteEspecial: padroes.clienteEspecial,
    fCont: false,
    deduzirDevolucao: padroes.deduzirDevolucao,
    ckt: false,
    tiposCliente: [...padroes.tiposCliente],
    tiposVenda: [...padroes.tiposVenda],
    agrupamentos: [],
    filtros: { ...acessos.filtrosTravados },
    limiteGrafico: padroes.limiteGrafico,
    fornecedorExclusivo: false,
    comparacao: null,
  };
}

/** Meses do calendário que o período toca (01/11–30/11 = 1; 15/10–14/11 = 2). */
function mesesTocados(inicio: string, fim: string): number {
  const [ai, mi] = inicio.split("-").map(Number);
  const [af, mf] = fim.split("-").map(Number);
  return (af! - ai!) * 12 + (mf! - mi!) + 1;
}

/**
 * O aviso de antes de apurar, ou `null`. A ESPECIFICACAO §6.1 diz "mais de uma filial em mais
 * de um mês, ou agrupamento por pedido ou NF", sem fixar o que é "mais de um mês". **Escolha:
 * meses do calendário tocados pelo período** (15/10–14/11 toca dois), e não 30 dias: é a conta
 * que a pessoa faz de cabeça e a que erra para o lado seguro (avisa a mais, nunca a menos).
 * Sem período informado não há o que medir, e o aviso fica para depois (a API recusa o pedido
 * sem período).
 *
 * **Na comparação, os meses dos dois períodos se somam**: são duas consultas. Com mais de uma
 * filial, ela sempre avisa.
 */
export function pedidoPesado(pedido: ApuracaoRentabilidade): string | null {
  const motivos: string[] = [];

  const { inicio, fim, comparacao } = pedido;
  const comparados = comparacao?.inicio && comparacao.fim ? mesesTocados(comparacao.inicio, comparacao.fim) : 0;
  if (inicio && fim && pedido.filiais.length > 1 && mesesTocados(inicio, fim) + comparados > 1) {
    motivos.push(
      comparados > 0
        ? "Há mais de uma filial em dois períodos."
        : "Há mais de uma filial em um período de mais de um mês.",
    );
  }
  if (pedido.agrupamentos.includes("nf")) {
    motivos.push("Agrupar por NF gera uma linha por nota.");
  }
  if (pedido.agrupamentos.includes("pedido")) {
    motivos.push("Agrupar por pedido gera uma linha por pedido.");
  }

  if (motivos.length === 0) return null;
  return `${motivos.join(" ")} A apuração pode demorar e trazer muitas linhas. Apurar mesmo assim?`;
}
