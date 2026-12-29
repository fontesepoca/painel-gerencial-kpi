"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { flushSync } from "react-dom";
import { FolhaDaImpressao } from "@/components/dre-gerencial/impressao";
import { useEscalaDeImpressao } from "@/hooks/useEscalaDeImpressao";
import { CabecalhoDaFolha } from "@/components/simulador-preco/CabecalhoDaFolha";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import {
  FiltrosSimulador,
  type EstadoDosFiltros,
} from "@/components/simulador-preco/FiltrosSimulador";
import { QuadroSimulacao } from "@/components/simulador-preco/QuadroSimulacao";
import { Carrinho } from "@/components/simulador-preco/Carrinho";
import { PainelDoGabarito } from "@/components/simulador-preco/PainelDoGabarito";
import { useCarrinho } from "@/hooks/useCarrinho";
import { useAlteracaoDoPrePedido } from "@/hooks/useAlteracaoDoPrePedido";
import { FaixaDaAlteracao, FaixaSemAlteracao } from "@/components/simulador-preco/FaixaDaAlteracao";
import { QuadroSairDaAlteracao } from "@/components/simulador-preco/QuadroSairDaAlteracao";
import { responderOutrasAbas } from "@/lib/abaDeOrigem";
import { linkDaLista, mensagemDaAlteracao } from "@/lib/prePedido";
import { adicionarItens, preencherPrazosDoCadastro, resumoDoCarrinho, totaisDoTermo, type ItemDoCarrinho } from "@/lib/carrinho";
import { usePartesDoTermo } from "@/hooks/usePartesDoTermo";
import { RodapeDaSelecao } from "@/components/simulador-preco/RodapeDaSelecao";
import { QuadroDoRelatorio } from "@/components/simulador-preco/relatorio/QuadroDoRelatorio";
import { RelatorioPreCompra } from "@/components/simulador-preco/relatorio/RelatorioPreCompra";
import type { CenarioNoPapel } from "@/components/simulador-preco/relatorio/CabecalhoDoRelatorio";
import { TEXTO_ICMS_SOBRE_CBS } from "@/lib/precoReforma";
import { TEXTO_DO_SELO } from "@/components/simulador-preco/SeloDoCenario";
import { useRelatorioPreCompra } from "@/hooks/useRelatorioPreCompra";
import {
  agruparProdutos,
  linhaDoRelatorio,
  montarFolhas,
  PRODUTOS_POR_FOLHA,
  regiaoNoPapel,
  type Folha,
} from "@/lib/relatorioPreCompra";
import { MenuExportar } from "@/components/dre-gerencial/MenuExportar";
import { itemParaOCarrinho } from "@/lib/carrinhoDaTela";
import { atualizarMarcada, pedidosDaSelecao, type LinhaMarcada } from "@/lib/linhaMarcada";
import {
  SELECAO_VAZIA,
  atualizarLinha,
  marcarLinha,
  marcarPagina,
  type Selecao,
} from "@/lib/selecaoDoCarrinho";
import type { SelecaoNaGrade } from "@/components/simulador-preco/TabelaSimulador";
import { ConfirmacaoDoCarrinho } from "@/components/simulador-preco/ConfirmacaoDoCarrinho";
import type { ModoDoSimulador } from "@/lib/modoCompra";
import { AcoesDaSimulacao, CabecalhoDoResultado, CampoDeBusca, LinhaDeInformacoes } from "@/components/simulador-preco/BarraDeAcoes";
import { cn } from "@/lib/cn";
import { TabelaSimulador, type TravasDaCompra } from "@/components/simulador-preco/TabelaSimulador";
import { caixaQueVale, SEM_CAIXAS, trocarCaixa, type CaixasTrocadas } from "@/lib/caixasNegociadas";
import { useColunasDaGrade } from "@/hooks/useColunasDaGrade";
import { gravarBaseDaVerba, gravarCampoDaCompra, travaDaCompra, type CampoDaCompra } from "@/lib/edicaoDaCompra";
import { useSessao } from "@/hooks/useSessao";
import { podeReduzirMargem } from "@/lib/travaDaMargem";
import { useAliquotasRtc, useFiliaisDoSimulador, usePaginaSimulador } from "@/hooks/useSimuladorPreco";
import { useCenariosReforma } from "@/hooks/useCenariosReforma";
import { CENARIOS, icmsSobreCbsValeNoCenario } from "@/lib/cenariosReforma";
import { MENSAGEM_INDISPONIVEL, type ContextoReforma } from "@/lib/reformaDaLinha";
import { QuadroDeCenarios } from "@/components/simulador-preco/QuadroDeCenarios";
import { useValorComAtraso } from "@/hooks/useValorComAtraso";
import { formatarMomentoDaConsulta } from "@/lib/formato";
import {
  ATRASO_DA_BUSCA_MS,
  CLASSES,
  LIMITE_DE_CODIGOS,
  TAMANHO_MAXIMO_DA_BUSCA,
  chaveDaLinha,
  classesParaApi,
  codigosNaoEncontrados,
  codigosSimulados,
  lerListaDeCodigos,
  mesmaConsulta,
  paginaAoEsvaziar,
  regiaoNasOpcoes,
  regioesDoComprador,
} from "@/lib/filtroSimulador";
import {
  type AjustesPorConsulta,
  type TotaisPorConsulta,
  achatarNaTela,
  ajustesDasConsultas,
  apagarSimulacoesAntigas,
  chaveDaConsulta,
  chaveNaTela,
  consultaDaLinha,
  lerChaveNaTela,
  contarPendencias,
  trocarAjuste,
} from "@/lib/rascunhoSimulacao";
import { pedirAvisoDeSaida } from "@/lib/avisoDeSaida";
import { gradeDaAlteracaoMudou } from "@/lib/alteracaoDoPrePedido";
import { linhaDeProdutoNovo } from "@/lib/simuladorPreco";
import { camposEfetivosDaConsulta, trocarTotais } from "@/lib/totaisDaNegociacao";
import { QuadroLimpar } from "@/components/simulador-preco/QuadroLimpar";
import { ConsultandoProdutos } from "@/components/simulador-preco/ConsultandoProdutos";
import type {
  AjusteDaLinha,
  RegiaoDaFilial,
  Classe,
  FiltroSimulador,
  PedidoDePagina,
  ProdutoNovo,
  ResumoDoFornecedor,
  TotaisDaFamilia,
} from "@/types/simulador-preco";

/**
 * Simulador de preço. Specs: docs/superpowers/specs/2026-11-18-simulador-de-preco-design.md e
 * 2026-11-24-simulador-paginacao-no-backend-design.md.
 *
 * O fluxo: a pessoa escolhe a filial e (se quiser) fornecedores, consulta uma vez, e a
 * partir daí só digita — na célula de preço ou no quadro do produto. Nenhuma tecla volta ao banco
 * (D1). A simulação (só os ajustes) fica num rascunho na memória da aba: desde 17/12/2026 nada
 * vai ao navegador (spec 2026-12-17-simulador-sem-salvar-simulacao, que tirou o botão de salvar).
 * Para guardar, a pessoa passa ao modo Compra e põe no carrinho. O F5 perde o rascunho, com o aviso
 * antes; "Descartar edições" o apaga, com confirmação.
 *
 * <b>O dado fica no back-end</b> (orientação do Dev, spec de 24/11/2026): cada página é uma
 * consulta ao Oracle que traz só as suas 100 linhas, já filtradas (busca, classes, "só
 * simulados") e ordenadas (classe A → B → C). O navegador guarda só a página, no cache do React
 * Query, por 60 s. A busca espera a pessoa parar de digitar (`useValorComAtraso`), e uma busca
 * nova cancela a anterior até o Oracle.
 *
 * O recálculo com o preço digitado continua na tela (D1): mudar um preço não volta ao banco.
 */

/** Foco de teclado visível nos botões da página — o mesmo anel da tabela e do quadro. */
const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";

const BOTAO =
  "h-8 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3 text-[var(--text-secondary)] " +
  "hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 " +
  FOCO;

/** Os botões da paginação, mais baixos: moram na linha fina de informações (30/11/2026). */
// Os botões de página na forma dos botões do cabeçalho do DRE (04/12/2026): canto pequeno, borda fina.
const BOTAO_PAGINA =
  "rounded-[var(--radius-sm)] border border-[var(--border)] px-2 py-0.5 text-[var(--text-secondary)] " +
  "enabled:hover:border-[var(--border-strong)] enabled:hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 " +
  FOCO;

/** O que está aberto no quadro: um produto da consulta, um produto novo, ou nada. */
type Quadro = { tipo: "existente"; chave: string } | { tipo: "novo"; id: string | null } | null;

const paraFiltro = (f: EstadoDosFiltros): FiltroSimulador => ({
  // Várias filiais (01/12/2026): sem repetir e ordenadas pelo número — a mesma lista em outra
  // ordem é a mesma consulta.
  filiais: [...new Set(f.filiais.map((x) => x.trim()))].sort((a, b) => Number(a) - Number(b)),
  // Ordenados e sem repetição: a mesma lista em outra ordem é a mesma consulta.
  fornecedores: [...new Set(f.fornecedores.map((x) => x.codFornec))].sort((a, b) => a - b),
  // Nula = a do vínculo do comprador com a filial, que a API tira da TAB_REG_PR_FILIAL
  // (25/11/2026). Outra região só quando o comprador escolheu (30/11/2026).
  // Só com UMA filial: com várias, cada uma usa a região do seu vínculo (a API recusa a escolha).
  numRegiao: f.filiais.length === 1 ? f.numRegiao : null,
  // A fonte do custo médio (18/12/2026). Nula = o padrão da base, que a API resolve.
  custoMedio: f.custoMedio,
});

/** Sem resposta, sem regiões: constante, para os `useMemo` não recalcularem a cada render. */
const SEM_REGIOES: readonly RegiaoDaFilial[] = [];

/**
 * O rascunho é comparado com o nada para o aviso ao sair: desde 17/12/2026 não existe simulação
 * salva (spec 2026-12-17-simulador-sem-salvar-simulacao). Constantes, para os `useMemo` não mudarem.
 */
const NADA: Record<string, never> = {};
const SEM_NOVOS: ProdutoNovo[] = [];

