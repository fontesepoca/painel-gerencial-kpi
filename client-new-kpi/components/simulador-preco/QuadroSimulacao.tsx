"use client";

import { filialInicialDoNovo } from "@/lib/filtroSimulador";
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatarPercentualLivre, formatarValor4 } from "@/lib/formato";
import { IconeAviso } from "@/components/simulador-preco/CelulasReforma";
import { ConfirmarDescarte } from "@/components/simulador-preco/ConfirmarDescarte";
import {
  CAMPOS_PERCENTUAIS,
  calcular,
  lerPercentual,
  lerPreco,
  percentuaisDe,
  percentuaisEfetivos,
  precoEfetivo,
  reformaPadrao,
  stEfetivo,
  type PercentuaisDaLinha,
} from "@/lib/simuladorPreco";
import { reformaDaLinha, type ContextoReforma } from "@/lib/reformaDaLinha";
import { caixasDasUnidades, dicaDaCaixa, fechaCaixa, lerQuantidade, textoDasSugestoes } from "@/lib/caixasNegociadas";
import { escolhasDoAjuste, motivoParaNaoEntrar, type ItemDoCarrinho } from "@/lib/carrinho";
import { itemParaOCarrinho } from "@/lib/carrinhoDaTela";
import {
  camposComTotais,
  familiaDoProduto,
  resumoDaFamilia,
  trocarTotais,
  type ResumoDaFamilia,
} from "@/lib/totaisDaNegociacao";
import { compraDaLinha, percentualStEntrada } from "@/lib/stEntrada";
import { erroDaMargem } from "@/lib/travaDaMargem";
import { explicacaoDaVerba, faltaBaseDaVerba, verbaTotalPct } from "@/lib/verbaTotal";
import { MemoriaReforma } from "@/components/simulador-preco/MemoriaReforma";
import { CascataDoPreco } from "@/components/simulador-preco/CascataDoPreco";
import { FaixaNetGross } from "@/components/simulador-preco/FaixaNetGross";
import { SeloDoCenario } from "@/components/simulador-preco/SeloDoCenario";
import type { NaturezaDoCenario } from "@/lib/cenariosReforma";
import type {
  AjusteDaLinha,
  CamposDaReforma,
  CampoPercentual,
  ProdutoNovo,
  ProdutoSimulado,
  TotaisDaFamilia,
  TotaisPorFamilia,
} from "@/types/simulador-preco";

/**
 * O quadro de um produto (D21): preço e percentuais editáveis, o resultado ao lado,
 * recalculado a cada tecla pelo mesmo `calcular()` da tabela.
 *
 * <b>É um rascunho até o Confirmar.</b> Produto do cadastro: Confirmar leva as alterações à
 * linha da tabela (D24). Produto novo: Confirmar o leva à seção "Produtos novos simulados"
 * (D26). Cancelar, Esc ou o X descartam o que foi digitado aqui, e perguntam antes se houver edição
 * (Gabriel, 28/12/2026).
 *
 * <b>`<dialog>` com `showModal`</b>: o navegador cuida do foco preso dentro do quadro, do Esc e
 * do fundo inerte. É também o que PADROES_DE_TELA §3 chama de "modal não imprime" — aceitável:
 * o quadro é ferramenta de simulação, não relatório.
 */

type Props =
  | {
      modo: "existente";
      /** A chave da linha (`chaveDaLinha`): o quadro se põe entre os ajustes da consulta. */
      chave: string;
      produto: ProdutoSimulado;
      ajuste: AjusteDaLinha | undefined;
      /** A caixa que vale na grade (spec 2026-12-28): a Qtd. negociada tem de fechá-la. Troca-se só na grade. */
      caixa: number;
      /**
       * Os ajustes da consulta (filial e região) e os totais da negociação por família (spec
       * 2026-12-01-simulador-totais-da-negociacao): a divisão soma as negociadas da família inteira.
       */
      ajustesDaConsulta: Readonly<Record<string, AjusteDaLinha>>;
      totais: Readonly<TotaisPorFamilia>;
      /**
       * `totais` só vem quando os totais da família mudaram no quadro: valem para TODOS os produtos
       * da família, e entram no rascunho junto com o ajuste, no Confirmar.
       */
      onConfirmar: (
        ajuste: AjusteDaLinha | undefined,
        totais?: { familia: number; valores: TotaisDaFamilia },
      ) => void;
      onFechar: () => void;
      /** O cenário e as alíquotas da página: a memória do preço novo usa os valores do quadro. */
      reforma: ContextoReforma;
      rotuloDoCenario: string;
      natureza: NaturezaDoCenario;
      /** A permissão da sessão (item 17 da rotina 201). Sem ela, a margem não fica abaixo da tabela de preço. */
      podeReduzirMargem: boolean;
      /** A pré-compra (spec 2026-12-03-pre-compra-carrinho-e-termo, 5.1). Ausente: sem o rodapé do carrinho. */
      carrinho?: CarrinhoDoQuadro;
    }
  | {
      modo: "novo";
      /** Ausente: produto novo do zero. Presente: reabrindo um já confirmado. */
      inicial: ProdutoNovo | undefined;
      /** As filiais da consulta (várias filiais, 01/12/2026): o produto novo escolhe uma. Vazia sem consulta. */
      filiais?: readonly string[];
      onConfirmar: (produto: ProdutoNovo) => void;
      onFechar: () => void;
    };

export interface CarrinhoDoQuadro {
  /** A chave da linha NA TELA (com a consulta): é a chave do item no carrinho. */
  chave: string;
  cenario: { id: string; rotulo: string };
  numRegiao: number | null;
  nomeRegiao: string;
  /**
   * O mesmo do Confirmar (ajuste e totais do quadro) e mais o item da filial aberta, congelado com o
   * que está no quadro. A filial é a da linha da grade (Gabriel, 03/12/2026): só ela entra.
   */
  onAdicionar: (
    ajuste: AjusteDaLinha | undefined,
    totais: { familia: number; valores: TotaisDaFamilia } | undefined,
    item: ItemDoCarrinho,
  ) => void;
}

/** Foco de teclado visível nos botões do quadro — o mesmo anel da tabela e da página. */
const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";

/** Número para dentro de um campo: vírgula decimal, sem separador de milhar. */
const paraCampo = (valor: number | null) => (valor === null ? "" : String(valor).replace(".", ","));

export function QuadroSimulacao(props: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  // Os valores de referência: os do SQL (produto do cadastro) ou zero (produto novo). São eles
  // que o ↺ de cada campo devolve, e é contra eles que um campo conta como "alterado".
  // Fixa durante a vida do quadro: ele é montado de novo a cada abertura.
  const [referencia] = useState<{ preco: number | null; percentuais: PercentuaisDaLinha; st: number }>(() => {
    if (props.modo === "existente") {
      return {
        // O campo do custo é o NET sem ST desde 10/12/2026 (spec 2026-12-10): a referência é o NET do SQL.
        preco: compraDaLinha(props.produto, undefined).net,
        percentuais: percentuaisDe(props.produto),
        st: props.produto.vlSt ?? 0,
      };
    }
    return {
      preco: null,
      percentuais: Object.fromEntries(CAMPOS_PERCENTUAIS.map(({ campo }) => [campo, 0])) as PercentuaisDaLinha,
      st: 0,
    };
  });

  // O ponto de partida: o que já está valendo na tabela (ou no produto novo reaberto).
  const [descricao, setDescricao] = useState(props.modo === "novo" ? (props.inicial?.descricao ?? "") : "");
  /**
   * "Modo auditoria" (spec 2026-12-02-simulador-quadro-simplificado): falso = a cascata simplificada,
   * que é o padrão; verdadeiro = as tabelas de sempre. Não é guardado: cada abertura começa simples.
   */
  const [auditoria, setAuditoria] = useState(false);
  /** A filial do produto novo: a dele, se já tinha; senão a 1ª da consulta. */
  const filiaisDoNovo = props.modo === "novo" ? (props.filiais ?? []) : [];
  const [filialDoNovo, setFilialDoNovo] = useState(
    props.modo === "novo" ? filialInicialDoNovo(props.inicial?.codFilial, props.filiais ?? []) : "",
  );
  const [preco, setPreco] = useState(() => {
    if (props.modo === "existente") return paraCampo(compraDaLinha(props.produto, props.ajuste).net);
    return props.inicial ? paraCampo(props.inicial.preco) : "";
  });
  // O ST em R$ (SQL v2, decisão V2): do quadro anterior, do ajuste, ou do SQL.
  const [st, setSt] = useState(() =>
    paraCampo(props.modo === "existente" ? stEfetivo(props.produto, props.ajuste) : (props.inicial?.st ?? 0)),
  );
  const [percentuais, setPercentuais] = useState<Record<CampoPercentual, string>>(() => {
    const partida =
      props.modo === "existente"
        ? percentuaisEfetivos(props.produto, props.ajuste)
        : (props.inicial?.percentuais ?? referencia.percentuais);
    return Object.fromEntries(
      CAMPOS_PERCENTUAIS.map(({ campo }) => [campo, paraCampo(partida[campo])]),
    ) as Record<CampoPercentual, string>;
  });

  // Os campos da Reforma (spec RTC, seção 3): só no produto do cadastro — o produto novo não tem
  // NCM nem classe, e fica fora do preço novo. Texto, como os outros campos; partem do ajuste.
  const [reformaTexto, setReformaTexto] = useState<CamposDaReformaEmTexto>(() =>
    paraTextoDaReforma(props.modo === "existente" ? props.ajuste?.reforma : undefined),
  );

  // Os totais da negociação da família do produto (Gabriel, 01/12/2026): a "memória
  // compartilhada" — o mesmo valor em todos os quadros da família. Texto, como os outros campos;
  // vazio = sem total (cada produto à mão). Família nula = produto sem fornecedor: sem a faixa.
  const familia = props.modo === "existente" ? familiaDoProduto(props.produto) : null;
  const [totaisIniciais] = useState<TotaisDaFamilia>(() =>
    props.modo === "existente" && familia !== null ? (props.totais[String(familia)] ?? {}) : {},
  );
  const [totaisTexto, setTotaisTexto] = useState(() => ({
    bonificacao: totaisIniciais.bonificacao === undefined ? "" : paraCampo(totaisIniciais.bonificacao),
    verba: totaisIniciais.verba === undefined ? "" : paraCampo(totaisIniciais.verba),
  }));

  // O "Desfazer alterações deste produto" (01/12/2026): o ponto de partida do SQL e dos padrões da
  // Reforma, e se algum campo está diferente dele agora.
  const precoDoSql = paraCampo(referencia.preco);
  const stDoSql = paraCampo(referencia.st);
  const percentuaisDoSql = Object.fromEntries(
    CAMPOS_PERCENTUAIS.map(({ campo }) => [campo, paraCampo(referencia.percentuais[campo])]),
  ) as Record<CampoPercentual, string>;
  const reformaPadraoTexto = paraTextoDaReforma(undefined);
  const temAlteracao =
    preco !== precoDoSql ||
    st !== stDoSql ||
    CAMPOS_PERCENTUAIS.some(({ campo }) => percentuais[campo] !== percentuaisDoSql[campo]) ||
    JSON.stringify(reformaTexto) !== JSON.stringify(reformaPadraoTexto);
  const desfazerTudo = () => {
    setPreco(precoDoSql);
    setSt(stDoSql);
    setPercentuais(percentuaisDoSql);
    setReformaTexto(reformaPadraoTexto);
  };

  // Sair sem confirmar com edição no quadro pergunta antes (Gabriel, 28/12/2026): a grade ficava com o valor antigo
  // sem ninguém avisar. A edição é a diferença para o que estava ao ABRIR, e não para o SQL (isso é o `temAlteracao`).
  // Campo novo no quadro entra aqui: a sp106 confere.
  const rascunho = JSON.stringify([descricao, filialDoNovo, preco, st, percentuais, reformaTexto, totaisTexto]);
  const [aoAbrir] = useState(rascunho);
  const temEdicaoNaoConfirmada = rascunho !== aoAbrir;
  const [perguntando, setPerguntando] = useState(false);
  const tentarFechar = () => {
    if (temEdicaoNaoConfirmada) setPerguntando(true);
    else props.onFechar();
  };

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  // ── A leitura do que está digitado ──
  const precoLido = lerPreco(preco);
  const precoInvalido = Number.isNaN(precoLido);
  const lidos = Object.fromEntries(
    CAMPOS_PERCENTUAIS.map(({ campo }) => {
      const v = lerPercentual(percentuais[campo]);
      // Vazio = zero no produto novo; no do cadastro, vazio volta ao SQL.
      return [campo, v === null ? referencia.percentuais[campo] ?? 0 : v];
    }),
  ) as Record<CampoPercentual, number>;
  const invalidos = CAMPOS_PERCENTUAIS.filter(({ campo }) => Number.isNaN(lidos[campo])).map((c) => c.campo);

  // A trava da margem (spec 2026-12-22): só no produto do cadastro — o novo não tem tabela de preço.
  const erroMargem =
    props.modo === "existente" ? erroDaMargem(lidos.margem, props.produto.margem, props.podeReduzirMargem) : null;

  const precoUsado = precoLido === null || precoInvalido ? (referencia.preco ?? 0) : precoLido;
  // ST: em reais, nunca negativo (lerPreco). Vazio volta ao do SQL (zero no produto novo).
  const stLido = lerPreco(st);
  const stInvalido = Number.isNaN(stLido);
  const stUsado = stLido === null || stInvalido ? referencia.st : stLido;
  // O custo da conta: no produto do cadastro, o NET digitado + ST de entrada (com o IPI do quadro), ou
  // o do SQL quando o NET é o do SQL ou está vazio — a mesma regra da grade (compraDaLinha). No produto
  // novo, o digitado, sem ST de entrada.
  const compra =
    props.modo === "existente"
      ? compraDaLinha(props.produto, { preco, precoNet: true, percentuais: { percIpi: lidos.percIpi } })
      : null;
  const custoUsado = compra?.custo ?? precoUsado;
  const r = invalidos.length === 0 && erroMargem === null && !precoInvalido && !stInvalido ? calcular(custoUsado, lidos, stUsado, compra?.netDigitado ? compra.net : undefined) : null;

  // Os campos da Reforma lidos: vazio = padrão (ausente); inválido = NaN, e trava o Confirmar.
  const camposReforma = lerCamposDaReforma(reformaTexto);
  const reformaInvalida = props.modo === "existente" && camposReforma === null;
  // A CAIXA (spec 2026-12-28, C8): a quantidade tem de fechar, como na grade. A que já estava gravada e não fecha
  // (a caixa mudou depois, ou veio de um pré-pedido) só avisa: não prende o Confirmar das outras edições.
  const caixa = props.modo === "existente" ? props.caixa : 1;
  const unidades = camposReforma?.qtdComprada ?? 0;
  const naoFecha = !fechaCaixa(unidades, caixa);
  const quantidadeRecusada =
    naoFecha && props.modo === "existente" && unidades !== (props.ajuste?.reforma?.qtdComprada ?? 0);
  // D13 sem padrão (Gabriel, 01/12/2026): verba % > 0 sem base escolhida trava o Confirmar.
  const faltaBaseVerba =
    props.modo === "existente" &&
    faltaBaseDaVerba({
      verbaPct: lerCampoDaReforma("verbaPct", reformaTexto.verbaPct) ?? 0,
      baseVerba: reformaTexto.baseVerba === "" ? null : reformaTexto.baseVerba,
    });

  // Os totais lidos: vazio = ausente; inválido = NaN, e trava o Confirmar. Fracionado vale.
  const totalBonificacao = lerNaoNegativo(totaisTexto.bonificacao);
  const totalVerba = lerNaoNegativo(totaisTexto.verba);
  const totaisInvalidos = Number.isNaN(totalBonificacao) || Number.isNaN(totalVerba);
  const valoresDosTotais: TotaisDaFamilia = {
    bonificacao: totalBonificacao === null || Number.isNaN(totalBonificacao) ? undefined : totalBonificacao,
    verba: totalVerba === null || Number.isNaN(totalVerba) ? undefined : totalVerba,
  };
  // Os campos que VALEM (com a parte dos totais) e o resumo da família, com o que está no quadro
  // AGORA: a mesma `camposComTotais` da grade, com este produto no lugar do ajuste salvo.
  const negociacaoAgora =
    props.modo === "existente" && familia !== null && camposReforma !== null
      ? {
          ...divisaoNoQuadro(props.chave, props.ajustesDaConsulta, props.totais, familia, camposReforma, valoresDosTotais),
          participa: (camposReforma.qtdComprada ?? 0) > 0,
        }
      : null;
  // Com um campo da Reforma inválido não há divisão nova: a faixa e os campos bloqueados ficam
  // com a ÚLTIMA divisão válida, em vez de sumir no meio da digitação (revisão de 01/12/2026).
  // Ajuste DURANTE o render (o padrão do React para "derivar de props/estado"), como na página.
  const [ultimaNegociacao, setUltimaNegociacao] = useState(negociacaoAgora);
  if (negociacaoAgora !== null && JSON.stringify(negociacaoAgora) !== JSON.stringify(ultimaNegociacao)) {
    setUltimaNegociacao(negociacaoAgora);
  }
  const negociacao = negociacaoAgora ?? ultimaNegociacao;
  const participa = negociacao?.participa ?? false;
  const bonificacaoTravada = negociacao !== null && participa && negociacao.resumo.bonificacaoInformada;
  const verbaTravada = negociacao !== null && participa && negociacao.resumo.verbaInformada;

  // O preço novo com o que está no quadro AGORA (preço, percentuais, ST e campos da Reforma):
  // a mesma `reformaDaLinha` da grade, com a linha calculada do quadro.
  const reformaDoQuadro =
    props.modo === "existente" && r !== null && camposReforma !== null
      ? reformaDaLinha(
          {
            produto: props.produto,
            linha: r,
            percentuais: lidos,
            st: stUsado,
            campos: negociacao?.efetivos ?? camposReforma,
          },
          props.reforma,
        )
      : null;

  const faltaDescricao = props.modo === "novo" && descricao.trim() === "";
  const faltaPreco = props.modo === "novo" && precoLido === null;
  const podeConfirmar = r !== null && !faltaDescricao && !faltaPreco && !reformaInvalida && !quantidadeRecusada && !faltaBaseVerba && !totaisInvalidos;

  /** O que o Confirmar leva à linha: só o que difere do SQL, e os totais quando mudaram. */
  const montarAjuste = (): {
    ajuste: AjusteDaLinha | undefined;
    totais: { familia: number; valores: TotaisDaFamilia } | undefined;
  } => {
    // Só o que difere do SQL vira ajuste: o resto continua seguindo o banco (spec §3.6).
    const trocados = Object.fromEntries(
      CAMPOS_PERCENTUAIS.filter(({ campo }) => lidos[campo] !== (referencia.percentuais[campo] ?? 0)).map(
        ({ campo }) => [campo, lidos[campo]],
      ),
    );
    const ajuste: AjusteDaLinha = {};
    if (precoUsado !== referencia.preco) {
      ajuste.preco = preco;
      ajuste.precoNet = true;
    }
    if (Object.keys(trocados).length > 0) ajuste.percentuais = trocados;
    if (stUsado !== referencia.st) ajuste.st = stUsado;
    // Só os campos fora do padrão; todos no padrão = sem `reforma` (nunca se guarda uma
    // `reforma` só de padrões — achado adiado da Task 7).
    // A família vai junto (01/12/2026): a divisão dos totais lê os ajustes de toda a família,
    // inclusive os de produtos fora da página aberta.
    if (camposReforma !== null && !reformaPadrao(camposReforma)) {
      ajuste.reforma = familia === null ? semPadroes(camposReforma) : { ...semPadroes(camposReforma), familia };
    }
    const totaisMudaram =
      familia !== null &&
      (valoresDosTotais.bonificacao !== totaisIniciais.bonificacao || valoresDosTotais.verba !== totaisIniciais.verba);
    return {
      ajuste: Object.keys(ajuste).length > 0 ? ajuste : undefined,
      totais: totaisMudaram ? { familia, valores: valoresDosTotais } : undefined,
    };
  };

  const confirmar = () => {
    if (!podeConfirmar) return;
    if (props.modo === "existente") {
      const { ajuste, totais } = montarAjuste();
      props.onConfirmar(ajuste, totais);
    } else {
      props.onConfirmar({
        id: props.inicial?.id ?? crypto.randomUUID(),
        descricao: descricao.trim(),
        preco: precoUsado,
        percentuais: lidos,
        st: stUsado,
        ...(filialDoNovo !== "" ? { codFilial: filialDoNovo } : {}),
      });
    }
  };

  // ── O carrinho (spec 5.1): a filial aberta com o que está no quadro; as outras como a página mandou ──
  const carrinho = props.modo === "existente" ? props.carrinho : undefined;
  const camposQueValem = negociacao?.efetivos ?? camposReforma ?? undefined;
  const motivoDosCampos = erroMargem === null ? "Corrija os campos marcados no quadro." : `Margem: ${erroMargem}`;
  const motivoDaAberta = !podeConfirmar
    ? motivoDosCampos
    : reformaDoQuadro === null
      ? "Sem preço novo calculado nesta filial."
      : motivoParaNaoEntrar(camposQueValem, reformaDoQuadro, caixa);
  const podeAdicionar = podeConfirmar && motivoDaAberta === null;
  const adicionar = () => {
    if (!carrinho || !podeAdicionar || props.modo !== "existente" || r === null) return;
    const { ajuste, totais } = montarAjuste();
    const { item } = itemParaOCarrinho({
      chave: carrinho.chave,
      produto: props.produto,
      linha: r,
      // Os percentuais digitados no quadro: os mesmos do `r` (revisão final, I1).
      percentuais: lidos,
      // O NET e o ST de entrada do quadro (spec 2026-12-10); `compra` só é nula no produto novo.
      compra: compra ?? { net: custoUsado, stEntrada: 0 },
      reforma: reformaDoQuadro,
      campos: camposQueValem,
      cenario: carrinho.cenario,
      numRegiao: carrinho.numRegiao,
      nomeRegiao: carrinho.nomeRegiao,
      escolhas: escolhasDoAjuste(ajuste),
      agora: new Date(),
    });
    if (!item) return;
    carrinho.onAdicionar(ajuste, totais, item);
  };

  const p = props.modo === "existente" ? props.produto : null;
  // O ST de entrada como linha da tabela do quadro (Gabriel, 10/12/2026).
  const stEntradaDaTabela = p && compra ? { valor: compra.stEntrada, percentual: percentualStEntrada(p) } : undefined;
  const semPreco = r !== null && (r.indice <= 0 || r.prFuturo === null);
  // A variação é do PREÇO FINAL (V1): é ele que está em destaque.
  const variacao =
    p && r && !semPreco && p.prFinal !== null && r.prFinal !== null ? r.prFinal - p.prFinal : null;
  const linhaDoNcm = p
    ? `NCM ${p.ncm ?? "—"}${p.descricaoTributacao ? ` · ${p.descricaoTributacao}` : " · sem tributação de CBS para o NCM"}`
    : "Produto hipotético: percentuais digitados, sem SQL por trás.";

  // ── Os campos, montados uma vez e distribuídos pelo layout de cada modo ──
  // (Gabriel, 30/11/2026: quadro sem rolagem — no produto do cadastro eles vão em grupos.)
  const campoPreco = (className?: string) => (
    <Campo
      rotulo={p ? "NET s/ ST (R$)" : "Custo (R$)"}
      rotuloCompleto={p ? "Custo NET (sem ST) (R$)" : "Custo de compra (R$)"}
      info={p ? "O custo sem ST. O ST de entrada vem da última entrada (PCEST) e entra no custo da conta." : undefined}
      className={className}
      erro={precoInvalido ? "Custo inválido." : faltaPreco ? "Informe o custo." : undefined}
      alterado={p !== null && !precoInvalido && precoUsado !== referencia.preco}
      original={p ? formatarValor4(referencia.preco ?? 0) : undefined}
      onRedefinir={p ? () => setPreco(paraCampo(referencia.preco)) : undefined}
    >
      {(id) => (
        <input
          id={id}
          inputMode="decimal"
          value={preco}
          onChange={(e) => setPreco(e.target.value)}
          className={cn(campo(precoInvalido, false), "tabular bg-[var(--primary-dim)] text-right")}
        />
      )}
    </Campo>
  );

  // O custo com ST e o ST de entrada, só leitura, ao lado do NET (spec 2026-12-10).
  const camposDaEntrada = (className?: string) =>
    compra === null ? null : (
      <>
        <Campo rotulo="ST entrada (R$)" className={className} nota={p ? `${formatarPercentualLivre(percentualStEntrada(p))}%` : undefined} notaDica="O % do ST de entrada: (1 + IVA) × alíquota interna − alíquota externa." info="(1 + IVA) × alíquota interna − alíquota externa, com os percentuais da última entrada (PCEST). Não é o ST de saída.">
          {(id) => (
            <input id={id} readOnly tabIndex={-1} value={formatarValor4(compra.stEntrada)} className={cn(campo(false, false), "tabular text-right text-[var(--text-secondary)]")} />
          )}
        </Campo>
        <Campo rotulo="Custo c/ ST (R$)" rotuloCompleto="Custo de compra com ST (R$)" className={className} info="NET + ST entrada: o custo que entra na conta do preço.">
          {(id) => (
            <input id={id} readOnly tabIndex={-1} value={formatarValor4(compra.custo)} className={cn(campo(false, false), "tabular text-right text-[var(--text-secondary)]")} />
          )}
        </Campo>
      </>
    );

  // O ST ao lado do preço: os dois em R$. É o ST de SAÍDA (o VLST da tabela de preço).
  const campoSt = (className?: string) => (
    <Campo
      rotulo="ST saída (R$)"
      className={className}
      info="O VLST da tabela de preço. Não depende do custo de compra; entra só no preço final."
      erro={stInvalido ? "Valor inválido." : undefined}
      alterado={p !== null && !stInvalido && stUsado !== referencia.st}
      original={p ? formatarValor4(referencia.st) : undefined}
      onRedefinir={p ? () => setSt(paraCampo(referencia.st)) : undefined}
    >
      {(id) => (
        <input
          id={id}
          inputMode="decimal"
          value={st}
          placeholder="0"
          onChange={(e) => setSt(e.target.value)}
          className={cn(campo(stInvalido, p !== null && stUsado !== referencia.st), "tabular text-right")}
        />
      )}
    </Campo>
  );

  // O IBS à vista (Gabriel, 16/12/2026), só leitura, ao lado da CBS: a alíquota efetiva da Reforma
  // da linha (cenário × redução da calculadora; estadual + municipal), a mesma "IBS %" da grade. O
  // SQL não tem IBS: ele não entra no preço atual, só no preço depois da Reforma, e muda em Parâmetros.
  const resultadoReforma = reformaDoQuadro?.caso === "calculado" ? reformaDoQuadro.resultado : null;
  const ibsDaReforma = resultadoReforma?.efetivaIbs ?? null;
  // A CBS à vista é a do CENÁRIO (Gabriel, 17/12/2026), como o IBS: a do SQL (a do preço atual) ao
  // lado do IBS do cenário parecia divergir da conta do quadro. A do SQL fica na dica.
  const cbsDaReforma = resultadoReforma?.efetivaCbs ?? null;
  const dicaCbs =
    "Da Reforma, só leitura: a alíquota efetiva da CBS do cenário, a mesma da coluna CBS % da grade e da conta abaixo. " +
    `O preço atual usa a do SQL: ${formatarPercentualLivre(referencia.percentuais.percCbs ?? 0)}%. Altere em Parâmetros, no cabeçalho`;
  const dicaIbs =
    "Da Reforma, só leitura: a alíquota efetiva do IBS da linha, a mesma da coluna IBS % da grade. " +
    "Não entra no preço atual (o SQL não tem IBS), só no preço depois da Reforma. Altere em Parâmetros, no cabeçalho" +
    (resultadoReforma?.efetivaIbsUf != null && resultadoReforma.efetivaIbsMun != null
      ? `. Estadual ${formatarPercentualLivre(resultadoReforma.efetivaIbsUf)}% + municipal ${formatarPercentualLivre(resultadoReforma.efetivaIbsMun)}%`
      : "");
  const campoIbs = (
    <Campo rotulo="IBS (%)" info={dicaIbs} nota="da Reforma" notaDica={dicaIbs}>
      {(id) => (
        <input
          id={id}
          readOnly
          tabIndex={-1}
          value={ibsDaReforma === null ? "" : formatarPercentualLivre(ibsDaReforma)}
          placeholder="—"
          className={cn(
            campo(false, false),
            "tabular text-right cursor-not-allowed border-dashed! bg-transparent! text-[var(--text-secondary)]",
          )}
        />
      )}
    </Campo>
  );

  const camposPct = Object.fromEntries(
    CAMPOS_PERCENTUAIS.map(({ campo: c, rotulo, info }) => {
      const erro = invalidos.includes(c) ? "Percentual inválido." : c === "margem" ? erroMargem : null;
      const invalido = erro !== null;
      // A margem barrada continua "alterada": o ↺ ao lado do erro a devolve à da tabela.
      const alterado = !invalidos.includes(c) && lidos[c] !== (referencia.percentuais[c] ?? 0);
      // Gabriel, 01/12/2026: sem rolagem lateral — rótulo de uma linha: o curto à vista, o inteiro na dica.
      const curto = ROTULO_CURTO[c] ?? rotulo;
      return [
        c,
        <Campo
          key={c}
          // No produto novo, três por linha na grade de 6; no do cadastro, cada um numa coluna.
          // No produto do cadastro, a CBS ocupa DUAS colunas (Gabriel, 01/12/2026): numa só, a nota
          // "só no preço atual" espremia o rótulo até cortá-lo.
          className={p === null ? "sm:col-span-2" : c === "percCbs" ? "col-span-2" : undefined}
          rotulo={`${curto} (%)`}
          rotuloCompleto={`${rotulo} (%)`}
          // CBS e IBS não se alteram no quadro (Gabriel, 14/12/2026): no produto do cadastro, a % CBS é
          // a do SQL, só leitura, e só vale para o preço atual; a do preço novo se altera em Parâmetros.
          info={
            c === "percCbs" && p !== null
              ? dicaCbs
              : info
          }
          nota={c === "percCbs" && p !== null ? "altere em Parâmetros" : undefined}
          notaDica={c === "percCbs" && p !== null ? dicaCbs : undefined}
          erro={erro ?? undefined}
          alterado={p !== null && alterado}
          original={p ? `${paraCampo(referencia.percentuais[c] ?? 0)}%` : undefined}
          onRedefinir={p && c !== "percCbs" ? () => setPercentuais((t) => ({ ...t, [c]: paraCampo(referencia.percentuais[c]) })) : undefined}
        >
          {(id) => (
            <input
              id={id}
              inputMode="decimal"
              value={c === "percCbs" && p !== null ? (cbsDaReforma === null ? "" : formatarPercentualLivre(cbsDaReforma)) : percentuais[c]}
              placeholder={c === "percCbs" && p !== null ? "—" : "0"}
              readOnly={c === "percCbs" && p !== null}
              tabIndex={c === "percCbs" && p !== null ? -1 : undefined}
              onChange={(e) => setPercentuais((t) => ({ ...t, [c]: e.target.value }))}
              className={cn(
                campo(invalido, p !== null && alterado),
                "tabular text-right",
                // Só leitura à vista (nos dois temas): sem fundo e com a borda tracejada. O `!` porque o
                // `cn` não resolve conflito com o fundo e a borda que o `campo` já traz.
                c === "percCbs" && p !== null && "cursor-not-allowed border-dashed! bg-transparent! text-[var(--text-secondary)]",
              )}
            />
          )}
        </Campo>,
      ];
    }),
  ) as Record<CampoPercentual, React.ReactNode>;

  // Os 6 campos numéricos da Reforma (só no produto do cadastro).
  const camposReformaNum = Object.fromEntries(
    CAMPOS_DA_REFORMA.map(({ campo: c, rotulo, rotuloCompleto, info }) => {
      const lido = lerCampoDaReforma(c, reformaTexto[c]);
      const invalido = Number.isNaN(lido);
      const alterado = !invalido && (lido ?? 0) !== 0;
      const daCaixa = c === "qtdComprada" && !invalido && unidades > 0;
      const recusada = daCaixa && quantidadeRecusada;
      // Embaixo da quantidade (28/12/2026): "2 cx de 24", ou "Use 24 ou 48" se não fecha.
      const textoDaCaixa = naoFecha
        ? `Use ${textoDasSugestoes(unidades, caixa)}`
        : `${quantidade(caixasDasUnidades(unidades, caixa) ?? 0)} cx de ${quantidade(caixa)}`;
      const dicaDaQuantidade = naoFecha ? dicaDaCaixa(unidades, caixa) : "As caixas da quantidade, pela Qt unid. cx do cadastro.";
      // Total da negociação informado: o campo mostra a parte do produto, bloqueado (01/12/2026).
      const travado =
        negociacao === null
          ? null
          : c === "qtdBonificada" && bonificacaoTravada
            ? {
                valor: negociacao.efetivos.qtdBonificada ?? 0,
                dica: `Vem da bonificação total da negociação (${quantidade(negociacao.resumo.bonificacaoTotal)} un ÷ ${quantidade(negociacao.resumo.somaNegociadas)} negociadas). Apague o total para voltar ao valor deste produto.`,
              }
            : c === "verbaFixa" && verbaTravada
              ? {
                  valor: negociacao.efetivos.verbaFixa ?? 0,
                  dica: `Vem da verba total da negociação (R$ ${formatarValor4(negociacao.resumo.verbaTotal)} ÷ ${quantidade(negociacao.resumo.somaNegociadas)} negociadas). Apague o total para voltar ao valor deste produto.`,
                }
              : null;
      if (travado !== null) {
        return [
          c,
          <Campo key={c} rotulo={rotulo}
          rotuloCompleto={rotuloCompleto} info={travado.dica} nota="do total" notaDica={travado.dica}>
            {(id) => (
              <input
                id={id}
                readOnly
                value={formatarValor4(travado.valor)}
                title={travado.dica}
                className={cn(
                  campo(false, false),
                  "tabular cursor-not-allowed bg-[var(--surface-3)] text-right text-[var(--text-secondary)]",
                )}
              />
            )}
          </Campo>,
        ];
      }
      return [
        c,
        <Campo
          key={c}
          rotulo={rotulo}
          rotuloCompleto={rotuloCompleto}
          info={info}
          erro={
            invalido
              ? EM_PERCENTUAL.has(c)
                ? "Percentual entre 0 e 100."
                : "Valor inválido."
              : recusada
                ? textoDaCaixa
                : undefined
          }
          alterado={alterado}
          original="0"
          textoAlterado={daCaixa ? textoDaCaixa : "Padrão 0"}
          dicaDoEstado={daCaixa ? dicaDaQuantidade : undefined}
          atencao={daCaixa && naoFecha}
          // Bonificada sem comprada: sem rateio (30/11/2026) — o campo pede a comprada.
          nota={c === "qtdComprada" && faltaQtdComprada(reformaTexto) ? "informe p/ ratear" : undefined}
          notaDica="Informe a qtd. negociada para ratear a bonificação."
          destaque={c === "qtdComprada"}
          onRedefinir={() => setReformaTexto((t) => ({ ...t, [c]: "" }))}
        >
          {(id) => (
            <input
              id={id}
              inputMode="decimal"
              value={reformaTexto[c]}
              placeholder="0"
              onChange={(e) => setReformaTexto((t) => ({ ...t, [c]: e.target.value }))}
              title={daCaixa && naoFecha ? dicaDaQuantidade : undefined}
              className={cn(campo(invalido || recusada, alterado, c === "qtdComprada"), "tabular text-right")}
            />
          )}
        </Campo>,
      ];
    }),
  ) as Record<CampoNumericoDaReforma, React.ReactNode>;

  return (
    <>
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      // O Esc é tratado na TECLA: no segundo seguido, o Chrome fecha o <dialog> sem deixar impedir, e a pergunta
      // apareceria sem o quadro atrás. Ele para aqui, senão o mesmo Esc também sairia da tela cheia.
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        tentarFechar();
      }}
      onCancel={(e) => {
        // O "voltar" do celular: o próprio <dialog> fecharia, mas quem decide o que está aberto é a página.
        e.preventDefault();
        tentarFechar();
      }}
      // Sem barra de rolagem sempre que a tela comporta (Gabriel, 27/11/2026): no produto do
      // cadastro o quadro fica mais largo e a memória do preço novo vai para uma 3ª coluna, ao
      // lado, em vez de embaixo. A rolagem vertical fica só de reserva para telas pequenas.
      // Gabriel, 01/12/2026: sem rolagem lateral. A causa real era a faixa dos totais (caixas com
      // `w-full` + `shrink-0` numa linha sem quebra) e os grupos em subgrid; foram refeitos. O
      // `overflow-x-hidden` é só rede de segurança — nada aqui dentro deve passar da largura.
      className={cn(
        "m-auto max-h-[calc(100dvh-2rem)] overflow-x-hidden overflow-y-auto rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50",
        props.modo === "existente" ? "w-[min(100rem,calc(100vw-2rem))]" : "w-[min(60rem,calc(100vw-2rem))]",
      )}
    >
      <form
        // Sem o autocompletar do navegador nos campos de número (01/12/2026): a lista "123" que ele
        // abria por cima do campo cobria o quadro.
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          confirmar();
        }}
      >
        {/* Gabriel, 30/11/2026: quadro sem rolagem. O título e o NCM numa linha só, o cenário da
            Reforma ao lado (saiu de cima das tabelas), e Cancelar/Confirmar aqui em cima — o
            rodapé deixou de existir. O cabeçalho está DENTRO do <form>: o Confirmar continua
            `type="submit"`, e o Enter num campo continua confirmando. */}
        {/* Gabriel, 01/12/2026: sem rolagem lateral. À esquerda o produto e o NCM, que encolhem com
            reticências (`min-w-0`); à direita o cenário, o selo e os botões, que nunca saem da tela. */}
        <header className="flex min-w-0 items-center gap-3 border-b border-[var(--border)] px-5 py-2">
          <div className="flex min-w-0 flex-1 items-baseline gap-x-3">
            {/* A FILIAL do quadro em destaque amarelo (Gabriel, 03/12/2026): o mesmo produto tem um
                quadro por filial, e é ela que vai para o carrinho. O tom é o `--warning` da casa (o do
                selo "estimativa"), que muda com o tema. Fora do <h2> para não sumir nas reticências. */}
            {p?.codFilial && (
              <span
                aria-hidden
                className="tabular shrink-0 self-center rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-2 py-0.5 font-bold whitespace-nowrap text-[var(--warning)]"
              >
                Filial {p.codFilial.trim()}
              </span>
            )}
            <h2
              id={idTitulo}
              title={p ? `${p.codProd} · ${p.descricao}${p.codFilial ? ` — filial ${p.codFilial.trim()}` : ""}` : undefined}
              className="min-w-0 truncate text-[length:var(--fs-base)] font-semibold"
            >
              {p ? (
                <>
                  <span className="tabular text-[var(--text-muted)]">{p.codProd}</span> · {p.descricao}
                  {/* A filial vai no selo amarelo à esquerda; aqui só para o leitor de tela. */}
                  {p.codFilial && <span className="sr-only"> — filial {p.codFilial.trim()}</span>}
                </>
              ) : props.modo === "novo" && props.inicial ? (
                "Produto novo simulado"
              ) : (
                "Simular novo produto"
              )}
            </h2>
            <p title={linhaDoNcm} className="min-w-0 flex-1 truncate text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
              {linhaDoNcm}
            </p>
          </div>
          {props.modo === "existente" && (
            <span className="flex min-w-0 shrink items-center gap-2">
              <span
                title={`Reforma — ${props.rotuloDoCenario}`}
                className="min-w-0 truncate text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]"
              >
                Reforma — {props.rotuloDoCenario}
              </span>
              <span className="shrink-0">
                <SeloDoCenario natureza={props.natureza} compacto />
              </span>
            </span>
          )}
          {/* "Desfazer alterações deste produto" (Gabriel, 01/12/2026), à esquerda do Cancelar: volta
              TODOS os campos do quadro ao SQL e aos padrões da Reforma de uma vez — o ↺ de cada campo
              faz o mesmo, um a um. Como o resto do quadro, só vale no Confirmar. Os totais da
              negociação ficam: são da família inteira, não deste produto. */}
          {props.modo === "existente" && (
            // Um interruptor (Gabriel, 02/12/2026), no desenho do "Tema escuro" do cabeçalho: ligado =
            // modo auditoria (as tabelas de sempre); desligado = a visão simplificada, o padrão.
            <button
              type="button"
              role="switch"
              aria-checked={auditoria}
              onClick={() => setAuditoria((a) => !a)}
              title={
                auditoria
                  ? "Desligar: volta à visão simplificada, do custo ao preço de venda numa tabela só"
                  : "Ligar: mostra o passo a passo da conta, em quatro tabelas (Entrada, Custo, Saída, Reforma e preço)"
              }
              className={cn(
                FOCO,
                "flex h-8 shrink-0 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 whitespace-nowrap text-[length:var(--fs-apoio)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              <span
                aria-hidden
                className="relative h-5 w-9 shrink-0 rounded-full transition-colors duration-[var(--dur-fast)]"
                style={{ background: auditoria ? "var(--primary)" : "var(--surface-4)" }}
              >
                <span
                  className="absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.35)] transition-transform duration-[var(--dur-fast)] motion-reduce:transition-none"
                  style={{ transform: auditoria ? "translateX(1rem)" : "translateX(0)" }}
                />
              </span>
              Modo auditoria
            </button>
          )}
          {props.modo === "existente" && (
            <button
              type="button"
              onClick={desfazerTudo}
              disabled={!temAlteracao}
              title={
                temAlteracao
                  ? "Volta este produto ao SQL: custo de compra, ST, percentuais e campos da Reforma. Vale ao clicar em Confirmar. Os totais da negociação da família não mudam."
                  : "Este produto já está como no SQL"
              }
              className={cn(
                FOCO,
                "h-8 shrink-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3 whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
              )}
            >
              ↺ Desfazer alterações deste produto
            </button>
          )}
          <button
            type="button"
            onClick={tentarFechar}
            className={cn(FOCO, "h-8 shrink-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3 text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]")}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!podeConfirmar}
            className={cn(
              FOCO,
              "h-8 shrink-0 rounded-[var(--radius-md)] px-4 font-medium",
              podeConfirmar
                ? "bg-[var(--primary)] text-white hover:brightness-110"
                : "cursor-not-allowed bg-[var(--surface-3)] text-[var(--text-muted)]",
            )}
          >
            Confirmar
          </button>
          <button
            type="button"
            onClick={tentarFechar}
            aria-label="Fechar sem confirmar"
            className={cn(FOCO, "grid size-8 shrink-0 place-items-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]")}
          >
            ✕
          </button>
        </header>

        <div
          className={
            // Produto do cadastro (Gabriel, 30/11/2026): os campos em cima, como um cabeçalho fixo, e
            // embaixo as categorias da conta lado a lado. Produto novo: campos e resultado em 2
            // colunas, como antes. Os casos no condicional: o `cn` não resolve conflito de classes.
            props.modo === "existente"
              ? "flex flex-col gap-2 px-5 pb-3"
              : "grid gap-4 px-5 py-4 md:grid-cols-[1.3fr_1fr]"
          }
        >
          {props.modo === "existente" ? (
            // ── Os campos do produto do cadastro ── Gabriel, 01/12/2026: sem rolagem lateral. UMA
            // grade corrida para todos os campos (`auto-fill` com mínimo de 8,5rem): ela nunca fica
            // mais larga que o quadro, só muda o número de colunas. A categoria de cada campo vem na
            // cor do PRÓPRIO campo (as cores das tabelas logo abaixo); o grupo é só semântico
            // (`display: contents`), sem largura nenhuma. Continua grudado no topo ao rolar.
            <div className="sticky top-0 z-10 flex min-w-0 flex-col gap-1 border-b border-[var(--border)] bg-[var(--surface-1)] py-2">
              {/* `gap-y-5`: o espaço entre as linhas recebe o estado de cada campo (SQL, Padrão, erro, nota),
                  que fica embaixo do campo sem empurrar nada (Gabriel, 01/12/2026). */}
              {/* Os campos em TRÊS LINHAS (Gabriel, 02/12/2026): Entrada, Custo e Saída — os mesmos
                  campos de antes, só reorganizados. Cada linha é uma grade corrida (auto-fill de
                  8,5rem) e quebra sozinha se faltar largura; o `gap-y-5` e o `pb-4` abrem o espaço
                  do estado embaixo de cada campo. */}
              <LinhaDeCampos nome="Entrada" cor="entrada">
                <Grupo nome="Compra" cor="compra">
                  {campoPreco()}
                  {camposDaEntrada()}
                </Grupo>
                <Grupo nome="Entrada" cor="entrada">
                  {camposPct.percIpi}
                  {camposPct.percIcmsEnt}
                  {camposPct.percBaseRedEnt}
                  {/* PIS e COFINS: um campo só, que vale na entrada e na saída (a dica diz). */}
                  {camposPct.perPis}
                  {camposPct.perCofins}
                  {camposPct.percFreteFob}
                </Grupo>
              </LinhaDeCampos>
              <LinhaDeCampos nome="Custo" cor="custo">
                <Grupo nome="Custo" cor="custo">
                  {camposPct.percCbs}
                  {campoIbs}
                </Grupo>
                {/* Os campos da Reforma (spec RTC, seção 3): bonificação e verba. */}
                <Grupo nome="Reforma" cor="reforma">
                  {camposReformaNum.qtdComprada}
                  {camposReformaNum.qtdBonificada}
                  <Campo
                    rotulo="Bonif. crédito?"
                    rotuloCompleto="Bonificação gera crédito?"
                    info="D16. Padrão: NÃO."
                    alterado={reformaTexto.bonifGeraCredito}
                    textoAlterado="Padrão NÃO"
                    onRedefinir={() => setReformaTexto((t) => ({ ...t, bonifGeraCredito: false }))}
                  >
                    {(id) => (
                      <select
                        id={id}
                        value={reformaTexto.bonifGeraCredito ? "SIM" : "NAO"}
                        onChange={(e) => setReformaTexto((t) => ({ ...t, bonifGeraCredito: e.target.value === "SIM" }))}
                        className={campo(false, reformaTexto.bonifGeraCredito)}
                      >
                        <option value="NAO">NÃO</option>
                        <option value="SIM">SIM</option>
                      </select>
                    )}
                  </Campo>
                  {camposReformaNum.verbaPct}
                  {/* O sell in, o sell out e a soma dos três (spec 2026-12-30-simulador-sell-in-e-sell-out). */}
                  {camposReformaNum.sellInPct}
                  {camposReformaNum.sellOutPct}
                  {/* Sem o ⓘ, que cortaria o nome ao lado da "Verba tot. (R$)": a explicação está na dica do campo. */}
                  <Campo rotulo="Verba total %" rotuloCompleto="Verba total (%): verba + sell in + sell out">
                    {(id) => (
                      <input
                        id={id}
                        readOnly
                        tabIndex={-1}
                        value={camposReforma === null ? "—" : paraCampo(verbaTotalPct(camposReforma))}
                        title={`É só a soma: no preço, a verba entra sobre a Base da verba, e o sell in e o sell out, sobre o NET.\n${explicacaoDaVerba({ ...camposReforma, verbaFixa: 0 }) ?? ""}`.trim()}
                        className={cn(campo(false, false), "tabular bg-[var(--surface-3)] text-right text-[var(--text-secondary)]")}
                      />
                    )}
                  </Campo>
                  {/* D13 sem padrão (Gabriel, 01/12/2026): começa vazio, e com verba % o comprador
                      TEM de escolher — sem a base, o Confirmar fica travado. */}
                  <Campo
                    rotulo="Base verba"
                    rotuloCompleto="Base da verba"
                    info="D13. NET: sobre o custo NET; GROSS: sobre o preço médio. Sem padrão: obrigatória quando há verba %. O sell in e o sell out são sempre sobre o NET."
                    erro={faltaBaseVerba ? "escolha NET ou GROSS" : undefined}
                  >
                    {(id) => (
                      <select
                        id={id}
                        value={reformaTexto.baseVerba}
                        aria-invalid={faltaBaseVerba}
                        onChange={(e) =>
                          setReformaTexto((t) => ({
                            ...t,
                            baseVerba: e.target.value === "GROSS" ? "GROSS" : e.target.value === "NET" ? "NET" : "",
                          }))
                        }
                        className={campo(faltaBaseVerba, false)}
                      >
                        <option value="">Escolha…</option>
                        <option value="NET">NET</option>
                        <option value="GROSS">GROSS</option>
                      </select>
                    )}
                  </Campo>
                  {camposReformaNum.verbaFixa}
                </Grupo>
                {negociacao !== null && familia !== null && (
                  <CamposDosTotais
                    familia={familia}
                    resumo={negociacao.resumo}
                    participa={participa}
                    texto={totaisTexto}
                    invalidos={{ bonificacao: Number.isNaN(totalBonificacao), verba: Number.isNaN(totalVerba) }}
                    onTexto={(campoDoTotal, valor) => setTotaisTexto((t) => ({ ...t, [campoDoTotal]: valor }))}
                  />
                )}
              </LinhaDeCampos>
              <LinhaDeCampos nome="Saída" cor="saida">
                <Grupo nome="Saída" cor="saida">
                  {camposPct.margem}
                  {camposPct.percIcmsSaid}
                  {campoSt()}
                </Grupo>
              </LinhaDeCampos>
              {/* A família dos totais numa linha miúda embaixo da grade (antes era uma faixa que esticava). */}
              {negociacao !== null && familia !== null && (
                <p
                  title={textoDaFamilia(familia, negociacao.resumo, participa, p?.codFilial).extenso}
                  // O `pb-4` da grade acima abre o espaço do texto embaixo dos campos da última linha
                  // (SQL, Padrão, nota), que antes ficava por cima desta linha (Gabriel, 01/12/2026).
                  className="min-w-0 truncate text-[length:var(--fs-apoio)] text-[var(--text-muted)]"
                >
                  Totais da negociação: {textoDaFamilia(familia, negociacao.resumo, participa, p?.codFilial).curto}
                </p>
              )}
            </div>
          ) : (
            // ── Os campos do produto novo ── Em 6 colunas finas (Gabriel, 25/11/2026): os
            // percentuais ocupam 2 (três por linha), Custo de compra e ST ocupam 3 (lado a lado).
            <div className="grid content-start gap-x-3 gap-y-2 sm:grid-cols-6">
              <Campo
                rotulo="Descrição"
                className={filiaisDoNovo.length > 0 ? "sm:col-span-4" : "sm:col-span-6"}
                erro={faltaDescricao ? "Informe a descrição." : undefined}
              >
                {(id) => (
                  <input
                    id={id}
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    placeholder="Ex.: Arroz 5 kg marca X"
                    className={campo(false, false)}
                  />
                )}
              </Campo>
              {/* A filial do produto novo (várias filiais, 01/12/2026): entre as da consulta. */}
              {filiaisDoNovo.length > 0 && (
                <Campo rotulo="Filial" className="sm:col-span-2">
                  {(id) => (
                    <select
                      id={id}
                      value={filialDoNovo}
                      onChange={(e) => setFilialDoNovo(e.target.value)}
                      disabled={filiaisDoNovo.length === 1}
                      title="A filial em que o produto novo aparece na grade"
                      className={campo(false, false)}
                    >
                      {filiaisDoNovo.map((f) => (
                        <option key={f} value={f}>
                          F{f}
                        </option>
                      ))}
                    </select>
                  )}
                </Campo>
              )}
              {campoPreco("sm:col-span-3")}
              {campoSt("sm:col-span-3")}
              {CAMPOS_PERCENTUAIS.map(({ campo: c }) => camposPct[c])}
            </div>
          )}

          {/* ── O resultado da conta ATUAL ── só no produto novo (Gabriel, 30/11/2026: no produto do
              cadastro, o quadro mostra apenas o preço novo da Reforma; a conta de hoje está na grade). */}
          {props.modo === "novo" && (
          <div className="flex flex-col gap-1 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-2)] p-4 text-[length:var(--fs-base)]">
            {r === null ? (
              <p className="text-[var(--negative)]">Corrija os campos marcados para ver o resultado.</p>
            ) : (
              <>
                <Resultado rotulo="Custo de compra" valor={r.vlUltPCompra} />
                <Resultado rotulo="+ IPI" valor={r.vlIpi} />
                <Resultado rotulo="− ICMS" valor={r.vlIcmsEnt} detalhe={`${paraCampo(r.percIcmCusto)}% de custo`} />
                <Resultado rotulo="− PIS" valor={r.vlPisEnt} />
                <Resultado rotulo="− COFINS" valor={r.vlCofinsEnt} />
                <Resultado rotulo="+ Frete FOB" valor={r.vlFreteFobEnt} />
                <Resultado rotulo="Custo antes da CBS" valor={r.custoAntesCbs} forte />
                <Resultado rotulo="Base da CBS" valor={r.baseCbs} apagado />
                <Resultado rotulo="− CBS" valor={r.vlCbs} />
                <Resultado rotulo="Custo calculado" valor={r.custoCalc} forte />
                <Resultado rotulo="Índice" texto={r.indice.toFixed(6).replace(".", ",")} apagado />

                <Resultado rotulo="Preço futuro (sem ST)" texto={semPreco ? "—" : formatarValor4(r.prFuturo ?? 0)} forte />
                <Resultado rotulo="+ ST" valor={r.vlSt} />

                <div className="mt-2 rounded-[var(--radius-md)] bg-[var(--positive-glow)] px-3 py-2">
                  <div className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase">
                    Preço final
                  </div>
                  {semPreco ? (
                    <div className="text-[var(--warning)]">— impostos + margem ≥ 100%</div>
                  ) : (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="tabular text-[length:var(--fs-titulo)] font-semibold">
                        {formatarValor4(r.prFinal ?? 0)}
                      </span>
                      {/* D27: produto novo não tem com que comparar. */}
                      {variacao !== null && variacao !== 0 && (
                        <span className="tabular text-[length:var(--fs-apoio)] text-[var(--text-secondary)]" title={`SQL: ${formatarValor4(p?.prFinal ?? 0)}`}>
                          {variacao > 0 ? "▲ +" : "▼ −"}
                          {formatarValor4(Math.abs(variacao))}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
          )}

          {/* ── A memória do preço novo, no cenário escolhido, com os valores do quadro ── A 2ª coluna,
              ao lado dos campos (30/11/2026: a conta atual saiu do quadro); embaixo, em tela estreita. */}
          {props.modo === "existente" && (
            <div className="min-w-0">
              {r === null && (
                <p className="mb-2 text-[var(--negative)]">
                  {erroMargem === null ? "Corrija os campos marcados para ver o resultado." : `Margem: ${erroMargem}`}
                </p>
              )}
              {/* A VERBA PODE PASSAR DO CUSTO (Gabriel, 04/12/2026), com aviso: a conta segue com o custo
                  líquido no mínimo de R$ 0,01, e a faixa diz quanto é a verba e quanto é o custo. */}
              {reformaDoQuadro?.caso === "calculado" && reformaDoQuadro.resultado.verbaPassaDoCusto && (
                <p
                  role="status"
                  className="mb-2 flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--text-primary)]"
                >
                  <IconeAviso titulo="Verba maior que o custo" className="mt-0.5 shrink-0 text-[var(--warning)]" />
                  <span>
                    <b className="text-[var(--warning)]">Verba maior que o custo.</b> A verba (
                    <span className="tabular">R$ {formatarValor4(reformaDoQuadro.resultado.verba ?? 0)}</span>/un) chega ao custo NET (
                    <span className="tabular">R$ {formatarValor4(reformaDoQuadro.resultado.custoNet ?? 0)}</span>/un) ou passa dele: o preço
                    novo saiu do custo líquido mínimo de R$ 0,01. Confira a verba antes de comprar.
                  </span>
                </p>
              )}
              {/* O título do cenário e o selo subiram para a barra do título (quadro sem rolagem). */}
              {auditoria ? (
                <MemoriaReforma
                  reforma={reformaDoQuadro}
                  rotuloDoCenario={props.rotuloDoCenario}
                  natureza={props.natureza}
                  cabecalhoNoTitulo
                  stEntrada={stEntradaDaTabela}
                />
              ) : (
                // A visão simplificada (Gabriel, 02/12/2026): a cascata à esquerda, com toda a largura que sobra (print de 02/12: "precisa ter maior visibilidade"), e o
                // NET/GROSS ao lado; em tela estreita, um embaixo do outro.
                <div className="grid min-w-0 gap-x-6 gap-y-2 lg:grid-cols-[minmax(0,1fr)_16rem]">
                  <CascataDoPreco reforma={reformaDoQuadro} natureza={props.natureza} stEntrada={stEntradaDaTabela} />
                  {reformaDoQuadro?.caso === "calculado" && <FaixaNetGross reforma={reformaDoQuadro} vertical />}
                </div>
              )}
            </div>
          )}
        </div>
        {/* Cancelar e Confirmar estão na barra do título (Gabriel, 30/11/2026: quadro sem rolagem), e
            o Confirmar também no rodapé (Gabriel, 07/12/2026): quem lê a decomposição até o fim
            termina aqui, e não precisa voltar ao topo. O rodapé é UMA linha: o mínimo de altura a mais. */}
        <RodapeDoQuadro
          podeConfirmar={podeConfirmar}
          motivo={carrinho ? motivoDaAberta : podeConfirmar ? null : motivoDosCampos}
          onFechar={tentarFechar}
          carrinho={carrinho ? { podeAdicionar, onAdicionar: adicionar } : null}
        />
      </form>
    </dialog>
    {/* Fora do <dialog> do quadro: dentro, o Esc da pergunta chegaria também a ele. */}
    {perguntando && <ConfirmarDescarte onVoltar={() => setPerguntando(false)} onDescartar={props.onFechar} />}
    </>
  );
}

/** Qtd. com milhar, sem casas: "1.000 un". */
const formatoQtd = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });

/**
 * O rodapé do quadro: as saídas, da mais leve à mais forte, da esquerda para a direita.
 *
 * - <b>Cancelar</b>: fecha sem levar nada à grade, e pergunta antes se houver edição. Até 28/12/2026 se chamava
 *   "Continuar simulando" no produto do cadastro, e parecia guardar o que descartava (Gabriel).
 * - <b>Confirmar</b> (Gabriel, 07/12/2026): leva as edições à linha da grade e fecha. É o mesmo
 *   `type="submit"` do cabeçalho. Com o carrinho ao lado, é secundário (contorno azul): o botão cheio
 *   é um só por tela, o do carrinho. Sem carrinho (produto novo), ele é o botão cheio.
 * - <b>Adicionar ao carrinho</b>: confirma as edições e adiciona a filial aberta na grade (Gabriel,
 *   03/12/2026: só ela). Quando ela não pode entrar, o motivo fica escrito à esquerda, à vista.
 */
function RodapeDoQuadro({
  podeConfirmar,
  motivo,
  onFechar,
  carrinho,
}: {
  podeConfirmar: boolean;
  motivo: string | null;
  onFechar: () => void;
  carrinho: { podeAdicionar: boolean; onAdicionar: () => void } | null;
}) {
  const podeAdicionar = carrinho?.podeAdicionar ?? false;
  return (
    // Botões maiores que os do resto do quadro (Gabriel, 03/12/2026): são a saída principal dele.
    <footer className="flex min-w-0 items-center justify-end gap-3 border-t border-[var(--border)] px-5 py-3">
      {motivo !== null && (
        <p className="mr-auto min-w-0 truncate text-[var(--warning)]" title={motivo}>
          {motivo}
        </p>
      )}
      <button
        type="button"
        onClick={onFechar}
        title="Fecha o quadro sem levar as edições à grade"
        className={cn(FOCO, "h-11 shrink-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-5 text-[length:var(--fs-base)] font-medium whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]")}
      >
        Cancelar
      </button>
      <button
        type="submit"
        disabled={!podeConfirmar}
        title={podeConfirmar ? "Leva as edições deste quadro à linha da grade e fecha, sem adicionar ao carrinho" : (motivo ?? undefined)}
        className={cn(
          FOCO,
          "h-11 shrink-0 rounded-[var(--radius-md)] px-6 text-[length:var(--fs-base)] font-semibold whitespace-nowrap",
          !podeConfirmar
            ? "cursor-not-allowed bg-[var(--surface-3)] text-[var(--text-muted)]"
            : carrinho
              ? "border border-[var(--primary)] text-[var(--primary)] hover:bg-[var(--primary-dim)]"
              : "bg-[var(--primary)] text-white shadow-[var(--shadow-card)] hover:brightness-110",
        )}
      >
        Confirmar
      </button>
      {carrinho && (
      <button
        type="button"
        onClick={carrinho.onAdicionar}
        disabled={!podeAdicionar}
        title={motivo ?? "Confirma as edições deste quadro e adiciona esta filial ao carrinho"}
        className={cn(
          FOCO,
          "h-11 shrink-0 rounded-[var(--radius-md)] px-6 text-[length:var(--fs-base)] font-semibold whitespace-nowrap",
          podeAdicionar
            ? "bg-[var(--primary)] text-white shadow-[var(--shadow-card)] hover:brightness-110"
            : "cursor-not-allowed bg-[var(--surface-3)] text-[var(--text-muted)]",
        )}
      >
        <span aria-hidden>🛒</span> Adicionar ao carrinho
      </button>
      )}
    </footer>
  );
}

/**
 * A caixa do campo. Gabriel, 30/11/2026: quadro sem rolagem — meio rem abaixo da altura de
 * controle: 32px (h-8) no modo padrão, 40px na leitura ampliada, onde a fonte de 18px não
 * caberia em 32. Por isso a conta sobre `--altura-controle`, e não um `h-8` fixo.
 */
function campo(invalido: boolean, alterado: boolean, destaque = false) {
  return cn(
    "h-[calc(var(--altura-controle)-0.5rem)] w-full min-w-0 rounded-[var(--radius-md)] px-2 text-[length:var(--fs-base)]",
    "focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
    // O campo em destaque (Qtd. negociada, Gabriel 03/12/2026): borda dupla azul, fundo azulado e
    // número em negrito — é por ele que o produto entra no carrinho. Os tokens mudam com o tema.
    destaque ? "border-2 bg-[var(--primary-dim)] font-semibold" : "border bg-[var(--surface-2)]",
    invalido
      ? "border-[var(--negative)] text-[var(--negative)]"
      : alterado
        ? "border-[var(--primary)] text-[var(--primary)]"
        : destaque
          ? "border-[var(--primary)] text-[var(--text-primary)]"
          : "border-[var(--border-strong)] text-[var(--text-primary)]",
  );
}

/**
 * Rótulo e campo. Gabriel, 30/11/2026: quadro sem rolagem — não há mais linha de apoio embaixo
 * da caixa. O estado do campo vai na MESMA linha do rótulo, à direita e pequeno: o erro, ou
 * "SQL x" / "Padrão x" com o ↺ quando alterado, e a nota (sempre visível). A explicação do
 * campo continua na dica do rótulo (ⓘ).
 *
 * Gabriel, 01/12/2026: sem rolagem lateral — o rótulo é de UMA linha, com reticências, e o texto
 * inteiro na dica. Se rótulo e estado não cabem juntos, o rótulo encolhe primeiro. Dentro de um
 * `Grupo`, o campo leva a cor da categoria no próprio fundo.
 */
function Campo({
  rotulo,
  rotuloCompleto,
  info,
  erro,
  alterado,
  original,
  onRedefinir,
  className,
  nota,
  notaDica,
  textoAlterado,
  dicaDoEstado,
  atencao,
  destaque,
  children,
}: {
  rotulo: string;
  /** O rótulo por extenso, quando o à vista é abreviado: vai na dica e no leitor de tela. */
  rotuloCompleto?: string;
  info?: string;
  erro?: string;
  alterado?: boolean;
  original?: string;
  onRedefinir?: () => void;
  className?: string;
  /** Um aviso curto que fica SEMPRE na linha do rótulo, mesmo alterado ou com erro. */
  nota?: string;
  /** A frase inteira da nota, na dica dela. */
  notaDica?: string;
  /** No lugar do "SQL …" quando o valor de referência não é o do SQL (campos da Reforma). */
  textoAlterado?: string;
  /** A frase inteira do estado, na dica dele. Ausente: o próprio texto. */
  dicaDoEstado?: string;
  /** O valor vale, mas pede atenção: o estado em âmbar (a quantidade que não fecha a caixa). */
  atencao?: boolean;
  /** Rótulo em azul e negrito: o campo que mais importa no quadro (Qtd. negociada). */
  destaque?: boolean;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  const fundo = useContext(CorDoGrupo);
  const temEstado = !!erro || !!alterado || !!nota;
  const extenso = rotuloCompleto ?? rotulo;
  const textoDoEstado = erro ?? (alterado ? (textoAlterado ?? `SQL ${original}`) : undefined);
  return (
    // `relative`: o estado do campo (SQL x ↺, Padrão x, erro, nota) fica EMBAIXO do campo, por cima
    // do espaço entre as linhas da grade (Gabriel, 01/12/2026) — não empurra nada nem disputa a
    // linha do rótulo, que antes cortava ("CUSTO DE COM…", "Q… informe p/ ratear").
    <div
      className={cn("relative flex min-w-0 flex-col gap-1", fundo !== null && "rounded-[var(--radius-md)] p-1.5", className)}
      style={fundo !== null ? { backgroundColor: fundo } : undefined}
    >
      <div className="flex min-w-0 items-center gap-x-1.5 leading-tight">
        <label
          htmlFor={id}
          title={info ? `${extenso} — ${info}` : extenso}
          className={cn(
            "flex min-w-0 items-center text-[length:var(--fs-rotulo)] tracking-[0.08em] uppercase",
            destaque ? "font-bold text-[var(--primary)]" : "font-medium text-[var(--text-muted)]",
            info && "cursor-help",
          )}
        >
          {/* O texto encolhe com reticências; o ⓘ fica sempre inteiro ao lado. */}
          <span className="min-w-0 truncate">
            {extenso !== rotulo ? (
              <>
                <span aria-hidden>{rotulo}</span>
                <span className="sr-only">{extenso}</span>
              </>
            ) : (
              rotulo
            )}
          </span>
          {info && (
            <span aria-hidden className="ml-1 shrink-0 normal-case tracking-normal">
              ⓘ
            </span>
          )}
        </label>
        {/* A explicação fica na dica do rótulo (não ocupa altura); aqui só para leitor de tela. */}
        {info && <span className="sr-only">{info}</span>}
        {/* (o estado do campo saiu daqui: vai embaixo, ver o fim do componente) */}
      </div>
      {children(id)}
      {temEstado && (
          <span className="absolute inset-x-1.5 top-full z-[1] mt-px flex min-w-0 items-center gap-x-1 whitespace-nowrap text-[length:var(--fs-rotulo)] leading-tight">
            {textoDoEstado !== undefined && (
              <span
                title={dicaDoEstado ?? textoDoEstado}
                className={cn("min-w-0 truncate", erro ? "text-[var(--negative)]" : atencao ? "text-[var(--warning)]" : "tabular text-[var(--primary)]")}
              >
                {textoDoEstado}
              </span>
            )}
            {alterado && onRedefinir && (
              <button
                type="button"
                onClick={onRedefinir}
                title={textoAlterado ? "Voltar ao padrão" : "Voltar ao valor do SQL"}
                className={cn(FOCO, "shrink-0 rounded-[var(--radius-sm)] px-0.5 leading-none text-[var(--text-muted)] hover:text-[var(--text-primary)]")}
              >
                ↺
              </button>
            )}
            {nota && (
              <span className="min-w-0 truncate text-[var(--text-secondary)]" title={notaDica}>
                {nota}
              </span>
            )}
          </span>
      )}
    </div>
  );
}

/** A cor da categoria para os campos de um `Grupo` (`null` fora de grupo: o produto novo). */
const CorDoGrupo = createContext<string | null>(null);

/**
 * Um grupo de campos com a cor da categoria das tabelas logo abaixo. Gabriel, 01/12/2026: sem
 * rolagem lateral — o grupo não é mais uma caixa (era subgrid com margem negativa e largura
 * mínima forçada): é `display: contents`, só o `role="group"` para o leitor de tela. Os campos
 * vão direto para a grade corrida, e cada um pinta o próprio fundo com a cor do grupo.
 */
function Grupo({
  nome,
  cor,
  children,
}: {
  nome: string;
  cor: keyof typeof COR_DO_GRUPO;
  children: React.ReactNode;
}) {
  return (
    <div role="group" aria-label={nome} className="contents">
      <CorDoGrupo value={COR_DO_GRUPO[cor]}>{children}</CorDoGrupo>
    </div>
  );
}

/**
 * Uma das três linhas de campos (Entrada, Custo, Saída — Gabriel, 02/12/2026): o nome à esquerda,
 * com a cor da faixa da grade, e os campos numa grade corrida ao lado.
 */
function LinhaDeCampos({ nome, cor, children }: { nome: string; cor: keyof typeof COR_DO_GRUPO; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={nome} className="flex min-w-0 items-start gap-2">
      <span
        className="mt-6 w-[4.5rem] shrink-0 rounded-[var(--radius-sm)] px-1.5 py-1 text-center text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]"
        style={{ backgroundColor: COR_DO_GRUPO[cor] }}
      >
        {nome}
      </span>
      <div className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(min(8.5rem,100%),1fr))] gap-x-1.5 gap-y-5 pb-4">
        {children}
      </div>
    </div>
  );
}

/** As cores dos grupos: as das tabelas da memória (tokens do globals.css, um valor por tema). */
const COR_DO_GRUPO = {
  compra: "var(--primary-dim)",
  entrada: "var(--faixa-verde-leve)",
  custo: "var(--faixa-vermelha-leve)",
  saida: "var(--faixa-azul-leve)",
  reforma: "var(--surface-2)",
} as const;

/** Os rótulos abreviados dos percentuais (Gabriel, 01/12/2026: uma linha só); o inteiro vai na dica. */
const ROTULO_CURTO: Partial<Record<CampoPercentual, string>> = {
  percIcmsEnt: "ICMS ent.",
  percBaseRedEnt: "Red. ICMS",
  percIcmsSaid: "ICMS saída",
};

function Resultado({
  rotulo,
  valor,
  texto,
  detalhe,
  forte,
  apagado,
}: {
  rotulo: string;
  valor?: number;
  texto?: string;
  detalhe?: string;
  forte?: boolean;
  apagado?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3",
        forte && "border-t border-[var(--border)] pt-1 font-semibold",
        apagado && "text-[var(--text-muted)]",
      )}
    >
      <span>
        {rotulo}
        {detalhe && <span className="ml-1 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">({detalhe})</span>}
      </span>
      <span className="tabular">{texto ?? formatarValor4(valor ?? 0)}</span>
    </div>
  );
}