export default function SimuladorPrecoPage() {
  // useSearchParams (o `?alterar=` da etapa 4) pede um Suspense em volta.
  return (
    <Suspense fallback={null}>
      <Simulador />
    </Suspense>
  );
}

function Simulador() {
  const [filtros, setFiltros] = useState<EstadoDosFiltros>({
    filiais: [],
    fornecedores: [],
    // A escolha de região não é lembrada: a tela abre na do vínculo (30/11/2026).
    numRegiao: null,
    // Nem a do custo médio (18/12/2026): a tela abre no padrão da base. Nada fica no navegador.
    custoMedio: null,
  });
  /** O filtro do último Consultar — não o dos campos, que a pessoa pode já ter mudado. */
  const [aplicado, setAplicado] = useState<FiltroSimulador | null>(null);
  const [busca, setBusca] = useState("");
  const [classes, setClasses] = useState<readonly Classe[]>(CLASSES);
  /**
   * "Ver só os simulados": os códigos FIXADOS no clique, e não a lista viva. Com a lista viva,
   * cada produto novo simulado com a opção ligada mudaria o pedido e refaria a consulta (~3 s)
   * no meio da digitação. Nulo = desligado.
   */
  const [soSimulados, setSoSimulados] = useState<string[] | null>(null);
  /** "Fora de linha" (02/12/2026): falso = "Não", o padrão — só os produtos em linha. */
  const [foraDeLinha, setForaDeLinha] = useState(false);
  const [pagina, setPagina] = useState(1);
  /** Os grupos abertos e as colunas escondidas (29/12/2026): aqui, porque a grade nasce de novo a cada página. */
  const colunasDaGrade = useColunasDaGrade();
  /**
   * A TELA CHEIA (spec 2026-12-03-simulador-tela-cheia; Gabriel, 03/12/2026: "igual ao DRE"). Desde
   * o cartão do resultado (spec 2026-12-03-simulador-cartao-do-resultado) ela leva o cartão inteiro:
   * cabeçalho com a busca, as ações e a paginação, e a grade. O cartão dos filtros fica atrás. Nada
   * no navegador: cada visita começa no normal.
   */
  const [expandida, setExpandida] = useState(false);
  // Esc volta ao normal, como no DRE — menos com um quadro (`<dialog>`), o painel de colunas
  // (`role="dialog"`) ou um menu (Filtros, ⋯: botão com `aria-expanded`) aberto: aí o Esc fecha só
  // ele. No keydown o que está aberto ainda está na página.
  useEffect(() => {
    if (!expandida) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('dialog[open], [role="dialog"], [aria-haspopup][aria-expanded="true"]')) return;
      setExpandida(false);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [expandida]);
  const [quadro, setQuadro] = useState<Quadro>(null);
  /** As edições da tabela, por consulta: só na memória da aba, somem no F5. */
  const [rascunhos, setRascunhos] = useState<AjustesPorConsulta>({});
  /**
   * Os totais da negociação, por consulta e família de fornecedor (spec
   * 2026-12-01-simulador-totais-da-negociacao). Como as edições: só na memória da aba.
   */
  const [rascunhoTotais, setRascunhoTotais] = useState<TotaisPorConsulta>({});
  /**
   * As caixas trocadas na tela, por PRODUTO (spec 2026-12-28-simulador-caixas-negociadas-design): valem em todas as
   * filiais dele. Como as edições: só na memória da aba, nada vai ao banco.
   */
  const [caixas, setCaixas] = useState<CaixasTrocadas>(SEM_CAIXAS);
  // O quadro que apaga as edições, e por onde ele foi aberto: o botão do cartão ou o "⋯" da grade.
  const [limpando, setLimpando] = useState<"simulacao" | "edicoes" | null>(null);
  /** O quadro "Parâmetros" dos cenários da Reforma. */
  const [parametrosAbertos, setParametrosAbertos] = useState(false);

  const { data: usuario } = useSessao();
  // As telas de impressão perguntam se esta ainda está aberta antes de o "Voltar" delas fechar a aba.
  useEffect(responderOutrasAbas, []);
  // Só as filiais em que o comprador tem região vinculada, cada uma com a sua (25/11/2026).
  const filiais = useFiliaisDoSimulador();

  // ── O MODO ALTERAÇÃO do pré-pedido (etapa 4, spec 2026-12-14-simulador-alterar-cancelar, 6.2) ──
  // `?alterar=N`: carrinho, edições da grade e simulação só em memória (D10, D15); o carrinho normal
  // e a simulação salva continuam no navegador, intocados.
  const router = useRouter();
  const params = useSearchParams();
  const textoAlterar = params.get("alterar");
  const numeroAlteracao = textoAlterar !== null && /^\d{1,12}$/.test(textoAlterar) ? Number(textoAlterar) : null;
  const alteracao = useAlteracaoDoPrePedido(numeroAlteracao);
  /** Carregando ou pronto: nada do navegador entra nem sai. */
  const modoAlteracao = alteracao.estado === "carregando" || alteracao.estado === "pronto";
  const emAlteracao = alteracao.estado === "pronto";
  const [saindo, setSaindo] = useState<{ tipo: "sair" | "desistir"; destino: string } | null>(null);
  /** O aviso depois de gravar a alteração: fica até a pessoa fechar. */
  const [avisoDaAlteracao, setAvisoDaAlteracao] = useState<{ texto: string; link: string } | null>(null);

  // As simulações que o botão de salvar gravou no navegador até 17/12/2026 não servem a mais
  // ninguém: saem ao abrir a tela (Gabriel, 17/12/2026). O carrinho fica.
  useEffect(() => {
    apagarSimulacoesAntigas();
  }, []);
  // O carrinho da pré-compra (spec 2026-12-03-pre-compra-carrinho-e-termo): no navegador, por base e matrícula.
  // Na alteração, o carrinho dela, em memória.
  const carrinhoNormal = useCarrinho(usuario?.base.id ?? null, usuario?.matricula ?? null);
  const carrinho = modoAlteracao ? alteracao.carrinho : carrinhoNormal.carrinho;
  const carrinhoPronto = modoAlteracao ? emAlteracao : carrinhoNormal.pronto;
  const mudarCarrinho = modoAlteracao ? alteracao.mudarCarrinho : carrinhoNormal.mudar;
  /** O aviso curto depois de adicionar ao carrinho; some sozinho. `quando` reinicia o tempo num aviso igual. */
  const [aviso, setAviso] = useState<{ texto: string; quando: number } | null>(null);
  /**
   * O MODO (spec 2026-12-03-simulador-modo-compra-design): todo acesso começa em COMPRA (Gabriel,
   * 14/12/2026; antes começava em Simulação). O modo continua não lembrado.
   * UMA EDIÇÃO SÓ (Gabriel, 04/12/2026: "sincronize as edições da simulação com o modo compra"): os
   * dois modos mostram e mudam as MESMAS edições (o rascunho, desde 17/12/2026 sem o Salvar).
   * Antes a Compra abria limpa, com edições só dela, e trazia a simulação pelo "Importar simulação".
   * O que o modo muda: na Compra, o carrinho e sem produtos novos; na Simulação, os produtos novos.
   */
  const [modo, setModo] = useState<ModoDoSimulador>("compra");
  const emCompra = modo === "compra";
  /**
   * A SELEÇÃO DA GRADE PARA O CARRINHO (spec 2026-12-04-carrinho-por-selecao-design): as linhas
   * marcadas, com o pedido de cada uma, e a pergunta do "Adicionar selecionados" aberta ou não.
   */
  // Uma seleção só para os dois modos (spec 2026-12-07-simulador-impressao-da-grade-design): no Compra,
  // para o carrinho (lê o `pedido`); no Simulação, para imprimir. Trocar de modo zera.
  const [selecao, setSelecao] = useState<Selecao<LinhaMarcada>>(SELECAO_VAZIA);
  const [confirmandoSelecao, setConfirmandoSelecao] = useState(false);
  const selecionarLinha = useCallback(
    (chave: string, marcada: LinhaMarcada | null) => setSelecao((s) => marcarLinha(s, chave, marcada)),
    [],
  );
  const atualizarSelecao = useCallback(
    // A posição na folha fica a de quando foi marcada (revisão final, 07/12/2026: `atualizarMarcada`).
    (chave: string, marcada: LinhaMarcada | null) => setSelecao((s) => atualizarMarcada(s, chave, marcada)),
    [],
  );
  const marcarPaginaToda = useCallback(
    (linhas: LinhaMarcada[], marcar: boolean) => setSelecao((s) => marcarPagina(s, linhas, marcar)),
    [],
  );
  const marcadas = useMemo(() => new Set(selecao.keys()), [selecao]);
  /** A tela do carrinho (tela cheia, spec 5.3). */
  const [vendoCarrinho, setVendoCarrinho] = useState(false);
  // A Tabela gabarito (spec 2026-12-17-simulador-tabela-gabarito): painel lateral aberto pelo "⋯".
  const [vendoGabarito, setVendoGabarito] = useState(false);
  const fecharGabarito = useCallback(() => setVendoGabarito(false), []);
  const resumoCarrinho = useMemo(() => resumoDoCarrinho(carrinho), [carrinho]);
  /** As linhas que já estão no carrinho (a chave do item é a chave da linha na tela): o check verde. */
  const chavesNoCarrinho = useMemo(() => new Set(carrinho.itens.map((i) => i.chave)), [carrinho]);
  const fecharCarrinho = useCallback(() => setVendoCarrinho(false), []);
  /**
   * O PRAZO DE PAGAMENTO DO CADASTRO (Gabriel, 04/12/2026: "preenchido e editável"): os fornecedores
   * do carrinho vêm da API com o prazo da PCFORNEC, e o termo que ainda não tem condições ganha esse
   * prazo UMA vez — depois o comprador muda à vontade no carrinho. Falhou a API: o campo fica vazio.
   */
  const partesDoCarrinho = usePartesDoTermo(usuario?.base.id ?? null, carrinho, carrinhoPronto);
  useEffect(() => {
    const fornecedores = partesDoCarrinho.data?.fornecedores;
    if (!fornecedores) return;
    const prazos = new Map(fornecedores.map((f) => [Number(f.codigo), f.prazoPagamento] as const));
    mudarCarrinho((c) => preencherPrazosDoCadastro(c, prazos, new Date()));
  }, [partesDoCarrinho.data, mudarCarrinho]);
  useEffect(() => {
    if (aviso === null) return;
    const t = window.setTimeout(() => setAviso(null), 4000);
    return () => window.clearTimeout(t);
  }, [aviso]);

  /** A busca que vai ao Oracle: a digitada, só depois de uma pausa. */
  const buscaAtrasada = useValorComAtraso(busca.trim(), ATRASO_DA_BUSCA_MS);

  // A busca nova volta à página 1. Ajuste DURANTE o render (o padrão do React para "derivar de
  // uma mudança"), e não num efeito: num efeito, a página 7 da busca nova chegaria a ser pedida.
  const [buscaDaPagina, setBuscaDaPagina] = useState(buscaAtrasada);
  if (buscaDaPagina !== buscaAtrasada) {
    setBuscaDaPagina(buscaAtrasada);
    setPagina(1);
  }

  const pedido = useMemo<PedidoDePagina | null>(
    () =>
      aplicado && {
        ...aplicado,
        pagina,
        busca: buscaAtrasada === "" ? null : buscaAtrasada,
        classes: classesParaApi(classes),
        codigos: soSimulados,
        incluirForaDeLinha: foraDeLinha,
      },
    [aplicado, pagina, buscaAtrasada, classes, soSimulados, foraDeLinha],
  );
  const consulta = usePaginaSimulador(pedido);
  const dados = consulta.data?.pagina;
  /**
   * A região que a API usou em CADA filial (25/11/2026; várias filiais desde 01/12/2026). Só
   * existe com a resposta na mão.
   */
  const regioesDaResposta = consulta.data?.regioes ?? SEM_REGIOES;
  /** As regiões do seletor, na filial dos CAMPOS (ainda não consultada) — só com UMA filial. */
  const regioes = useMemo(
    () => (filtros.filiais.length === 1 ? regioesDoComprador(filiais.vinculos ?? [], filtros.filiais[0]!) : []),
    [filiais.vinculos, filtros.filiais],
  );
  /**
   * A região da resposta: o nome (quando os vínculos já chegaram) e se foi escolhida. "Escolhida"
   * sai do PEDIDO aplicado — `numRegiao` nulo é a do vínculo —, e não da lista de vínculos: com
   * ela ainda carregando ou em erro, a linha diria "(escolhida)" para a região do vínculo.
   */
  const regioesDaConsulta = useMemo(
    () =>
      regioesDaResposta.map((r) => ({
        ...r,
        nome: filiais.vinculos?.find((v) => v.numRegiao === r.numRegiao && v.nomeRegiao)?.nomeRegiao ?? null,
      })),
    [regioesDaResposta, filiais.vinculos],
  );
  const regiaoEscolhida =
    aplicado?.numRegiao != null && regioesDaResposta.length === 1 && aplicado.numRegiao === regioesDaResposta[0]!.numRegiao;

  /**
   * A consulta que ESTÁ na tela, como chave da simulação guardada: filial + região. O fornecedor
   * saiu da chave em 24/11/2026, e a edição acompanha o produto em qualquer combinação.
   *
   * Desde 25/11/2026 a região é a que VEIO NA RESPOSTA (o vínculo do comprador ou, desde
   * 30/11/2026, a escolhida), não a dos campos: cada região guarda as suas edições. Sem resposta não há tabela, e portanto nada a editar: a chave nula não perde nada.
   * As simulações salvas antes (ex.: `12|1`) continuam valendo, porque o formato é o mesmo.
   */
  //
  // VÁRIAS FILIAIS (01/12/2026): uma consulta (`filial|região`) por filial da resposta. A chave
  // de guardar não mudou; cada linha lê e grava na consulta da SUA filial (`consultaDaLinha`).
  const consultasDaTela = useMemo(
    () => regioesDaResposta.map((r) => chaveDaConsulta(r.codFilial, r.numRegiao)),
    [regioesDaResposta],
  );

  const consultar = () => {
    // A região escolhida que saiu das opções vai como nula (a do vínculo), como o seletor a mostra.
    const filtro = paraFiltro({ ...filtros, numRegiao: regiaoNasOpcoes(filtros.numRegiao, regioes) });
    // O mesmo filtro de antes: a chave do React Query não muda, então pede de novo à mão.
    if (aplicado && mesmaConsulta(aplicado, filtro)) {
      void consulta.refetch();
      return;
    }
    setAplicado(filtro);
    setBusca("");
    setSoSimulados(null);
    setPagina(1);
  };

  /** As edições de cada consulta da tela, e todas juntas pela chave na tela (`7|90@49555|10`). */
  // As mesmas nos dois modos (04/12/2026).
  const ajustesPorConsulta = useMemo(
    () => ajustesDasConsultas(rascunhos, consultasDaTela),
    [rascunhos, consultasDaTela],
  );
  const ajustes = useMemo(() => achatarNaTela(ajustesPorConsulta), [ajustesPorConsulta]);

  /**
   * Troca o ajuste de uma linha da consulta atual — no rascunho, só na memória da aba (o F5 o perde,
   * com o aviso antes). `undefined` apaga: a linha volta ao SQL.
   */
  const ajustar = useCallback(
    (chave: string, mudar: (atual: AjusteDaLinha | undefined) => AjusteDaLinha | undefined) => {
      // A chave na tela diz a consulta (filial e região) e a linha.
      const alvo = lerChaveNaTela(chave);
      if (!alvo) return;
      setRascunhos((r) => {
        const daConsulta = r[alvo.consulta] ?? {};
        return { ...r, [alvo.consulta]: trocarAjuste(daConsulta, alvo.linha, mudar(daConsulta[alvo.linha])) };
      });
    },
    [],
  );

  /**
   * Os totais da negociação de cada consulta (o rascunho), por família. Por FILIAL: a mesma família
   * em duas filiais não se soma (spec das várias filiais).
   */
  const totaisPorConsulta = useMemo(
    () => ajustesDasConsultas(rascunhoTotais, consultasDaTela),
    [rascunhoTotais, consultasDaTela],
  );

  /** Os campos da Reforma que valem em cada linha: os digitados com a parte dos totais por cima. */
  const camposReforma = useMemo(
    () =>
      achatarNaTela(
        Object.fromEntries(
          consultasDaTela.map((c) => [c, camposEfetivosDaConsulta(ajustesPorConsulta[c] ?? {}, totaisPorConsulta[c] ?? {})]),
        ),
      ),
    [consultasDaTela, ajustesPorConsulta, totaisPorConsulta],
  );

  /** Troca os totais de uma família de UMA consulta — no rascunho, como o `ajustar`. */
  const ajustarTotais = useCallback(
    (consulta: string, familia: number, novo: TotaisDaFamilia) => {
      setRascunhoTotais((r) => {
        const daConsulta = r[consulta] ?? {};
        return { ...r, [consulta]: trocarTotais(daConsulta, familia, novo) };
      });
    },
    [],
  );

  /**
   * Os produtos novos, no rascunho como as edições da tabela (24/11/2026). Desde 17/12/2026 somem no
   * F5 (Gabriel): não entram no carrinho, e nada da simulação vai ao navegador.
   */
  const [novosNaTela, setNovosNaTela] = useState<ProdutoNovo[]>(SEM_NOVOS);

  // A alteração entra e sai da tela DURANTE o render (o padrão do React para "derivar de uma mudança",
  // como a página da busca): num efeito, a grade chegaria a consultar com os filtros de antes.
  const [alteracaoAplicada, setAlteracaoAplicada] = useState<number | null>(null);
  if (alteracaoAplicada !== null && (alteracaoAplicada !== numeroAlteracao || !modoAlteracao)) {
    // Saiu (gravou, desistiu, outro endereço), trocou de número ou deixou de estar no modo: o que era
    // da alteração some, e nada dela vira edição da simulação normal.
    setAlteracaoAplicada(null);
    alteracao.sair();
    setFiltros({ filiais: [], fornecedores: [], numRegiao: null, custoMedio: null });
    setAplicado(null);
    setRascunhos({});
    setRascunhoTotais({});
    setCaixas(SEM_CAIXAS);
    setNovosNaTela(SEM_NOVOS);
    setModo("compra");
    setForaDeLinha(false);
    setQuadro(null);
    setSelecao(SELECAO_VAZIA);
    setConfirmandoSelecao(false);
    setVendoCarrinho(false);
  } else if (emAlteracao && alteracao.prePedido && alteracao.ajustesIniciais && alteracaoAplicada !== numeroAlteracao) {
    const p = alteracao.prePedido;
    const doPre = [...new Set(p.itens.map((i) => i.codFilial.trim()))].sort((a, b) => Number(a) - Number(b));
    const filiaisDoPre = doPre.map((f) => (filiais.data ?? []).find((x) => x.codFilial.trim() === f)?.codFilial ?? f);
    setAlteracaoAplicada(numeroAlteracao);
    setFiltros({
      filiais: filiaisDoPre,
      fornecedores: [{ codFornec: p.codFornec, fornecedor: p.fornecedor, cgc: null, codFornecPrinc: null }],
      numRegiao: null,
      custoMedio: null,
    });
    setAplicado({ filiais: doPre, fornecedores: [p.codFornec], numRegiao: null });
    // D15: as qtd. gravadas entram na grade como qtd. negociada; o rascunho de antes sai.
    setRascunhos(alteracao.ajustesIniciais);
    setRascunhoTotais({});
    setCaixas(SEM_CAIXAS);
    setNovosNaTela(SEM_NOVOS);
    setModo("compra");
    setClasses(CLASSES);
    setForaDeLinha(true);
    setBusca("");
    setSoSimulados(null);
    setPagina(1);
    setQuadro(null);
    setSelecao(SELECAO_VAZIA);
    setConfirmandoSelecao(false);
  }

  // D12: "não gravada" é o carrinho da alteração OU a grade diferente da carregada (Gabriel, 14/12/2026:
  // uma qtd. digitada só na grade se perdia sem aviso). Só depois de a alteração entrar na tela.
  const alteracaoNaoGravada =
    alteracao.mudou ||
    (emAlteracao &&
      alteracaoAplicada === numeroAlteracao &&
      alteracao.ajustesIniciais !== null &&
      gradeDaAlteracaoMudou(alteracao.ajustesIniciais, rascunhos, rascunhoTotais));

  // D12: com alteração não gravada, fechar a aba ou F5 pede o aviso do navegador, e um link interno
  // abre o nosso quadro. Na fase de CAPTURA: o clique é visto antes de o React o entregar ao link.
  useEffect(() => {
    if (!alteracaoNaoGravada) return;
    const conferirLink = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank") return;
      const destino = new URL(link.href, window.location.href);
      if (destino.origin !== window.location.origin) return;
      if (destino.pathname === window.location.pathname && destino.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setSaindo({ tipo: "sair", destino: destino.pathname + destino.search + destino.hash });
    };
    window.addEventListener("beforeunload", pedirAvisoDeSaida);
    document.addEventListener("click", conferirLink, true);
    return () => {
      window.removeEventListener("beforeunload", pedirAvisoDeSaida);
      document.removeEventListener("click", conferirLink, true);
    };
  }, [alteracaoNaoGravada]);

  const pendencias = useMemo(
    () =>
      contarPendencias(NADA, rascunhos) + contarPendencias(NADA, rascunhoTotais) + novosNaTela.length + Object.keys(caixas).length,
    [rascunhos, rascunhoTotais, novosNaTela, caixas],
  );

  /** Troca a lista de produtos novos, no rascunho. */
  const mudarNovos = useCallback(
    (mudar: (atual: ProdutoNovo[]) => ProdutoNovo[]) => setNovosNaTela((r) => mudar(r)),
    [],
  );

  // Com edição na simulação, recarregar ou fechar a aba pergunta antes (o texto é do navegador):
  // o rascunho só vive na aba. Na alteração do pré-pedido, quem pergunta é o efeito dela (D12).
  useEffect(() => {
    if (pendencias === 0 || modoAlteracao) return;
    // Ir a outra tela pela barra lateral não recarrega a página (é um `next/link`): o
    // `beforeunload` não dispara, e o rascunho sumiria calado (revisão de 24/11/2026). Na fase de
    // CAPTURA do documento, o clique é visto antes de o React o entregar ao link.
    const conferirLink = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank") return;
      const destino = new URL(link.href, window.location.href);
      if (destino.origin !== window.location.origin || destino.pathname === window.location.pathname) return;
      const texto = `${pendencias} ${pendencias === 1 ? "edição na simulação" : "edições na simulação"}`;
      if (!window.confirm(`Há ${texto}, e ela${pendencias === 1 ? "" : "s"} se perde${pendencias === 1 ? "" : "m"} ao sair. Sair mesmo assim?`)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", pedirAvisoDeSaida);
    document.addEventListener("click", conferirLink, true);
    return () => {
      window.removeEventListener("beforeunload", pedirAvisoDeSaida);
      document.removeEventListener("click", conferirLink, true);
    };
  }, [pendencias, modoAlteracao]);

  // Estáveis: as linhas são `memo`, e uma função nova a cada render as redesenharia todas.
  const mudarPreco = useCallback(
    (chave: string, texto: string) =>
      // O campo da grade é o NET sem ST desde 10/12/2026 (spec 2026-12-10): `precoNet` marca isso.
      // Vazio volta ao SQL e tira a marca junto.
      ajustar(chave, (a) =>
        texto === "" ? { ...a, preco: undefined, precoNet: undefined } : { ...a, preco: texto, precoNet: true },
      ),
    [ajustar],
  );
  const redefinir = useCallback((chave: string) => ajustar(chave, () => undefined), [ajustar]);
  /** Qtd. negociada, qtd. bonificada e verba (R$/un) direto na grade (02/12/2026): os campos da Reforma. */
  const mudarCampoDaCompra = useCallback(
    (chave: string, campo: CampoDaCompra, valor: number | null, familia: number | null) =>
      ajustar(chave, (a) => gravarCampoDaCompra(a, campo, valor, familia)),
    [ajustar],
  );
  // A base da verba % na grade (spec 2026-12-03-simulador-verba-percentual-na-grade): o mesmo campo do quadro.
  const mudarBaseDaVerba = useCallback(
    (chave: string, base: "NET" | "GROSS" | null) => ajustar(chave, (a) => gravarBaseDaVerba(a, base)),
    [ajustar],
  );
  /** A caixa do produto trocada na grade (28/12/2026): as unidades negociadas não mudam. */
  const mudarCaixa = useCallback(
    (codProd: number, caixa: number | null, doCadastro: number | null) => setCaixas((c) => trocarCaixa(c, codProd, caixa, doCadastro)),
    [],
  );
  const abrir = useCallback((chave: string) => setQuadro({ tipo: "existente", chave }), []);

  const removerNovo = useCallback(
    (id: string) => mudarNovos((lista) => lista.filter((n) => n.id !== id)),
    [mudarNovos],
  );
  const abrirNovo = useCallback((id: string) => setQuadro({ tipo: "novo", id }), []);

  // As linhas DA PÁGINA. A chave numera a repetição pela `ocorrencia` que o Oracle manda: uma
  // repetição pode estar noutra página, e a chave não pode depender de onde a linha caiu.
  // Com várias filiais, o mesmo produto aparece uma vez por filial: a chave na tela leva a
  // consulta (filial e região) da linha.
  const linhas = useMemo(
    () =>
      (dados?.itens ?? []).map((produto) => {
        const consulta = consultaDaLinha(produto.codFilial, regioesDaResposta);
        const linha = chaveDaLinha(produto);
        return { produto, chave: consulta ? chaveNaTela(consulta, linha) : linha, consulta, linha };
      }),
    [dados, regioesDaResposta],
  );

  // ── A Reforma (spec 2026-11-27-simulador-calculadora-rtc) ──
  // As alíquotas das combinações DESTA página, numa chamada só, depois que a página chega: a
  // consulta não espera a calculadora. Trocar de cenário não chama a rede.
  const produtosDaPagina = useMemo(() => dados?.itens ?? [], [dados]);
  // Uma chamada por filial (01/12/2026): o IBS municipal depende do município da filial.
  const filiaisDaResposta = useMemo(() => regioesDaResposta.map((r) => r.codFilial), [regioesDaResposta]);
  const aliquotas = useAliquotasRtc(filiaisDaResposta, produtosDaPagina);
  const cenarios = useCenariosReforma();
  const definicaoDoCenario = CENARIOS.find((c) => c.id === cenarios.cenario) ?? CENARIOS[0]!;
  // Estável entre teclas: as linhas são `memo`, e só redesenham quando o cenário, um parâmetro
  // ou as alíquotas mudam.
  // Um contexto por filial: cada linha lê as alíquotas da SUA filial.
  const reformaPorFilial = useMemo<Record<string, ContextoReforma>>(
    () =>
      Object.fromEntries(
        Object.entries(aliquotas).map(([codFilial, a]) => [
          codFilial,
          {
            cenario: cenarios.cenario,
            mudancas: cenarios.mudancas,
            creditoSimples: cenarios.creditoSimples,
            icmsSobreCbs: cenarios.icmsSobreCbs,
            porChave: a.porChave,
            carregando: a.carregando,
            disponivel: a.disponivel,
          },
        ]),
      ),
    [cenarios.cenario, cenarios.mudancas, cenarios.creditoSimples, cenarios.icmsSobreCbs, aliquotas],
  );
  /** O contexto sem filial (produtos novos, Parâmetros): o da 1ª filial, ou sem alíquotas. */
  const contextoReforma = useMemo<ContextoReforma>(
    () =>
      (filiaisDaResposta[0] !== undefined ? reformaPorFilial[filiaisDaResposta[0].trim()] : undefined) ?? {
        cenario: cenarios.cenario,
        mudancas: cenarios.mudancas,
        creditoSimples: cenarios.creditoSimples,
        icmsSobreCbs: cenarios.icmsSobreCbs,
        porChave: new Map(),
        carregando: false,
        disponivel: false,
      },
    [filiaisDaResposta, reformaPorFilial, cenarios.cenario, cenarios.mudancas, cenarios.creditoSimples, cenarios.icmsSobreCbs],
  );
  // A faixa só quando a rota foi de fato chamada (há combinação completa nas linhas da filial) e
  // falhou: sem combinação, o hook nem chama, e `disponivel` falso ali não quer dizer nada.
  const falhaDaCalculadora =
    aplicado === null
      ? undefined
      : Object.values(aliquotas).find((a) => a.temCombinacao && !a.carregando && !a.disponivel);
  const calculadoraIndisponivel = falhaDaCalculadora !== undefined;

  // A página ficou além do fim (um "Consultar" com o mesmo filtro trouxe menos linhas): volta à 1, em vez
  // de mostrar "nenhum produto" sem barra de páginas. Ajuste durante o render, como o da busca;
  // `isPlaceholderData` de fora, para não reagir à página anterior ainda na tela.
  const paginaCorrigida = dados && !consulta.isPlaceholderData ? paginaAoEsvaziar(pagina, dados.itens.length) : null;
  if (paginaCorrigida !== null) {
    setPagina(paginaCorrigida);
  }

  // "N simulados" e os códigos saem das alterações (rascunho ou salvo), não dos produtos: a lista
  // inteira não vem mais ao navegador.
  const simulados = Object.keys(ajustes).length;
  const codigos = useMemo(() => codigosSimulados(ajustes), [ajustes]);

  // Os produtos novos são do navegador: a busca os filtra aqui, pela descrição.
  // No modo Compra, sem produtos novos: não têm fornecedor nem cadastro, e não entram no termo.
  const novos = useMemo(() => {
    if (emCompra) return [];
    const termo = buscaAtrasada.toUpperCase();
    return novosNaTela
      .filter((n) => termo === "" || n.descricao.toUpperCase().includes(termo))
      .map((n) => ({ produto: linhaDeProdutoNovo(n), chave: n.id }));
  }, [novosNaTela, buscaAtrasada, emCompra]);

  // A busca por lista de códigos (Gabriel, 25/11/2026): quais da lista NÃO vieram. Só com todas
  // as linhas na mão (página 1, total cabendo nela) e com a resposta desta busca, não a anterior.
  const listaDaBusca = useMemo(() => lerListaDeCodigos(buscaAtrasada), [buscaAtrasada]);
  const faltandoDaLista =
    listaDaBusca && dados && !consulta.isPlaceholderData
      ? codigosNaoEncontrados(listaDaBusca, dados.itens.map((p) => p.codProd), pagina, dados.totalItens)
      : null;

  const temConsulta = aplicado !== null && dados !== undefined;
  const totalItens = dados?.totalItens ?? 0;
  const totalPaginas = dados?.totalPaginas ?? 0;
  const temEdicoes = contarPendencias(NADA, rascunhos) + contarPendencias(NADA, rascunhoTotais) + Object.keys(caixas).length > 0;
  const temNovos = novosNaTela.length > 0;
  const temAlgoParaLimpar = !modoAlteracao && (temEdicoes || temNovos);
  const filtrando = buscaAtrasada !== "" || classesParaApi(classes) !== null || soSimulados !== null;
  // As células da Compra bloqueadas pelos totais da negociação, linha a linha (02/12/2026).
  const travasDaCompra = useMemo(() => {
    const travas: Record<string, TravasDaCompra> = {};
    for (const l of linhas) {
      if (!l.consulta) continue;
      const ajustesDaConsulta = ajustesPorConsulta[l.consulta] ?? {};
      const totaisDaConsulta = totaisPorConsulta[l.consulta] ?? {};
      const bonificada = travaDaCompra("qtdBonificada", l.linha, ajustesDaConsulta, totaisDaConsulta);
      const verba = travaDaCompra("verbaFixa", l.linha, ajustesDaConsulta, totaisDaConsulta);
      if (bonificada || verba) {
        travas[l.chave] = { ...(bonificada ? { qtdBonificada: bonificada } : {}), ...(verba ? { verbaFixa: verba } : {}) };
      }
    }
    return travas;
  }, [linhas, ajustesPorConsulta, totaisPorConsulta]);
  const linhaDoQuadro = quadro?.tipo === "existente" ? linhas.find((l) => l.chave === quadro.chave) : undefined;
  const consultaDoQuadro = linhaDoQuadro?.consulta ?? null;

  // ── O carrinho a partir do quadro (spec pré-compra, 5.1) ──
  // A filial é a da LINHA aberta na grade (Gabriel, 03/12/2026): só ela entra no carrinho.
  const cenarioDoCarrinho = { id: definicaoDoCenario.id, rotulo: definicaoDoCenario.rotulo };
  const regiaoDaFilial = (codFilial: string | null) => {
    const r = regioesDaConsulta.find((x) => x.codFilial.trim() === (codFilial ?? "").trim());
    return { numRegiao: r?.numRegiao ?? null, nomeRegiao: r?.nome ?? "" };
  };
  /** Põe os itens (do quadro ou dos selecionados da grade) e avisa; o mesmo produto, filial e região é substituído. */
  const porNoCarrinho = (itens: readonly ItemDoCarrinho[]) => {
    if (itens.length === 0) return;
    let substituidos = 0;
    mudarCarrinho((c) => {
      const r = adicionarItens(c, itens);
      substituidos = r.substituidos;
      return r.carrinho;
    });
    const n = itens.length;
    setAviso({
      texto:
        `${n === 1 ? "1 item adicionado" : `${n} itens adicionados`} ao carrinho` +
        (substituidos > 0 ? ` (${substituidos === 1 ? "1 substituído" : `${substituidos} substituídos`})` : ""),
      quando: Date.now(),
    });
  };
  /** Os itens das linhas marcadas, congelados com o cenário e a região de agora. */
  const itensDaSelecao = (agora: Date) =>
    pedidosDaSelecao(selecao).flatMap((p) => {
      const item = itemParaOCarrinho({ ...p, cenario: cenarioDoCarrinho, ...regiaoDaFilial(p.produto.codFilial), agora }).item;
      return item === null ? [] : [item];
    });
  const itensEmConfirmacao = confirmandoSelecao ? itensDaSelecao(new Date()) : [];
  // O RODAPÉ DA SELEÇÃO (Gabriel, 04/12/2026): as marcadas congeladas como iriam agora, somadas pela
  // mesma conta do carrinho e do termo. São poucas linhas por vez.
  const itensSelecionados = selecao.size > 0 ? itensDaSelecao(new Date()) : [];
  const totaisDaSelecao = selecao.size > 0 ? totaisDoTermo(itensSelecionados) : null;
  /** As marcadas com a verba chegando ao custo ou passando dele: o rodapé avisa (04/12/2026). */
  const verbaAcimaNaSelecao = itensSelecionados.filter((i) => i.verbaPassaDoCusto).length;
  // Só no modo Compra, com o carrinho já lido do navegador. O "Marcar para imprimir" do modo Simulação
  // (07/12/2026) saiu com o Relatório Pré-Compra (15/12/2026): imprimir leva a consulta inteira. A coluna
  // continua no mesmo lugar nos dois modos — as posições da grade não mudam —, vazia no Simulação.
  // Estável entre teclas: as funções são `useCallback`, e só a seleção troca o objeto.
  const selecaoNaGrade = useMemo<SelecaoNaGrade | undefined>(
    () =>
      !emCompra || !carrinhoPronto
        ? undefined
        : {
            paraQue: "carrinho",
            marcadas,
            onSelecionar: selecionarLinha,
            onAtualizar: atualizarSelecao,
            onMarcarPagina: marcarPaginaToda,
          },
    [emCompra, carrinhoPronto, marcadas, selecionarLinha, atualizarSelecao, marcarPaginaToda],
  );

  // ── O modo (spec 2026-12-03-simulador-modo-compra-design) ──
  const trocarModo = (novo: ModoDoSimulador) => {
    setModo(novo);
    // O "Só simulados" era a lista do outro modo; o quadro, a seleção do carrinho e a pergunta também.
    setSoSimulados(null);
    setPagina(1);
    setQuadro(null);
    setSelecao(SELECAO_VAZIA);
    setConfirmandoSelecao(false);
  };
  const novoDoQuadro = quadro?.tipo === "novo" && quadro.id ? novosNaTela.find((n) => n.id === quadro.id) : undefined;

  // ── O Relatório Pré-Compra (spec 2026-12-15-simulador-relatorio-pre-compra) ──
  /**
   * Exportar ▸ Imprimir abre o quadro; Imprimir pede o relatório à API (todas as páginas, com os filtros
   * da tela) e as alíquotas de todas as linhas, monta cada linha com as MESMAS funções da grade (o
   * digitado e os totais da família de `ajustes`/`camposReforma`, que cobrem a consulta inteira) e as
   * folhas, e abre o diálogo de impressão com SÓ o relatório no papel. A grade não muda.
   */
  const relatorio = useRelatorioPreCompra();
  const [quadroDoRelatorio, setQuadroDoRelatorio] = useState(false);
  /** A geração em andamento: Cancelar a aborta, e a impressão não abre depois (revisão final, 15/12/2026). */
  const geracao = useRef<AbortController | null>(null);
  /** A falha ao montar as folhas (depois da resposta): aparece no quadro, como a da API. */
  const [erroDoPapel, setErroDoPapel] = useState<string | null>(null);
  type PapelMontado = {
    folhas: Folha[];
    /** Os resumos de cada fornecedor (spec 2026-12-18): os pedaços das folhas apontam para eles. */
    resumos: ResumoDoFornecedor[];
    cenario: CenarioNoPapel;
    emissao: Date;
    regiao: string;
  };
  const [folhasDoRelatorio, setFolhasDoRelatorio] = useState<PapelMontado | null>(null);
  /**
   * A CONTA EXATA (Gabriel, 21/12/2026: o quadro dizia 76 folhas e o papel saía com 69). Abrir o quadro
   * já gera o relatório e monta as folhas; o quadro mostra "Contando as folhas…" e depois o número
   * montado, o mesmo do diálogo de impressão. Imprimir usa estas folhas. Só na memória da tela:
   * Cancelar (ou fechar o quadro) descarta.
   */
  const [preparado, setPreparado] = useState<PapelMontado | null>(null);
  const prepararRelatorio = async () => {
    if (pedido === null) return;
    geracao.current?.abort();
    const controle = new AbortController();
    geracao.current = controle;
    setErroDoPapel(null);
    let resposta;
    try {
      resposta = await relatorio.gerar({ pedido, signal: controle.signal });
    } catch {
      return; // a mensagem fica no quadro (relatorio.erro); cancelado, o quadro já fechou
    }
    // Cancelado enquanto a resposta chegava: nada de folhas.
    if (controle.signal.aborted || geracao.current !== controle) return;
    geracao.current = null;
    try {
      setPreparado(montarOPapel(resposta));
    } catch (e) {
      setErroDoPapel(e instanceof Error ? `Não foi possível montar as folhas: ${e.message}` : "Não foi possível montar as folhas.");
    }
  };
  const abrirRelatorio = () => {
    relatorio.limpar();
    setErroDoPapel(null);
    setPreparado(null);
    setQuadroDoRelatorio(true);
    void prepararRelatorio();
  };
  const fecharRelatorio = () => {
    geracao.current?.abort();
    geracao.current = null;
    relatorio.limpar();
    setErroDoPapel(null);
    setPreparado(null);
    setQuadroDoRelatorio(false);
  };
  const imprimirRelatorio = () => {
    if (preparado === null) return;
    const folhasProntas = { ...preparado, emissao: new Date() };
    setPreparado(null);
    flushSync(() => {
      setQuadroDoRelatorio(false);
      setFolhasDoRelatorio(folhasProntas);
    });
    document.documentElement.classList.add("imprimindo-relatorio");
    try {
      window.print();
    } finally {
      document.documentElement.classList.remove("imprimindo-relatorio");
      setFolhasDoRelatorio(null);
      // A resposta (custo, margem, contatos) sai da memória, como ao cancelar (Gabriel, 23/12/2026).
      relatorio.limpar();
    }
  };
  /** As folhas a partir da resposta: as linhas com as MESMAS funções da grade, agrupadas e paginadas. */
  const montarOPapel = (resposta: Awaited<ReturnType<typeof relatorio.gerar>>) => {
    const { relatorio: r, aliquotas: porFilial } = resposta;
    // O extra de cada linha por produto × filial: um mapa, e não um find por linha (até 10 mil linhas).
    const extraPor = new Map(r.extras.map((e) => [`${e.codFilial.trim()}|${e.codProd}`, e] as const));
    const linhasDoPapel = r.linhas.map((produto) => {
      const consultaDaLinhaNoPapel = consultaDaLinha(produto.codFilial, r.regioes);
      const linha = chaveDaLinha(produto);
      const chave = consultaDaLinhaNoPapel ? chaveNaTela(consultaDaLinhaNoPapel, linha) : linha;
      const filial = (produto.codFilial ?? "").trim();
      const a = porFilial[filial];
      const contexto: ContextoReforma = {
        cenario: cenarios.cenario,
        mudancas: cenarios.mudancas,
        creditoSimples: cenarios.creditoSimples,
        icmsSobreCbs: cenarios.icmsSobreCbs,
        porChave: a?.porChave ?? new Map(),
        carregando: false,
        disponivel: a?.disponivel ?? false,
      };
      const extra = extraPor.get(`${filial}|${produto.codProd}`) ?? null;
      return linhaDoRelatorio(produto, ajustes[chave], camposReforma[chave], contexto, extra);
    });
    return {
      folhas: montarFolhas(agruparProdutos(linhasDoPapel), r.fornecedores, r.resumos ?? []),
      resumos: r.resumos ?? [],
      cenario: {
        rotulo: definicaoDoCenario.rotulo,
        selo: TEXTO_DO_SELO[definicaoDoCenario.natureza],
        // A flag é da tela inteira: vale se ligada E o cenário a aceita (spec 2026-12-17).
        icms:
          cenarios.icmsSobreCbs && icmsSobreCbsValeNoCenario(cenarios.cenario, cenarios.mudancas)
            ? TEXTO_ICMS_SOBRE_CBS.com
            : TEXTO_ICMS_SOBRE_CBS.sem,
      },
      emissao: new Date(),
      regiao: regiaoNoPapel(regioesDaConsulta),
    };
  };
  // A folha e a fonte pela largura real da tabela (o mesmo da DRE). A3 deitada é a folha segura.
  const areaDaImpressao = useRef<HTMLElement>(null);
  useEscalaDeImpressao(areaDaImpressao, temConsulta);
  /** O que a folha diz de si mesma: filial, cenário, filtros, o que saiu, quando e quem. */
  const cabecalhoDaFolha = temConsulta
    ? [
        regioesDaConsulta
          .map((r) => {
            const filial = (filiais.data ?? []).find((f) => f.codFilial.trim() === r.codFilial.trim());
            return `Filial ${filial?.label ?? r.codFilial.trim()} · região ${r.numRegiao}${r.nome ? ` ${r.nome}` : ""}`;
          })
          .join("; "),
        `Cenário: ${definicaoDoCenario.rotulo}`,
        aplicado.fornecedores.length > 0 ? `Fornecedores: ${aplicado.fornecedores.join(", ")}` : "Todos os fornecedores",
        [
          buscaAtrasada !== "" ? `Busca: ${buscaAtrasada}` : null,
          classesParaApi(classes) !== null ? `Curva ABC: ${classes.join(", ")}` : null,
          soSimulados !== null ? "Só simulados" : null,
          foraDeLinha ? "Com fora de linha" : null,
        ]
          .filter((f) => f !== null)
          .join(" · "),
        `Página ${pagina} de ${Math.max(totalPaginas, 1)} da consulta`,
        `Impresso em ${new Date().toLocaleString("pt-BR")}${usuario ? ` por ${usuario.nome} (${usuario.matricula})` : ""}`,
      ].filter((l) => l !== "")
    : [];

  return (
    // A CASCA DO DRE (23/11/2026): mesma trilha, mesma largura máxima, mesmo cartão de filtros —
    // ver app/dre-gerencial/page.tsx. Uma tela da casa não pode parecer de outro sistema.
    <AppShell
      trilha={["Época Analytics", "Simulador de Preço"]}
    >
      {/* SEM O TETO DE LARGURA DO DRE (Gabriel, 03/12/2026, print num monitor wide: sobrava margem dos
          dois lados). O DRE tem `max-w-[110rem]` (~1.760px); a grade do simulador tem 45 colunas e
          aproveita a janela inteira, em qualquer monitor. */}
      <div className="flex h-full min-h-0 w-full flex-col gap-2">
        {avisoDaAlteracao && (
          <p role="status" className="nao-imprime flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--positive)] bg-[var(--positive-glow)] px-3 py-2">
            <span className="flex-1">
              {avisoDaAlteracao.texto}{" "}
              <Link href={avisoDaAlteracao.link} className="underline underline-offset-4">
                Ver na lista de pré-pedidos
              </Link>
            </span>
            <button type="button" onClick={() => setAvisoDaAlteracao(null)} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]" title="Fechar o aviso">
              ✕
            </button>
          </p>
        )}
        {numeroAlteracao !== null && alteracao.estado === "impedido" && (
          <FaixaSemAlteracao numero={numeroAlteracao} motivo={alteracao.motivo ?? "o pré-pedido não foi encontrado nas suas filiais."} />
        )}
        {numeroAlteracao !== null && alteracao.estado === "carregando" && (
          <Aviso>Carregando o pré-pedido {numeroAlteracao} e os produtos dele…</Aviso>
        )}
        {emAlteracao && alteracao.prePedido && (
          <FaixaDaAlteracao
            prePedido={alteracao.prePedido}
            naoVoltaram={alteracao.naoVoltaram}
            precos={alteracao.precos}
            onDesistir={() => setSaindo({ tipo: "desistir", destino: "/simulador-preco" })}
          />
        )}
        {/* `nao-imprime` (07/12/2026): os filtros vão ao papel resumidos no cabeçalho da folha. */}
        <section className="nao-imprime rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3 shadow-[var(--shadow-card)]">
          <FiltrosSimulador
            filtros={filtros}
            onMudar={setFiltros}
            filiais={filiais.data ?? []}
            regioes={regioes}
            carregandoFiliais={filiais.isLoading}
            consultando={consulta.isFetching}
            onConsultar={consultar}
            // O cenário da Reforma (D10) e o "Novo produto" (D23) na mesma linha dos filtros
            // (Gabriel, 30/11/2026: compactar a tela). O selo do cenário fica no cabeçalho da
            // grade, junto dos preços e fora da rolagem (D17; aqui saiu em 22/12/2026).
            cenario={cenarios.cenario}
            onEscolherCenario={cenarios.escolher}
            // A flag da lei MG mora no quadro Parâmetros desde 18/12/2026; o botão só avisa se vale.
            icmsSobreCbsLigada={cenarios.icmsSobreCbs && icmsSobreCbsValeNoCenario(cenarios.cenario, cenarios.mudancas)}
            custoMedioNaTela={consulta.data?.custoMedio ?? "WINTHOR"}
            onParametros={() => setParametrosAbertos(true)}
            onNovoProduto={emCompra ? undefined : () => setQuadro({ tipo: "novo", id: null })}
            temAlgoParaLimpar={temAlgoParaLimpar}
            onLimparSimulacao={() => setLimpando("simulacao")}
            fornecedorTravado={
              emAlteracao && alteracao.prePedido ? `${alteracao.prePedido.codFornec} ${alteracao.prePedido.fornecedor}` : undefined
            }
            modo={modo}
            // Na alteração, só o modo Compra (spec 6.2).
            onMudarModo={modoAlteracao ? undefined : trocarModo}
          />
        </section>

        {/* A faixa da calculadora indisponível, logo acima da tabela (Gabriel, 30/11/2026:
            compactar a tela) — saiu do cartão dos filtros com os mesmos textos e a mesma regra. */}
        {calculadoraIndisponivel && (
          <FaixaDaCalculadora mensagem={falhaDaCalculadora?.mensagem ?? null} validacao={falhaDaCalculadora?.validacao ?? false} />
        )}


        {/* A TELA INICIAL DO DRE (Gabriel, 03/12/2026: "exatamente com a estilização da mensagem do
            DRE"): a mesma caixa tracejada e centralizada da `Inicial` de app/dre-gerencial/page.tsx —
            a instrução em cima, na fonte da tela, e o "o que acontece depois" embaixo, menor. */}
        {aplicado === null && !modoAlteracao && (
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] px-6 py-16 text-center">
            <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
              Escolha a filial e clique em Consultar.
            </p>
            <p className="mx-auto mt-2 max-w-3xl text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
              A região é a do seu vínculo com a filial, como na rotina em operação. Depois, digite o custo
              de compra de qualquer produto, ou clique nele para ajustar também os impostos: custo e preço
              futuro mudam na hora, sem consultar de novo. A simulação vive só nesta aba: para guardá-la,
              passe ao modo Compra e ponha os itens no carrinho.
            </p>
          </div>
        )}

        {/* A tela de espera do DRE (cópia), só nas consultas demoradas: a primeira e a troca de
            filial ou de fornecedores. `isPending` = ainda não há página nenhuma desta
            consulta; ir para outra página, buscar ou trocar a classe usa a página anterior como
            `placeholderData` e não cai aqui (Gabriel, 24/11/2026). */}
        {aplicado !== null && consulta.isPending && <ConsultandoProdutos />}

        {consulta.isError && (
          <Aviso tom="erro">
            {consulta.error instanceof Error ? consulta.error.message : "Falha ao consultar a API."}
          </Aviso>
        )}

        {temConsulta && totalItens === 0 && !filtrando && (
          <Aviso>Nenhum produto para {regioesDaResposta.length > 1 ? "estas filiais" : "esta filial e região"}{aplicado.fornecedores.length === 1
            ? " com este fornecedor"
            : aplicado.fornecedores.length > 1
              ? " com estes fornecedores"
              : ""}.</Aviso>
        )}

        {/* Os códigos da lista que não vieram (Gabriel, 25/11/2026): quem cola 20 códigos sabe na
            hora quais faltam. Com resultado nenhum, o aviso de baixo já diz; este fica para o
            caso de PARTE da lista não vir. */}
        {temConsulta && totalItens > 0 && faltandoDaLista !== null && faltandoDaLista.length > 0 && (
          <Aviso>
            Sem resultado para {faltandoDaLista.length === 1 ? "o código" : "os códigos"}{" "}
            <b className="tabular">{faltandoDaLista.join(", ")}</b> {regioesDaResposta.length > 1 ? "nestas filiais" : "nesta filial e região"}
            {soSimulados !== null ? " entre os simulados" : ""}.
          </Aviso>
        )}

        {temConsulta && totalItens === 0 && filtrando && (
          <Aviso>
            Nenhum produto encontrado{buscaAtrasada !== "" ? <> para “{buscaAtrasada}”</> : null}
            {classesParaApi(classes) !== null ? ` nas classes ${classes.join(", ")}` : ""}
            {soSimulados !== null ? " entre os simulados" : ""}.
          </Aviso>
        )}

        {/* O CARTÃO DO RESULTADO (Gabriel, 03/12/2026; spec 2026-12-03-simulador-cartao-do-resultado),
            como o da "Visão gerencial" do DRE: o cabeçalho (título, selo inteiro, busca, ações e o
            resumo com a paginação) e a grade num cartão só. A TELA CHEIA leva o cartão inteiro — a
            busca, o Desfazer e a paginação continuam à mão; os filtros da consulta ficam atrás. Sem
            consulta, aparece com produto novo ou edição na simulação, para o "⋯" seguir ao alcance.
            Os produtos novos vivem DENTRO da tabela, no topo (D26 revista em 23/11/2026). */}
        {/* Com item no carrinho o cartão aparece mesmo sem consulta: o "Ver carrinho" fica à mão (spec pré-compra 5.2). */}
        {(temConsulta || pendencias > 0 || (emCompra ? resumoCarrinho.itens > 0 : temNovos || novos.length > 0)) && (
          <section
            ref={areaDaImpressao}
            className={cn(
              "flex flex-col rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-card)]",
              // Com o aviso dos preços da alteração, a grade não encolhe até sumir: a página rola (29/12/2026).
              (temConsulta || novos.length > 0) && (alteracao.precos.length > 0 ? "min-h-[28rem] flex-1" : "min-h-0 flex-1"),
              expandida && temConsulta && "tabela-expandida",
            )}
          >
            <CabecalhoDoResultado
              // Onde há preço, há selo (D17): também só com produto novo, sem consulta.
              natureza={temConsulta || novos.length > 0 ? definicaoDoCenario.natureza : null}
              busca={temConsulta ? <CampoDeBusca busca={busca} onBusca={setBusca} /> : undefined}
              acoes={
                <AcoesDaSimulacao
                  temConsulta={temConsulta}
                  classes={classes}
                  onClasses={(novas) => {
                    setClasses(novas);
                    setPagina(1);
                  }}
                  foraDeLinha={foraDeLinha}
                  onForaDeLinha={(incluir) => {
                    setForaDeLinha(incluir);
                    setPagina(1);
                  }}
                  simulados={simulados}
                  codigos={codigos}
                  soSimuladosLigado={soSimulados !== null}
                  // Sem o "Consulte para…": o "Só simulados" só aparece com consulta (30/11/2026).
                  motivoSemSoSimulados={
                    codigos.length > LIMITE_DE_CODIGOS
                      ? `Mais de ${LIMITE_DE_CODIGOS} produtos simulados: use a busca`
                      : codigos.length === 0
                        ? "Nenhum produto simulado nesta consulta"
                        : null
                  }
                  onAlternarSoSimulados={() => {
                    setSoSimulados(soSimulados === null ? codigos : null);
                    setPagina(1);
                  }}
                  onDesfazerTodas={() => {
                    // Vale para as filiais e regiões inteiras da consulta, de todos os fornecedores,
                    // inclusive edições que não estão na tela (Gabriel, 24/11/2026): por isso pergunta antes.
                    if (consultasDaTela.length === 0) return;
                    const quantos = simulados === 1 ? "o produto simulado" : `os ${simulados} produtos simulados`;
                    const varias = consultasDaTela.length > 1;
                    if (
                      !window.confirm(
                        `Voltar ao SQL ${quantos} ${varias ? "nestas filiais e regiões" : "nesta filial e região"}, de todos os fornecedores? Os totais da negociação ${varias ? "destas filiais e regiões" : "desta filial e região"} também são apagados.${Object.keys(caixas).length > 0 ? " As caixas trocadas voltam às do cadastro." : ""} Só fica gravado no Salvar.`,
                      )
                    ) {
                      return;
                    }
                    const vazias = Object.fromEntries(consultasDaTela.map((c) => [c, {}]));
                    setRascunhos((r) => ({ ...r, ...vazias }));
                    // Os totais da negociação das filiais e regiões vão junto (01/12/2026).
                    setRascunhoTotais((r) => ({ ...r, ...vazias }));
                    // As caixas são do produto, e não de uma filial: voltam todas ao cadastro (28/12/2026).
                    setCaixas(SEM_CAIXAS);
                  }}
                  temAlgoParaLimpar={temAlgoParaLimpar}
                  onLimpar={() => setLimpando("edicoes")}
                  onAbrirGabarito={() => setVendoGabarito(true)}
                  pendencias={pendencias}
                  expandida={expandida && temConsulta}
                  onAlternarTelaCheia={() => setExpandida((e) => !e)}
                  // IMPRIMIR E PDF: o menu da DRE, sem o Excel. Desde 15/12/2026 abre o quadro do Relatório
                  // Pré-Compra (spec 2026-12-15): a consulta inteira, no desenho da 9815. O Ctrl+P continua
                  // imprimindo a página da grade, como antes.
                  exportar={
                    temConsulta ? (
                      <MenuExportar
                        onImprimir={abrirRelatorio}
                        avisoDaImpressao={`Relatório Pré-Compra: todos os produtos da consulta, até ${PRODUTOS_POR_FOLHA} por folha`}
                      />
                    ) : undefined
                  }
                />
              }
              resumo={
                temConsulta ? (
                  <LinhaDeInformacoes
                    info={{
                      base: consulta.data?.base?.rotulo ?? null,
                      totalItens,
                      totalLinhas: consulta.data?.totalLinhas ?? totalItens,
                      filtrando,
                      momento:
                        consulta.dataUpdatedAt > 0
                          ? formatarMomentoDaConsulta(new Date(consulta.dataUpdatedAt).toISOString())
                          : null,
                      regioes: regioesDaConsulta,
                      regiaoEscolhida,
                      comForaDeLinha: foraDeLinha,
                    }}
                    simulados={simulados}
                    paginacao={
                      totalPaginas > 1 ? (
                        <nav aria-label="Páginas da tabela" className="flex items-center gap-2 text-[var(--text-secondary)]">
                          <button
                            type="button"
                            onClick={() => setPagina(pagina - 1)}
                            disabled={pagina <= 1 || consulta.isPlaceholderData}
                            title="Página anterior"
                            className={BOTAO_PAGINA}
                          >
                            ‹ Anterior
                          </button>
                          <span className="tabular" aria-live="polite">
                            Página {pagina} de {totalPaginas}
                            {consulta.isPlaceholderData && " — carregando…"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPagina(pagina + 1)}
                            disabled={pagina >= totalPaginas || consulta.isPlaceholderData}
                            title="Próxima página"
                            className={BOTAO_PAGINA}
                          >
                            Próxima ›
                          </button>
                        </nav>
                      ) : null
                    }
                  />
                ) : undefined
              }
            />
            {/* A folha (só no papel): o tamanho escrito pelo useEscalaDeImpressao, e o cabeçalho dela. */}
            {temConsulta && <FolhaDaImpressao folha="a3-deitada" />}
            {temConsulta && <CabecalhoDaFolha linhas={cabecalhoDaFolha} />}
            {(temConsulta || novos.length > 0) && (
              <TabelaSimulador
                // A `key` muda com a página e a busca: o contêiner nasce de novo, e a rolagem volta ao
                // topo (revisão final, 23/11/2026). Sem isto, quem rolava até o fim da página 1 e ia
                // à próxima via a página 2 já rolada para o fim. São no máximo 100 linhas por vez.
                key={JSON.stringify(pedido)}
                linhas={temConsulta ? linhas : []}
                carregando={consulta.isPlaceholderData}
                colunas={colunasDaGrade}
                ajustes={ajustes}
                camposReforma={camposReforma}
                onPreco={mudarPreco}
                onRedefinir={redefinir}
                onAbrir={abrir}
                novos={novos}
                onAbrirNovo={abrirNovo}
                onRemoverNovo={removerNovo}
                reforma={contextoReforma}
                reformaPorFilial={reformaPorFilial}
                travasDaCompra={travasDaCompra}
                onCampoDaCompra={mudarCampoDaCompra}
                onBaseDaVerba={mudarBaseDaVerba}
                caixas={caixas}
                onCaixa={mudarCaixa}
                // O checkbox do carrinho (04/12/2026; antes, o 🛒 com uma pergunta por linha), só no modo
                // Compra. No Simulação a coluna fica vazia (o "Marcar para imprimir" saiu em 15/12/2026).
                selecao={selecaoNaGrade}
                // A página dos DADOS na tela, e não a pedida (revisão final, 07/12/2026): enquanto a próxima
                // carrega, a grade mostra a anterior, e as linhas dela não podem ganhar o número da nova.
                pagina={dados?.pagina ?? pagina}
                // O check verde "já no carrinho" é do modo Compra; no Simulação a coluna é a da impressão.
                noCarrinho={emCompra ? chavesNoCarrinho : undefined}
                rotuloDoCenario={definicaoDoCenario.rotulo}
                fonteDoCustoMedio={consulta.data?.custoMedio ?? "WINTHOR"}
                vencimentoIndisponivel={consulta.data?.vencimentoIndisponivel ?? false}
              />
            )}
            {/* O RODAPÉ DO CARRINHO (Gabriel, 04/12/2026): o "Ver carrinho" à esquerda (saiu do cabeçalho)
                e, com grade, as linhas marcadas e o "Adicionar ao carrinho" à direita. No modo Compra,
                com ou sem consulta — o cartão aparece sem consulta quando o carrinho tem itens. */}
            {emCompra && carrinhoPronto && (
              <RodapeDaSelecao
                carrinho={resumoCarrinho}
                onVerCarrinho={() => setVendoCarrinho(true)}
                comGrade={temConsulta}
                linhas={selecao.size}
                totais={totaisDaSelecao}
                verbaAcima={verbaAcimaNaSelecao}
                onAdicionar={() => setConfirmandoSelecao(true)}
              />
            )}
          </section>
        )}
      </div>

      {/* O RELATÓRIO PRÉ-COMPRA (spec 2026-12-15): o quadro de antes de imprimir e, só durante a impressão,
          as folhas (num portal no fim do <body>). */}
      {quadroDoRelatorio && (
        <QuadroDoRelatorio
          produtos={dados?.totalItens ?? 0}
          // As folhas já montadas (com o resumo de cada fornecedor); nada enquanto conta.
          folhas={preparado?.folhas.length ?? null}
          cenario={definicaoDoCenario.rotulo}
          gerando={relatorio.gerando}
          erro={relatorio.erro ?? erroDoPapel}
          onImprimir={imprimirRelatorio}
          onCancelar={fecharRelatorio}
        />
      )}
      {folhasDoRelatorio && (
        <RelatorioPreCompra
          folhas={folhasDoRelatorio.folhas}
          resumos={folhasDoRelatorio.resumos}
          cenario={folhasDoRelatorio.cenario}
          emissao={folhasDoRelatorio.emissao}
          regiao={folhasDoRelatorio.regiao}
        />
      )}

      {/* Montado só quando aberto: o quadro nasce com os valores do momento e some ao fechar. */}
      {linhaDoQuadro && (
        <QuadroSimulacao
          key={linhaDoQuadro.chave}
          // O quadro trabalha DENTRO da consulta da linha (filial e região): a chave da linha e os
          // ajustes e totais só dessa consulta — a divisão dos totais não soma filiais.
          chave={linhaDoQuadro.linha}
          modo="existente"
          produto={linhaDoQuadro.produto}
          ajuste={ajustes[linhaDoQuadro.chave]}
          caixa={caixaQueVale(linhaDoQuadro.produto.qtUnitCx, caixas[linhaDoQuadro.produto.codProd])}
          ajustesDaConsulta={(consultaDoQuadro && ajustesPorConsulta[consultaDoQuadro]) || {}}
          totais={(consultaDoQuadro && totaisPorConsulta[consultaDoQuadro]) || {}}
          reforma={
            (linhaDoQuadro.produto.codFilial && reformaPorFilial[linhaDoQuadro.produto.codFilial.trim()]) || contextoReforma
          }
          rotuloDoCenario={definicaoDoCenario.rotulo}
          natureza={definicaoDoCenario.natureza}
          podeReduzirMargem={podeReduzirMargem(usuario)}
          onConfirmar={(ajuste, totaisDoQuadro) => {
            ajustar(linhaDoQuadro.chave, () => ajuste);
            if (totaisDoQuadro && consultaDoQuadro) ajustarTotais(consultaDoQuadro, totaisDoQuadro.familia, totaisDoQuadro.valores);
            setQuadro(null);
          }}
          onFechar={() => setQuadro(null)}
          carrinho={
            emCompra && carrinhoPronto
              ? {
                  chave: linhaDoQuadro.chave,
                  cenario: cenarioDoCarrinho,
                  ...regiaoDaFilial(linhaDoQuadro.produto.codFilial),
                  onAdicionar: (ajuste, totaisDoQuadro, item) => {
                    // O mesmo do Confirmar…
                    ajustar(linhaDoQuadro.chave, () => ajuste);
                    if (totaisDoQuadro && consultaDoQuadro) ajustarTotais(consultaDoQuadro, totaisDoQuadro.familia, totaisDoQuadro.valores);
                    // …e o item da filial aberta, congelado como está no quadro.
                    porNoCarrinho([item]);
                    setQuadro(null);
                  },
                }
              : undefined
          }
        />
      )}
      {confirmandoSelecao && itensEmConfirmacao.length > 0 && (
        <ConfirmacaoDoCarrinho
          itens={itensEmConfirmacao}
          noCarrinho={chavesNoCarrinho}
          onAdicionar={() => {
            porNoCarrinho(itensDaSelecao(new Date()));
            // A seleção zera; as linhas que entraram ficam com o check verde (Gabriel, 04/12/2026).
            setSelecao(SELECAO_VAZIA);
            setConfirmandoSelecao(false);
          }}
          onVoltar={() => setConfirmandoSelecao(false)}
        />
      )}
      {vendoGabarito && <PainelDoGabarito onFechar={fecharGabarito} />}
      {vendoCarrinho && (
        <Carrinho
          carrinho={carrinho}
          onMudar={mudarCarrinho}
          onFechar={fecharCarrinho}
          // O termo é uma rota própria (spec 5.4), numa aba nova: lê o mesmo carrinho do navegador.
          onEmitir={() => window.open("/simulador-preco/termo", "_blank", "noopener")}
          sessao={usuario ? { base: usuario.base } : null}
          alteracao={
            emAlteracao && alteracao.prePedido && numeroAlteracao !== null
              ? {
                  numero: numeroAlteracao,
                  codFornec: alteracao.prePedido.codFornec,
                  codPlPag: alteracao.prePedido.codPlPag,
                  prazos: alteracao.prePedido.prazos,
                  obs: alteracao.prePedido.obs,
                  onQuadroMexido: alteracao.marcarQuadroMexido,
                  onGravada: (r) => {
                    // O antigo virou 'D' junto com o novo (D9). O carrinho da alteração some; o normal não muda.
                    setAvisoDaAlteracao({
                      texto: mensagemDaAlteracao({ tipo: "gravado", ...r }, numeroAlteracao),
                      link: linkDaLista(r.codPrePedido, new Date()),
                    });
                    alteracao.sair();
                    router.replace("/simulador-preco");
                  },
                }
              : undefined
          }
        />
      )}
      {saindo && numeroAlteracao !== null && (
        <QuadroSairDaAlteracao
          numero={numeroAlteracao}
          tipo={saindo.tipo}
          onContinuar={() => setSaindo(null)}
          onSair={() => {
            const destino = saindo.destino;
            setSaindo(null);
            alteracao.sair();
            if (saindo.tipo === "desistir") router.replace(destino);
            else router.push(destino);
          }}
        />
      )}
      {aviso && (
        // O aviso da pré-compra (não havia mecanismo de aviso na página): embaixo, no centro, some em 4 s.
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-1)] px-4 py-2 text-[var(--text-primary)] shadow-[var(--shadow-modal)]"
        >
          <span aria-hidden>🛒</span> {aviso.texto}
        </div>
      )}
      {quadro?.tipo === "novo" && (
        <QuadroSimulacao
          key={quadro.id ?? "novo"}
          modo="novo"
          inicial={novoDoQuadro}
          filiais={filiaisDaResposta}
          onConfirmar={(produto: ProdutoNovo) => {
            // No rascunho, só na memória da aba (17/12/2026: some no F5).
            mudarNovos((lista) =>
              lista.some((n) => n.id === produto.id)
                ? lista.map((n) => (n.id === produto.id ? produto : n))
                : [...lista, produto],
            );
            setQuadro(null);
          }}
          onFechar={() => setQuadro(null)}
        />
      )}
      {parametrosAbertos && (
        <QuadroDeCenarios
          cenario={cenarios.cenario}
          mudancas={cenarios.mudancas}
          creditoSimples={cenarios.creditoSimples}
          lembra={cenarios.lembra}
          aliquotas={contextoReforma.porChave}
          onAlterar={cenarios.alterar}
          onAlterarCreditoSimples={cenarios.alterarCreditoSimples}
          onVoltarAoPadrao={cenarios.voltarAoPadrao}
          icmsSobreCbsPorCenario={cenarios.icmsSobreCbsPorCenario}
          onIcmsSobreCbs={cenarios.escolherIcmsSobreCbs}
          onFechar={() => setParametrosAbertos(false)}
        />
      )}
      {limpando && (
        <QuadroLimpar
          {...(limpando === "simulacao" && { titulo: "Limpar simulação", verbo: "Limpar" })}
          temEdicoes={temEdicoes}
          temNovos={temNovos}
          onLimpar={(o) => {
            if (o.edicoes) {
              setRascunhos({});
              setRascunhoTotais({});
              setCaixas(SEM_CAIXAS);
            }
            if (o.novos) setNovosNaTela(SEM_NOVOS);
            setQuadro(null);
            setLimpando(null);
          }}
          onFechar={() => setLimpando(null)}
        />
      )}
    </AppShell>
  );
}