// ── Os campos da Reforma no quadro ──────────────────────────────────────────────

type CampoNumericoDaReforma = "qtdComprada" | "qtdBonificada" | "verbaPct" | "sellInPct" | "sellOutPct" | "verbaFixa";

/** Os que vão de 0 a 100. */
const EM_PERCENTUAL: ReadonlySet<CampoNumericoDaReforma> = new Set(["verbaPct", "sellInPct", "sellOutPct"]);

/** Os campos da Reforma como o quadro os guarda: os números em texto (o que volta ao campo). */
type CamposDaReformaEmTexto = Record<CampoNumericoDaReforma, string> & {
  bonifGeraCredito: boolean;
  /** "" = nenhuma escolhida (D13 sem padrão desde 01/12/2026). */
  baseVerba: "" | "NET" | "GROSS";
};

/** Os 6 campos de número, na ordem do quadro. Padrão de todos: 0 (vazio). */

const CAMPOS_DA_REFORMA: ReadonlyArray<{ campo: CampoNumericoDaReforma; rotulo: string; rotuloCompleto?: string; info?: string }> = [
  // "Qtd. negociada", e não "comprada" (Gabriel, 01/12/2026). O campo interno segue `qtdComprada`.
  { campo: "qtdComprada", rotulo: "Qtd. negociada", info: "As unidades pagas na negociação. Sem quantidades: sem rateio." },
  { campo: "qtdBonificada", rotulo: "Un. bonificadas" },
  { campo: "verbaPct", rotulo: "Verba (%)", info: "Sobre a Base da verba, NET ou GROSS." },
  { campo: "sellInPct", rotulo: "Sell in (%)", info: "Sempre sobre o custo NET, qualquer que seja a Base da verba." },
  { campo: "sellOutPct", rotulo: "Sell out (%)", info: "Sempre sobre o custo NET, qualquer que seja a Base da verba." },
  { campo: "verbaFixa", rotulo: "Verba R$/un", rotuloCompleto: "Verba fixa (R$/un)" },
];

function paraTextoDaReforma(r: CamposDaReforma | undefined): CamposDaReformaEmTexto {
  const texto = (v: number | undefined) => (v === undefined || v === 0 ? "" : paraCampo(v));
  return {
    qtdComprada: texto(r?.qtdComprada),
    qtdBonificada: texto(r?.qtdBonificada),
    verbaPct: texto(r?.verbaPct),
    sellInPct: texto(r?.sellInPct),
    sellOutPct: texto(r?.sellOutPct),
    verbaFixa: texto(r?.verbaFixa),
    bonifGeraCredito: r?.bonifGeraCredito ?? false,
    // Sem base guardada, o campo abre vazio — inclusive nos ajustes de antes de 01/12/2026.
    baseVerba: r?.baseVerba ?? "",
  };
}

/** Número não negativo no jeito brasileiro (como o preço): vazio = `null`, inválido = `NaN`. */
const lerNaoNegativo = (texto: string): number | null => lerPreco(texto.replace(/%/g, ""));

/**
 * Um campo da Reforma lido: vazio = `null`, inválido = `NaN`. A verba, o sell in e o sell out em % vão de 0 a 100 —
 * acima disso a verba passa do custo e o preço novo não existe (sairia negativo).
 */
/** Há qtd. bonificada e não há a comprada: o preço médio fica sem rateio, e o quadro avisa. */
function faltaQtdComprada(t: CamposDaReformaEmTexto): boolean {
  const comprada = lerCampoDaReforma("qtdComprada", t.qtdComprada);
  const bonificada = lerCampoDaReforma("qtdBonificada", t.qtdBonificada);
  return (bonificada ?? 0) > 0 && !((comprada ?? 0) > 0);
}