/**
 * A faixa vermelha da calculadora da Receita (spec 2026-11-27-simulador-calculadora-rtc). Era o
 * pé do antigo `SeletorDeCenario`, que saiu na compactação da tela (Gabriel, 30/11/2026).
 * `validacao`: a falha é da NOSSA validação (HTTP 400 da nossa rota, ex.: filial sem código IBGE),
 * e a faixa mostra só a mensagem da API, sem a frase de "calculadora indisponível" — ela não caiu.
 */
function FaixaDaCalculadora({ mensagem, validacao }: { mensagem: string | null; validacao: boolean }) {
  const detalhe = mensagem && mensagem.trim() !== "" && mensagem.trim() !== MENSAGEM_INDISPONIVEL ? mensagem.trim() : null;
  return (
    <p
      role="alert"
      className="nao-imprime rounded-[var(--radius-md)] border border-[var(--negative)] bg-[var(--negative-glow)] px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--negative)]"
    >
      {validacao && detalhe ? (
        detalhe
      ) : (
        <>
          {MENSAGEM_INDISPONIVEL}
          {detalhe && <span className="ml-1 text-[var(--text-secondary)]">({detalhe})</span>}
        </>
      )}
    </p>
  );
}

function Aviso({ children, tom }: { children: React.ReactNode; tom?: "erro" }) {
  return (
    <p
      className={
        tom === "erro"
          ? "rounded-[var(--radius-md)] border border-[var(--negative)] bg-[var(--negative-glow)] px-4 py-3 text-[length:var(--fs-base)] text-[var(--negative)]"
          : "rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3 text-[length:var(--fs-base)] leading-relaxed text-[var(--text-secondary)]"
      }
    >
      {children}
    </p>
  );
}