function lerCampoDaReforma(campo: CampoNumericoDaReforma, texto: string): number | null {
  // Nas unidades, "1.200" é mil e duzentos, como na grade (lib/caixasNegociadas.ts).
  const v = campo === "qtdComprada" ? lerQuantidade(texto) : lerNaoNegativo(texto);
  return EM_PERCENTUAL.has(campo) && v !== null && v > 100 ? Number.NaN : v;
}

/** Os campos lidos, ou `null` se algum número estiver inválido. Vazio = ausente (padrão). */
function lerCamposDaReforma(t: CamposDaReformaEmTexto): CamposDaReforma | null {
  const campos: CamposDaReforma = { bonifGeraCredito: t.bonifGeraCredito };
  if (t.baseVerba !== "") campos.baseVerba = t.baseVerba;
  for (const { campo } of CAMPOS_DA_REFORMA) {
    const v = lerCampoDaReforma(campo, t[campo]);
    if (v === null) continue;
    if (Number.isNaN(v)) return null;
    campos[campo] = v;
  }
  return campos;
}

/** Só os campos fora do padrão: é isso que vai ao `AjusteDaLinha.reforma`. */
function semPadroes(r: CamposDaReforma): CamposDaReforma {
  const fora: CamposDaReforma = {};
  if ((r.qtdComprada ?? 0) !== 0) fora.qtdComprada = r.qtdComprada;
  if ((r.qtdBonificada ?? 0) !== 0) fora.qtdBonificada = r.qtdBonificada;
  if (r.bonifGeraCredito === true) fora.bonifGeraCredito = true;
  if ((r.verbaPct ?? 0) !== 0) fora.verbaPct = r.verbaPct;
  if ((r.sellInPct ?? 0) !== 0) fora.sellInPct = r.sellInPct;
  if ((r.sellOutPct ?? 0) !== 0) fora.sellOutPct = r.sellOutPct;
  if ((r.verbaFixa ?? 0) !== 0) fora.verbaFixa = r.verbaFixa;
  // A base (NET ou GROSS, sem padrão) só importa com verba %: sem ela, não se guarda.
  if ((r.verbaPct ?? 0) !== 0 && r.baseVerba !== undefined) fora.baseVerba = r.baseVerba;
  return fora;
}

// ── Os totais da negociação no quadro (spec 2026-12-01-simulador-totais-da-negociacao) ──────

/** Quantidade com até 3 casas, sem zeros sobrando: "250", "12,5", "3,333". */
const QUANTIDADE = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const quantidade = (v: number) => QUANTIDADE.format(v);

/**
 * A divisão dos totais com o que está no quadro AGORA: este produto (com a família) no lugar do
 * ajuste salvo, e os totais digitados no lugar dos da família. Devolve os campos efetivos do
 * produto e o resumo da família.
 */
function divisaoNoQuadro(
  chave: string,
  ajustes: Readonly<Record<string, AjusteDaLinha>>,
  totais: Readonly<TotaisPorFamilia>,
  familia: number,
  campos: CamposDaReforma,
  valores: TotaisDaFamilia,
): { efetivos: CamposDaReforma; resumo: ResumoDaFamilia } {
  const comEste = { ...ajustes, [chave]: { ...ajustes[chave], reforma: { ...campos, familia } } };
  const comTotais = trocarTotais(totais, familia, valores);
  return {
    efetivos: camposComTotais(chave, comEste, comTotais) ?? campos,
    resumo: resumoDaFamilia(comEste, familia, comTotais[String(familia)]),
  };
}

/** A família dos totais, curta (para a linha miúda) e por extenso (para a dica). */
function textoDaFamilia(familia: number, resumo: ResumoDaFamilia, participa: boolean, codFilial?: string | null) {
  // Os totais são por filial (várias filiais, 01/12/2026): a faixa diz de qual.
  const naFilial = codFilial ? ` na F${codFilial.trim()}` : "";
  return {
    curto:
      `família ${familia}${naFilial} · ${resumo.produtos} prod. · ${quantidade(resumo.somaNegociadas)} neg.` +
      (participa ? "" : " · este fora (sem qtd. negociada)"),
    extenso:
      `Família do fornecedor ${familia}${naFilial}: ${resumo.produtos} ${resumo.produtos === 1 ? "produto" : "produtos"} com qtd. negociada, ` +
      `${quantidade(resumo.somaNegociadas)} negociadas no total` +
      (participa ? "." : ". Este produto, sem qtd. negociada, fica fora dos totais."),
  };
}

/**
 * Os "Totais da negociação" (Gabriel, 01/12/2026): os dois totais da família de fornecedor. É uma
 * "memória compartilhada": o mesmo valor em todos os quadros da família, que entra no rascunho no
 * Confirmar. Vazio, o total mostra a soma dos produtos (em cinza, no lugar do texto).
 *
 * Gabriel, 01/12/2026: sem rolagem lateral — deixou de ser uma faixa própria (as caixas tinham
 * `w-full` + `shrink-0` numa linha sem quebra e empurravam o quadro): são dois campos comuns, no
 * fim da grade corrida; a família vai na dica deles e na linha miúda embaixo da grade.
 */
function CamposDosTotais({
  familia,
  resumo,
  participa,
  texto,
  invalidos,
  onTexto,
}: {
  familia: number;
  resumo: ResumoDaFamilia;
  participa: boolean;
  texto: { bonificacao: string; verba: string };
  invalidos: { bonificacao: boolean; verba: boolean };
  onTexto: (campo: "bonificacao" | "verba", valor: string) => void;
}) {
  const { extenso } = textoDaFamilia(familia, resumo, participa);
  const dicaBonificacao =
    (resumo.bonificacaoInformada
      ? "Dividida pela qtd. negociada: total × negociada do produto ÷ soma das negociadas. Apague para informar as unidades bonificadas em cada produto."
      : `Vazio: cada produto informa as suas unidades bonificadas, e o total é a soma (${quantidade(resumo.bonificacaoTotal)} un). Preencha para dividir pela qtd. negociada.`) +
    ` ${extenso}`;
  const dicaVerba =
    (resumo.verbaInformada
      ? "Dividida pela qtd. negociada: total ÷ soma das negociadas, a mesma verba fixa por unidade em todos. Apague para informar a verba fixa em cada produto."
      : `Vazio: cada produto informa a sua verba fixa, e o total é a soma de verba fixa × qtd. negociada (R$ ${formatarValor4(resumo.verbaTotal)}). Preencha para dividir pela qtd. negociada.`) +
    ` ${extenso}`;
  return (
    <Grupo nome="Totais da negociação" cor="reforma">
      <Campo
        // "tot." (Gabriel, 01/12/2026): com o ⓘ, "Bonif. total (un)" cortava o último "n" na
        // leitura ampliada; o nome inteiro segue no `rotuloCompleto` e na dica.
        rotulo="Bonif. tot. (un)"
        rotuloCompleto="Bonificação total da negociação (un)"
        info={dicaBonificacao}
        erro={invalidos.bonificacao ? "Valor inválido." : undefined}
      >
        {(id) => (
          <input
            id={id}
            inputMode="decimal"
            value={texto.bonificacao}
            placeholder={quantidade(resumo.bonificacaoTotal)}
            title={dicaBonificacao}
            aria-invalid={invalidos.bonificacao}
            onChange={(e) => onTexto("bonificacao", e.target.value)}
            className={cn(campo(invalidos.bonificacao, resumo.bonificacaoInformada), "tabular text-right")}
          />
        )}
      </Campo>
      <Campo
        // "tot.", como na bonificação (01/12/2026): com o ⓘ, o "(R$)" cortava na leitura ampliada.
        rotulo="Verba tot. (R$)"
        rotuloCompleto="Verba total da negociação (R$)"
        info={dicaVerba}
        erro={invalidos.verba ? "Valor inválido." : undefined}
      >
        {(id) => (
          <input
            id={id}
            inputMode="decimal"
            value={texto.verba}
            placeholder={formatarValor4(resumo.verbaTotal)}
            title={dicaVerba}
            aria-invalid={invalidos.verba}
            onChange={(e) => onTexto("verba", e.target.value)}
            className={cn(campo(invalidos.verba, resumo.verbaInformada), "tabular text-right")}
          />
        )}
      </Campo>
    </Grupo>
  );
}
