"use client";

import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { ConsultandoProdutos } from "@/components/simulador-preco/ConsultandoProdutos";
import { CabecalhoDoPrecoSugerido, CabecalhoReforma, CelulaDoPrecoSugerido, CelulasReforma } from "@/components/simulador-preco/CelulasReforma";
import { CelulaDaEmbalagem, CelulaDaQuantidade } from "@/components/simulador-preco/CelulasDaCaixa";
import { caixaQueVale, caixasDasUnidades, caixasDoPalete, paleteNaoConfere } from "@/lib/caixasNegociadas";
import { formatarPercentualLivre, formatarPercentualLivre3, formatarValor4 } from "@/lib/formato";
import {
  calcular,
  lerPreco,
  linhaSimulada,
  percentuaisDe,
  percentuaisEfetivos,
  precoEfetivo,
  stEfetivo,
  linhaCalculada,
} from "@/lib/simuladorPreco";
import { reformaDaLinha, type ContextoReforma } from "@/lib/reformaDaLinha";
import { dicasDosImpostos, impostosDaLinha, impostosDoProdutoNovo, motivoSemConta, type Parcela } from "@/lib/impostosDaLinha";
import { AVISO_VERBA_PASSA_DO_CUSTO } from "@/lib/precoReforma";
import { estadoDaPagina } from "@/lib/selecaoDoCarrinho";
import { linhaMarcada, ordemDaLinha, type LinhaMarcada, type ParaQue } from "@/lib/linhaMarcada";
import { lerCampoDaCompra, type CampoDaCompra, type TravasDaCompra } from "@/lib/edicaoDaCompra";
import { familiaDoProduto } from "@/lib/totaisDaNegociacao";
import { explicacaoDaVerba, faltaBaseDaVerba, verbaTotalPct } from "@/lib/verbaTotal";
import { compraDaLinha, percentualStEntrada, textoDoNet } from "@/lib/stEntrada";
import { custoMedioDaLinha, dicaDoCustoMedio, tituloDoCustoMedio, type FonteDoCustoMedio } from "@/lib/custoMedio";
import { alternarGrupo, alternarTodos, rotulosDasVendas, type GrupoRecolhivel } from "@/lib/gruposRecolhiveis";
import type { ColunasDaTela } from "@/hooks/useColunasDaGrade";
import { colunasAVistaDoGrupo, cssDasColunas, posicoesEscondidas, totalAVista } from "@/lib/colunasDaGrade";
import { SeletorDeColunas } from "@/components/simulador-preco/SeletorDeColunas";
import { coberturaDoProduto, quantidadeNaTela, somarFiliais, type ValoresDaFilial } from "@/lib/totalDoProduto";
import {
  coberturaEmMeses,
  coberturaNoRitmo,
  dicaDaCobertura,
  dicaDoGiroDiario,
  dicaDoRitmo,
  giroDiario,
  giroDoMes,
  ritmoDoMes,
  sinalDaCobertura,
  textoDaCobertura,
  textoDoRitmo,
  TEXTO_DA_COBERTURA,
  TEXTO_DA_COBERTURA_NO_RITMO,
  TEXTO_DO_GDIA,
  TEXTO_DO_GMES,
  TEXTO_DO_MES,
} from "@/lib/coberturaDoEstoque";
import { DIAS_DO_AVISO, diasParaVencer, dicaDoVencimento, sinalDoVencimento, textoDoVencimento } from "@/lib/proximoVencimento";
import type { AjusteDaLinha, CamposDaReforma, CampoPercentual, ProdutoSimulado } from "@/types/simulador-preco";

/**
 * A tabela do simulador. Uma linha por produto, o preço de compra editável na própria célula e
 * tudo à direita recalculado na hora (decisão D1).
 *
 * <b>Sem alteração, a linha mostra o número DO SQL</b>, não o da nossa conta: a primeira tela é
 * a resposta do banco (spec A3). A conta só entra quando a pessoa muda o preço aqui ou confirma
 * o quadro do produto (D24) — e a `sp8` prova que, com os mesmos valores, as duas dão o mesmo
 * número.
 *
 * <b>Dois modos.</b> `consulta` é a tabela principal. `novo` é a seção "Produtos novos
 * simulados" (D26): as mesmas colunas, sem campo de preço na célula (edita-se pelo quadro) e
 * sem variação do preço futuro (D27).
 *
 * <b>Cores leves, por token</b>: a coluna editável em azul claro (`--primary-dim`), o preço
 * futuro em verde claro (`--positive-glow`), o percentual trocado em azul (D25).
 */

/**
 * A identidade de uma linha mora em `lib/filtroSimulador.ts` (`chaveDaLinha`, conferida pela sp17):
 * código + tributação e, na repetição, `#n` numerado pelo Oracle (`ocorrencia`). Reexportada
 * aqui para quem já a importava desta tabela.
 */
export { chaveDaLinha } from "@/lib/filtroSimulador";

/*
 * AS CLASSES DA TABELA SÃO AS DO DRE (23/11/2026, docs/superpowers/specs/
 * 2026-11-23-simulador-alinhamento-visual-design.md): `.tabela-rolagem`, `.celula-descricao`,
 * `.largura-da-descricao`, `.col-bloco` e `.col-interna`, todas em `app/globals.css`. Com elas
 * vêm de graça o teto de 50vw da coluna fixa no celular, a costura do cabeçalho fixo (o texto do
 * corpo não vaza sob ele) e os divisores desenhados por dentro da célula.
 *
 * FUNDO POR `style`, E NÃO POR CLASSE, ONDE O `globals.css` JÁ PINTA. As regras de lá não estão
 * em `@layer`, e por isso vencem as utilitárias do Tailwind: `.tabela-rolagem thead th` e
 * `.celula-descricao` fixam o fundo, e um `bg-…` nessas células é ignorado sem erro nenhum.
 */
// CENTRO NA PRÓPRIA CONSTANTE (03/12/2026): o `cn` não resolve conflito, e um `text-center` somado a
// um `text-left` daqui perdia para ele pela ordem da folha de estilo — os títulos ficavam à esquerda.
const TH =
  "px-[var(--celula-x)] py-1.5 text-center text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] whitespace-nowrap";
// Títulos das colunas CENTRALIZADOS, os de número também (Gabriel, 03/12/2026: "os títulos não estão
// centralizados", e com o grupo encolhido a coluna que sobra ficava com o título à direita). Os
// números das células seguem à direita, para as casas decimais se alinharem.
const TH_NUM = cn(TH, "text-center");
/** A faixa de cima do cabeçalho — os GRUPOS —, no desenho da faixa dos meses do DRE. */
const TH_GRUPO =
  "px-[var(--celula-x)] pt-3 pb-1 text-center text-[length:var(--fs-rotulo)] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)] whitespace-nowrap";
/**
 * As colunas depois da do Produto: CL. giro est. e CL. comiss. (2; a de giro desde 24/11/2026,
 * a de comissão do SQL v3, 26/11/2026), Classe Trib., CST (25/11/2026) e NCM · Tributação
 * (26/11/2026) (3), Estoque (4: ger., reserv., bloq. e disponível, 01/12/2026), Compra (1), Entrada (5), Custo (3), Saída (5) e Preço (3) — SQL v2:
 * o ST saiu da Entrada e o grupo Preço tem ST e Preço final (o Preço futuro virou o Totalizador da
 * Saída em 30/11/2026) — e o grupo da
 * Reforma (6, calculadora RTC, 27/11/2026).
 * É o `colSpan` da linha de título dos grupos — com 17 ele criava uma coluna fantasma (revisão
 * final, 23/11/2026). Coluna nova no cabeçalho muda este número junto.
 */
// Entrada 6, Custo 4 (CBS, IBS e verba; a Base da CBS saiu em 28/12/2026), Saída 6 e Preço 2 desde 30/11/2026: cada grupo termina no seu Totalizador.
// Estoque 4 desde 01/12/2026, entre a identificação e a Compra.
// Compra 4 desde 02/12/2026: custo, qtd. negociada, qtd. bonificada e verba (R$/un).
// Vendas 4 desde 02/12/2026, entre o Estoque e a Compra; 7 desde 17/12/2026 (data mart, G. Mês e as duas coberturas).
// Desde 03/12/2026 a contagem das colunas mora no catálogo `lib/colunasDaGrade.ts` (44 depois da do
// produto — eram 41 até a verba % e a base e 43 até o 🛒 da linha, 03/12/2026 —, conferido pela sp32): o colSpan das linhas que cruzam a tabela é `totalAVista`, que
// desconta as escondidas. Coluna nova no cabeçalho muda o catálogo junto.
const TD = "px-[var(--celula-x)] py-[var(--celula-y)] align-top";
const TD_NUM = cn(TD, "tabular text-right whitespace-nowrap");
/** Foco de teclado visível em todo botão da tabela (o piso de acessibilidade da spec). */
const FOCO =
  "rounded-[var(--radius-sm)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";
/*
 * DOIS JEITOS DE PINTAR, CONFORME A CÉLULA (revisão final de 23/11/2026):
 *
 * - CABEÇALHO: `backgroundImage`, nunca `background`. `--primary-dim` e `--positive-glow` são
 *   TRANSLÚCIDOS (8% e 12%). Trocar o fundo do `th` por eles apagaria o `--surface-1` opaco que
 *   `.tabela-rolagem thead th` dá, e os números do corpo apareceriam através do cabeçalho fixo
 *   ao rolar. Como camada de imagem, a cor compõe POR CIMA do fundo opaco, que fica.
 * - CORPO: `backgroundColor`, nunca o atalho `background`. O realce sob o ponteiro e a zebra são
 *   `background-image` pintados pelo `globals.css`, e o atalho os zeraria só nessas células.
 */
const camada = (cor: string) => ({ backgroundImage: `linear-gradient(${cor}, ${cor})` });
const TH_FUNDO_GRUPO = camada("var(--surface-2)");
const TH_FUNDO_COMPRA = camada("var(--primary-dim)");
const TH_FUNDO_PRECO = camada("var(--positive-glow)");
const TD_FUNDO_SIMULADA = { backgroundColor: "var(--surface-2)" };
/**
 * A linha EDITADA na grid (Gabriel, 24/11/2026; azul desde 25/11, porque aqui o âmbar é cor de
 * alerta e o azul já marca o que foi trocado ou simulado). O token é OPACO (`color-mix`
 * no globals.css): a célula fixa precisa de fundo opaco, senão os números que rolam por baixo
 * apareceriam através dela.
 */
const TD_FUNDO_EDITADA = { backgroundColor: "var(--linha-editada)" };
const TD_FUNDO_COMPRA = { backgroundColor: "var(--primary-dim)" };
const TD_FUNDO_PRECO = { backgroundColor: "var(--positive-glow)" };

export function TabelaSimulador({
  linhas,
  ajustes,
  camposReforma,
  onPreco,
  onRedefinir,
  onAbrir,
  novos,
  onAbrirNovo,
  onRemoverNovo,
  reforma,
  reformaPorFilial,
  travasDaCompra,
  onCampoDaCompra,
  onBaseDaVerba,
  selecao,
  noCarrinho,
  rotuloDoCenario,
  fonteDoCustoMedio = "WINTHOR",
  vencimentoIndisponivel = false,
  pagina = 1,
  reformaPorChave,
  carregando = false,
  colunas,
  className,
}: {
  /** Os produtos da consulta — só os da página atual (a página pagina; spec de 23/11/2026). */
  linhas: { produto: ProdutoSimulado; chave: string }[];
  /** O que foi alterado, por chave de linha. Ausente = a linha do SQL. */
  ajustes: Readonly<Record<string, AjusteDaLinha>>;
  /**
   * Os campos da Reforma que VALEM em cada linha: os digitados, com a parte dos totais da
   * negociação por cima (`camposEfetivosDaConsulta`, 01/12/2026). Linha sem total aplicado tem o
   * mesmo objeto do ajuste, e o `memo` dela não redesenha.
   */
  camposReforma: Readonly<Record<string, CamposDaReforma | undefined>>;
  onPreco: (chave: string, texto: string) => void;
  /** Volta a linha inteira ao SQL. */
  onRedefinir: (chave: string) => void;
  onAbrir: (chave: string) => void;
  /**
   * Os produtos novos simulados, num grupo NO TOPO desta mesma tabela (D26, revista em
   * 23/11/2026). Eram uma segunda tabela, e cada tabela mede as colunas pelo próprio conteúdo:
   * as colunas nunca batiam. Na mesma tabela batem por construção, e aparecem em toda página.
   */
  novos: { produto: ProdutoSimulado; chave: string }[];
  onAbrirNovo: (chave: string) => void;
  onRemoverNovo: (chave: string) => void;
  /**
   * O cenário e as alíquotas da página (calculadora RTC). Estável entre teclas (`useMemo` na
   * página): só trocar de cenário, de parâmetro ou a chegada das alíquotas redesenha as linhas.
   */
  reforma: ContextoReforma;
  /**
   * As alíquotas de CADA filial (várias filiais, 01/12/2026): o IBS municipal depende do município
   * da filial. A linha usa o da sua filial; sem ele (produto novo), o `reforma`.
   */
  reformaPorFilial?: Readonly<Record<string, ContextoReforma>>;
  /** As células da Compra bloqueadas pelos totais, por chave de linha (02/12/2026). */
  travasDaCompra?: Readonly<Record<string, TravasDaCompra>>;
  onCampoDaCompra?: (chave: string, campo: CampoDaCompra, valor: number | null, familia: number | null) => void;
  /** Grava a base da verba % (NET/GROSS) da linha — nulo apaga (03/12/2026). */
  onBaseDaVerba?: (chave: string, base: "NET" | "GROSS" | null) => void;
  /**
   * A SELEÇÃO PARA O CARRINHO (spec 2026-12-04-carrinho-por-selecao-design): o checkbox da linha e o
   * "marcar todos" da página, na coluna que era do 🛒. Sem ela (modo Simulação), a coluna inteira
   * fica escondida. As funções são estáveis (`useCallback` na página): senão o `memo` de cada linha
   * redesenharia a página inteira.
   */
  selecao?: SelecaoNaGrade;
  /** As chaves (na tela) das linhas que já estão no carrinho: o check verde ao lado do checkbox. */
  noCarrinho?: ReadonlySet<string>;
  /** A página da consulta (07/12/2026): a posição de cada linha marcada na folha impressa. */
  pagina?: number;
  /**
   * O contexto da Reforma por CHAVE de linha, que vence o da filial (07/12/2026): na impressão das
   * marcadas, cada linha leva as alíquotas da página onde foi vista (lib/linhaMarcada.ts).
   */
  reformaPorChave?: Readonly<Record<string, ContextoReforma>>;
  /** O rótulo do cenário escolhido, para o título do grupo "Reforma — …". */
  rotuloDoCenario: string;
  /** A fonte do custo médio que a consulta usou (18/12/2026): o título e a célula saem dela. */
  fonteDoCustoMedio?: FonteDoCustoMedio;
  /** A busca do próximo vencimento falhou (28/12/2026): a coluna avisa, e o resto da grade segue. */
  vencimentoIndisponivel?: boolean;
  /** A próxima página está a caminho e esta é a anterior, ainda na tela (React Query). */
  carregando?: boolean;
  /** O que a pessoa abriu, recolheu ou escondeu: guardado na página, para a troca de página não desfazer. */
  colunas: ColunasDaTela;
  className?: string;
}) {
  // Várias filiais na página (01/12/2026): só então o grupo de cada produto ganha divisória.
  const variasFiliais = new Set(linhas.map((l) => l.produto.codFilial)).size > 1;
  // A LINHA "TOTAL" de cada produto com 2+ filiais (spec 2026-12-03-simulador-total-por-produto):
  // por índice da ÚLTIMA linha do produto, a soma e quantas filiais. As filiais de um produto vêm
  // juntas e na mesma página (a página conta produtos desde 01/12/2026).
  const totais = useMemo(() => {
    const porIndice = new Map<number, { valores: ValoresDaFilial; filiais: number; coberturas: ReturnType<typeof coberturaDoProduto> }>();
    let inicio = 0;
    for (let i = 0; i < linhas.length; i++) {
      const atual = linhas[i]!;
      if (linhas[i + 1]?.produto.codProd === atual.produto.codProd) continue;
      const grupo = linhas.slice(inicio, i + 1);
      inicio = i + 1;
      if (grupo.length < 2) continue;
      porIndice.set(i, {
        filiais: grupo.length,
        // O G. Mês e as duas coberturas (17/12/2026): soma antes de dividir, uma vez por filial.
        coberturas: coberturaDoProduto(
          grupo.map(({ produto: p }) => ({
            codFilial: p.codFilial,
            disp: p.estoqueDisponivel,
            m1: p.qtVendMes1,
            m2: p.qtVendMes2,
            m3: p.qtVendMes3,
            vendaAteOntem: p.qtVendMes,
            diasPassados: p.diasUteisPassados,
            diasDoMes: p.diasUteisMes,
            diasGiro: p.diasUteisGiro,
          })),
        ),
        valores: somarFiliais(
          grupo.map(({ produto: p, chave }) => ({
            codFilial: p.codFilial,
            qtEstGer: p.qtEstGer,
            qtReserv: p.qtReserv,
            qtBloqueada: p.qtBloqueada,
            estoqueDisponivel: p.estoqueDisponivel,
            qtVendMes3: p.qtVendMes3,
            qtVendMes2: p.qtVendMes2,
            qtVendMes1: p.qtVendMes1,
            qtVendMes: p.qtVendMes,
            // O que a célula MOSTRA: o travado pelos totais da negociação, ou o digitado.
            qtdComprada: quantidadeNaTela(ajustes[chave]?.reforma?.qtdComprada ?? null, travasDaCompra?.[chave]?.qtdComprada),
            qtdBonificada: quantidadeNaTela(ajustes[chave]?.reforma?.qtdBonificada ?? null, travasDaCompra?.[chave]?.qtdBonificada),
          })),
        ),
      });
    }
    return porIndice;
  }, [linhas, ajustes, travasDaCompra]);
  // Os grupos encolhidos (Gabriel, 02/12/2026: "sanfonar") e as colunas escondidas pelo painel do canto (03/12/2026:
  // o botão da 9815). Moram na página desde 29/12/2026 (hooks/useColunasDaGrade.ts). A setinha soma por cima do
  // painel; o CSS é montado aqui (lib/colunasDaGrade.ts), e as linhas nem re-renderizam.
  const { recolhidos, setRecolhidos, produtoRecolhido, setProdutoRecolhido, ocultas, setOcultas, filialOculta, setFilialOculta } = colunas;
  const alternar = (grupo: GrupoRecolhivel) => setRecolhidos((r) => alternarGrupo(r, grupo));
  // Sem o 🛒 (modo Simulação, spec 2026-12-03-simulador-modo-compra-design): a coluna some pelo
  // mesmo caminho do painel de colunas, sem mexer na escolha da pessoa.
  const escondidas = useMemo(
    () => posicoesEscondidas(selecao ? ocultas : new Set([...ocultas, "carrinho"]), recolhidos),
    [ocultas, recolhidos, selecao],
  );
  const cssDaGrade = useMemo(() => cssDasColunas(escondidas), [escondidas]);
  const colunasVisiveis = totalAVista(escondidas);
  const aVista = (grupo: Parameters<typeof colunasAVistaDoGrupo>[0]) => colunasAVistaDoGrupo(grupo, escondidas);
  // A coluna fixa do produto também encolhe (02/12/2026): fica o código, o fornecedor e a filial;
  // some o nome, que vai para a dica do produto. Nenhuma coluna some: o colSpan não muda. A filial
  // também pode sair, pelo painel (03/12/2026).
  // Os títulos das vendas pelo calendário (opção A do Gabriel, 02/12/2026): Dez/26, Nov/26…
  const meses = rotulosDasVendas(new Date());
  // O contexto da Reforma de cada linha: o da chave (impressão das marcadas, 07/12/2026), o da
  // filial, ou o da página. Estável: o "marcar todos" o usa num `useMemo`.
  const contextoDe = useCallback(
    (produto: ProdutoSimulado, chave: string) =>
      reformaPorChave?.[chave] ?? ((produto.codFilial && reformaPorFilial?.[produto.codFilial.trim()]) || reforma),
    [reformaPorChave, reformaPorFilial, reforma],
  );
  // As dicas da Entrada, do Custo e da Saída dizem o cenário: os três mudam com ele (28/12/2026).
  const dicas = dicasDosImpostos(rotuloDoCenario);
  return (
    // O invólucro existe só para a TELA DE ESPERA POR CIMA (Gabriel, 24/11/2026): ela fica fora da
    // área que rola e fora do esmaecido. Ele repassa o `flex-1 min-h-0` para a `.tabela-rolagem`
    // continuar ocupando o que sobra da coluna.
    <div className={cn("relative flex min-h-0 flex-1 flex-col", className)}>
    {/* `.tabela-rolagem`: a tabela rola DENTRO do contêiner, com o cabeçalho e a coluna do produto
        grudados enquanto ela rola — as mesmas regras da tabela do DRE. */}
    <div
      aria-busy={carregando}
      className={cn(
        // Dentro do cartão do resultado (03/12/2026): a borda é do cartão; aqui só o canto de baixo,
        // para o fundo não sair pelo arredondado dele.
        "tabela-rolagem rounded-b-[calc(var(--radius-lg)-1px)] bg-[var(--surface-1)] transition-opacity",
        carregando && "opacity-60",
      )}
    >
      {/* `tabela-simulador`: as faixas de cor de Entrada, Custo e Saída (globals.css, 30/11/2026). */}
      {/* As colunas escondidas (painel + setinha): uma regra montada pela tela, por posição. */}
      {cssDaGrade && <style>{cssDaGrade}</style>}
      <table
        className={cn(
          "tabela-simulador w-full border-collapse text-[length:var(--fs-base)]",
          produtoRecolhido && "recolhe-produto",
          filialOculta && "oculta-filial",
        )}
      >
        <thead>
          <tr className="border-b border-[var(--border)]">
            {/* `pl-16` (03/12/2026): com DOIS botões à esquerda (colunas e o "+/−" de todos), o título
                centraliza no espaço que sobra à direita deles, sem passar por baixo. */}
            <th className={cn(TH_GRUPO, "celula-descricao largura-codigo-e-produto pl-16")} style={TH_FUNDO_GRUPO}>
              {/* O botão do canto, como o da 9815 (03/12/2026): escolhe as colunas à vista. Fica
                  ABSOLUTO no canto esquerdo (a célula fixa é `sticky`, já serve de referência): no
                  fluxo, ele empurrava o "▾ Produto" para fora do eixo e deixava a linha mais alta que
                  a dos outros títulos de grupo. */}
              <span className="nao-imprime absolute top-1/2 left-1.5 flex -translate-y-1/2 items-center gap-1">
                <SeletorDeColunas
                  ocultas={ocultas}
                  onOcultas={setOcultas}
                  nomeOculto={produtoRecolhido}
                  onNomeOculto={setProdutoRecolhido}
                  filialOculta={filialOculta}
                  onFilialOculta={setFilialOculta}
                  meses={meses}
                />
                {/* "+/−" DE TODOS (Gabriel, 03/12/2026): ao lado do botão de colunas, encolhe ou abre
                    todos os grupos E o nome do produto de uma vez. Tudo aberto → "−"; senão "+". */}
                <BotaoTodosOsGrupos
                  tudoAberto={recolhidos.size === 0 && !produtoRecolhido}
                  onAlternar={() => {
                    const abrir = recolhidos.size > 0 || produtoRecolhido;
                    setRecolhidos(abrir ? new Set() : alternarTodos(new Set()));
                    setProdutoRecolhido(!abrir);
                  }}
                />
              </span>
              <TituloRecolhivel
                texto="Produto"
                recolhido={produtoRecolhido}
                onAlternar={() => setProdutoRecolhido((r) => !r)}
                dicas={["Expandir: mostrar o nome do produto", "Encolher: ficar só com código, fornecedor e filial (o nome vai para a dica)"]}
              />
            </th>
            {/* Os títulos dos grupos contam só as colunas à vista; grupo todo escondido some (03/12/2026). */}
            {/* Curva ABC, CL. comiss., Classe Trib., CST e NCM · Trib (Gabriel, 03/12/2026: "não tem a
                setinha… nem nome"): o título do painel de colunas, "Identificação"; encolhida, fica a
                Curva ABC. */}
            {aVista("identificacao") > 0 && (
              <th colSpan={aVista("identificacao")} className={TH_GRUPO} style={TH_FUNDO_GRUPO}>
                <TituloRecolhivel
                  // Encolhida, sobra só a Curva ABC (coluna estreita): o título abrevia, para não alargá-la.
                  texto={recolhidos.has("identificacao") ? "Ident." : "Identificação"}
                  recolhido={recolhidos.has("identificacao")}
                  onAlternar={() => alternar("identificacao")}
                  dicas={["Expandir Identificação: mostrar comissão, classe trib., CST e NCM", "Encolher Identificação: ficar só com a Curva ABC"]}
                />
              </th>
            )}
            {/* O estoque da filial, da PCEST (Gabriel, 01/12/2026): antes da Compra. Grupo neutro. */}
            {aVista("estoque") > 0 && (
              <th colSpan={aVista("estoque")} className={cn(TH_GRUPO, "col-bloco")} style={TH_FUNDO_GRUPO}>
                {/* Encolhe até o Estoque disp. (03/12/2026). */}
                <TituloRecolhivel
                  texto="Estoque"
                  recolhido={recolhidos.has("estoque")}
                  onAlternar={() => alternar("estoque")}
                  dicas={["Expandir Estoque: mostrar gerencial, reservado, bloqueado e o próximo vencimento", "Encolher Estoque: ficar só com o disponível"]}
                />
              </th>
            )}
            {/* As vendas da filial (02/12/2026; data mart desde 17/12/2026): grupo neutro, como o Estoque; encolhe até o mês corrente. */}
            {aVista("vendas") > 0 && (
              <th colSpan={aVista("vendas")} className={cn(TH_GRUPO, "col-bloco")} style={TH_FUNDO_GRUPO}>
                <TituloRecolhivel
                  texto="Vendas (un.)"
                  recolhido={recolhidos.has("vendas")}
                  onAlternar={() => alternar("vendas")}
                  dicas={["Expandir Vendas: mostrar os quatro meses, o G. Mês e as coberturas", "Encolher Vendas: ficar só com o mês corrente"]}
                />
              </th>
            )}
            {aVista("compra") > 0 && (
              <th colSpan={aVista("compra")} className={cn(TH_GRUPO, "col-bloco text-[var(--primary)]")} style={TH_FUNDO_COMPRA}>
                {/* Encolhe até o custo de compra (03/12/2026). */}
                <TituloRecolhivel
                  texto="Compra"
                  cor="var(--primary)"
                  recolhido={recolhidos.has("compra")}
                  onAlternar={() => alternar("compra")}
                  dicas={["Expandir Compra: mostrar caixa e palete, quantidades negociada e bonificada e a verba", "Encolher Compra: ficar só com o custo de compra"]}
                />
              </th>
            )}
            {/* As cores das faixas de mês do DRE (Gabriel, 30/11/2026): Entrada verde, Custo
                vermelho (o rosa do DRE) e Saída azul. Sem o
                `style` de fundo, que por ser inline venceria a faixa. */}
            {/* A setinha encolhe o grupo até a coluna-resumo e expande de volta (02/12/2026). */}
            {aVista("entrada") > 0 && (
              <th colSpan={aVista("entrada")} className={cn(TH_GRUPO, "col-bloco faixa-mes-2")}>
                <TituloRecolhivel texto="Entrada" cor="var(--faixa-verde-cheia)" recolhido={recolhidos.has("entrada")} onAlternar={() => alternar("entrada")} />
              </th>
            )}
            {aVista("custo") > 0 && (
              <th colSpan={aVista("custo")} className={cn(TH_GRUPO, "col-bloco faixa-mes-1")}>
                <TituloRecolhivel texto="Custo" cor="var(--faixa-vermelha-cheia)" recolhido={recolhidos.has("custo")} onAlternar={() => alternar("custo")} />
              </th>
            )}
            {aVista("saida") > 0 && (
              <th colSpan={aVista("saida")} className={cn(TH_GRUPO, "col-bloco faixa-mes-3")}>
                <TituloRecolhivel texto="Saída" cor="var(--faixa-azul-cheia)" recolhido={recolhidos.has("saida")} onAlternar={() => alternar("saida")} />
              </th>
            )}
            {/* A Reforma (spec 2026-11-27-simulador-calculadora-rtc): antes do Preço desde 29/12/2026 (Gabriel). O
                título leva o cenário: o número muda com ele. */}
            {aVista("reforma") > 0 && (
              <th colSpan={aVista("reforma")} className={cn(TH_GRUPO, "col-bloco")} style={TH_FUNDO_GRUPO}>
                {/* Encolhe até a Alíquota efetiva (29/12/2026; era o GROSS depois reforma). Encolhida, o título fica só
                    "Reforma": o cenário alargaria a coluna que sobra — ele segue no selo e na dica. */}
                <TituloRecolhivel
                  texto={recolhidos.has("reforma") ? "Reforma" : `Reforma — ${rotuloDoCenario}`}
                  recolhido={recolhidos.has("reforma")}
                  onAlternar={() => alternar("reforma")}
                  dicas={[
                    `Expandir Reforma (${rotuloDoCenario}): mostrar CBS, IBS, NET e as diferenças`,
                    "Encolher Reforma: ficar só com a Alíquota efetiva",
                  ]}
                />
              </th>
            )}
            {aVista("preco") > 0 && (
              <th colSpan={aVista("preco")} className={cn(TH_GRUPO, "col-bloco text-[var(--positive)]")} style={TH_FUNDO_PRECO}>
                <TituloRecolhivel texto="Preço" cor="var(--positive)" recolhido={recolhidos.has("preco")} onAlternar={() => alternar("preco")} dicas={["Expandir Preço: mostrar todas as colunas", "Encolher Preço: ficar só com o Preço sugerido sistema"]} />
              </th>
            )}
          </tr>
          <tr className="border-b border-[var(--border-strong)]">
            {/* Código e Produto: UMA célula fixa com duas partes (Gabriel, 24/11/2026). Sem o
                `px` do TH: cada parte tem o seu, e a divisória cai exatamente entre elas. */}
            <th className="celula-descricao largura-codigo-e-produto py-1.5 text-left text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] whitespace-nowrap">
              <span className="codigo-e-produto">
                <span className="px-[var(--celula-x)]">Código</span>
                <span className="px-[var(--celula-x)]" title="Clique no produto, ou F2 num campo da linha, para abrir o quadro do produto.">
                  Produto
                </span>
                {/* A filial (Gabriel, 01/12/2026: "uma coluna ao lado do produto, fixa"): a TERCEIRA
                    parte da mesma célula fixa — duas colunas fixas abrem fresta (globals.css). */}
                <span className="px-1 text-center">Filial</span>
              </span>
            </th>
            {/* A classe de venda (A, B, C) em coluna própria (Gabriel, 24/11/2026): a lista vem
                ordenada por ela, e o filtro é por ela. */}
            {/* As duas classes do SQL v3 (Gabriel, 26/11/2026): a de giro de estoque (CLASSEVENDA,
                que ordena e filtra) e a de comissão (CLASSE, só exibida). Sem dica, por pedido. */}
            {/* "Curva ABC" desde 03/12/2026 (antes "CL. giro est."; Gabriel). É a CLASSEVENDA. */}
            <th className={cn(TH, "text-center")} title="Curva ABC de giro de estoque (CLASSEVENDA): ordena a lista e filtra no menu Filtros.">Curva ABC</th>
            <th className={cn(TH, "col-interna text-center")}>CL. comiss.</th>
            {/* Da PCTRIBUTACAO, só exibidas (spec 2026-11-25-simulador-classe-de-tributacao-e-cst). */}
            <th className={cn(TH, "col-interna text-center")} title="CCLASSTRIB da PCTRIBUTACAO, pela tributação do NCM.">
              Classe Trib
            </th>
            <th className={cn(TH, "col-interna text-center")} title="CST da PCTRIBUTACAO. Não é o ST da coluna Preço.">
              CST
            </th>
            <th className={cn(TH, "col-interna text-center")}>NCM · Trib</th>
            {/* Estoque (Gabriel, 01/12/2026): as três quantidades da PCEST e o disponível. */}
            <th className={cn(TH_NUM, "col-bloco")} title="Estoque gerencial da filial (PCEST.QTESTGER).">Estoque ger.</th>
            <th className={cn(TH_NUM, "col-interna")} title="Quantidade reservada (PCEST.QTRESERV).">QT reserv.</th>
            <th className={cn(TH_NUM, "col-interna")} title="Quantidade bloqueada (PCEST.QTBLOQUEADA).">QT bloq.</th>
            <th
              className={cn(TH_NUM, "col-interna font-semibold text-[var(--text-primary)]")}
              title="Estoque disponível: QTESTGER − QTRESERV − QTBLOQUEADA (nulos contam zero)."
            >
              Estoque disp.
            </th>
            {/* O "Prox Vencimento" da 9815 (28/12/2026, spec 2026-12-28-simulador-proximo-vencimento). */}
            <th
              className={cn(TH_NUM, "col-interna")}
              title={`A validade mais próxima do que há em estoque na filial, como o Prox Vencimento da 9815. Vermelho: já venceu. Âmbar: vence em até ${DIAS_DO_AVISO} dias. Traço: não há data registrada, o que não quer dizer que não vence.`}
            >
              Próx. venc.
              {vencimentoIndisponivel && <span className="block font-normal normal-case tracking-normal">indisponível</span>}
            </th>
            {/* Vendas (02/12/2026): do mês MAIS ANTIGO ao corrente (Gabriel, 03/12/2026: Set / Out /
                Nov / Dez). Desde 17/12/2026 do data mart da 9815, líquidas, e o corrente vai até ONTEM;
                depois o G. Mês e as duas coberturas (spec 2026-12-17-simulador-giro-e-cobertura). */}
            <th className={cn(TH_NUM, "col-bloco")} title={TEXTO_DO_MES}>{meses[3]}</th>
            <th className={cn(TH_NUM, "col-interna")} title={TEXTO_DO_MES}>{meses[2]}</th>
            <th className={cn(TH_NUM, "col-interna")} title={TEXTO_DO_MES}>{meses[1]}</th>
            <th className={cn(TH_NUM, "col-interna")} title={TEXTO_DO_MES}>
              {meses[0]}
              <span className="block font-normal normal-case tracking-normal">até ontem</span>
            </th>
            <th className={cn(TH_NUM, "col-interna")} title={TEXTO_DO_GMES}>
              G. Mês
            </th>
            {/* O giro médio diário (18/12/2026, spec 2026-12-18-simulador-giro-diario): a conta da 9815. */}
            <th className={cn(TH_NUM, "col-interna")} title={TEXTO_DO_GDIA}>
              G. dia
            </th>
            <th
              className={cn(TH_NUM, "col-interna")}
              title={TEXTO_DA_COBERTURA}
            >
              {/* "Meses de estoque" (Gabriel, 30/12/2026; no papel segue "Cobe"). A média é dos 3 meses FECHADOS. */}
              Meses de
              <br />
              estoque
              <span className="block font-normal normal-case tracking-normal">pela média de 3 meses</span>
            </th>
            <th
              className={cn(TH_NUM, "col-interna")}
              title={TEXTO_DA_COBERTURA_NO_RITMO}
            >
              Meses de
              <br />
              estoque
              <span className="block font-normal normal-case tracking-normal">pela venda deste mês</span>
            </th>
            {/* O custo médio (spec 2026-12-18-simulador-custo-medio; Gabriel, 18/12/2026): só leitura, da
                fonte da flag do formulário. O título diz a fonte; nenhuma conta da grade o usa. O primeiro da Compra
                desde 30/12/2026 (Gabriel): o custo com ST e o sem ST vêm logo depois dele. */}
            <th
              className={cn(TH_NUM, "col-bloco")}
              style={TH_FUNDO_COMPRA}
              title={
                fonteDoCustoMedio === "WINTHOR"
                  ? "Custo médio do estoque: o CUSTOFIN do estoque da filial (PCEST), o custo médio que a 9815 usa. Troque a fonte em \"Custo médio\", no formulário, e consulte."
                  : "Média ponderada pela quantidade das 3 últimas entradas de compra da filial (custo financeiro de cada nota). Não existe na 9815. Troque a fonte em \"Custo médio\", no formulário, e consulte."
              }
            >
              {tituloDoCustoMedio(fonteDoCustoMedio)}
            </th>
            {/* A legenda diz de onde vem o número (Gabriel, 24/11/2026). "Preço de última compra"
                no título seria falso nas linhas editadas e nos produtos novos, onde o preço é o
                digitado: só a célula sem edição mostra a última compra (VLULTPCOMPRA). */}
            <th
              className={cn(TH, "col-interna text-center")}
              style={TH_FUNDO_COMPRA}
              title="O custo que entra na conta do preço, com o ST da última entrada. Sem edição, é o da última compra (VLULTPCOMPRA); com o NET digitado, é NET + ST entrada."
            >
              Custo de compra
              <span className="block font-normal normal-case tracking-normal">com ST ult. ent.</span>
            </th>
            {/* O NET e o ST de entrada (spec 2026-12-10-simulador-custo-net-e-st-entrada; Gabriel, 10/12/2026):
                o comprador digita o custo NET, sem ST, e o ST de entrada vem da conta da 9815 com o IVA e
                as alíquotas da última entrada (PCEST). O ST da coluna Preço é o de SAÍDA. */}
            <th
              className={cn(TH, "col-interna text-center")}
              style={TH_FUNDO_COMPRA}
              title="Custo NET, sem ST. Sem edição: custo da última compra − ST entrada. Digite um valor para simular outro custo."
            >
              NET (sem ST)
              <span className="block font-normal normal-case tracking-normal">calculado ou digitado</span>
            </th>
            <th
              className={cn(TH_NUM, "col-interna")}
              style={TH_FUNDO_COMPRA}
              title="ST de entrada por unidade: (1 + IVA) × alíquota interna − alíquota externa, com os percentuais da última entrada (PCEST). Não é o ST de saída da coluna Preço."
            >
              ST entrada
            </th>
            {/* As unidades por caixa do cadastro (Gabriel, 23/12/2026), o "Cx" do papel. Só leitura desde 30/12/2026.
                A quantidade negociada tem de fechar esta caixa. */}
            <th
              className={cn(TH_NUM, "col-interna")}
              style={TH_FUNDO_COMPRA}
              title="Unidades por caixa, do cadastro do produto (PCPRODUT.QTUNITCX). A quantidade negociada tem de fechar esta caixa."
            >
              Qt unid.
              <br />
              cx
            </th>
            {/* O palete do cadastro da filial (Gabriel, 28/12/2026), só leitura: o "Palet", o "Las" e o "Alt" do papel.
                O QTTOTPAL está EM REVISÃO: é "normalmente" a quantidade de caixas por palete. */}
            <th
              className={cn(TH_NUM, "col-interna")}
              style={TH_FUNDO_COMPRA}
              title="EM REVISÃO: normalmente é a quantidade de caixas por palete, do cadastro do produto na filial (PCPRODFILIAL.QTTOTPAL). Em âmbar, as linhas em que não é igual a lastro × altura. Pode mudar de uma filial para outra."
            >
              Cx por
              <br />
              palete
              <EmRevisao />
            </th>
            <th
              className={cn(TH_NUM, "col-interna")}
              style={TH_FUNDO_COMPRA}
              title="Quantas caixas vão em cada camada do palete, do cadastro do produto na filial (PCPRODFILIAL.LASTROPAL)."
            >
              Lastro
              <span className="block font-normal normal-case tracking-normal">cx por camada</span>
            </th>
            <th
              className={cn(TH_NUM, "col-interna")}
              style={TH_FUNDO_COMPRA}
              title="Quantas camadas tem o palete, do cadastro do produto na filial (PCPRODFILIAL.ALTURAPAL)."
            >
              Altura
              <span className="block font-normal normal-case tracking-normal">camadas</span>
            </th>
            {/* A mesma quantidade em caixas (Gabriel, 28/12/2026): digitar um lado preenche o outro. */}
            <th className={cn(TH, "col-interna text-center")} style={TH_FUNDO_COMPRA} title="As caixas pagas na negociação. Preenche a Qtd. negociada: caixas × Qt unid. cx.">
              Caixas
              <br />
              negociadas
            </th>
            {/* E em camadas e paletes (Gabriel, 28/12/2026), como na planilha de pedidos: digita-se em um campo, e os
                outros acompanham. */}
            <th
              className={cn(TH, "col-interna text-center")}
              style={TH_FUNDO_COMPRA}
              title="Quantas camadas (a altura) foram pagas na negociação. Preenche a Qtd. negociada: camadas × Lastro × Qt unid. cx."
            >
              Camadas
              <br />
              negociadas
            </th>
            <th
              className={cn(TH, "col-interna text-center")}
              style={TH_FUNDO_COMPRA}
              title="EM REVISÃO. Os paletes pagos na negociação. Preenche a Qtd. negociada: paletes × Cx por palete × Qt unid. cx."
            >
              Paletes
              <br />
              negociados
              <EmRevisao />
            </th>
            {/* Editáveis como no quadro do produto (Gabriel, 02/12/2026): os mesmos campos da Reforma. */}
            <th className={cn(TH, "col-interna text-center")} style={TH_FUNDO_COMPRA} title="As unidades pagas na negociação, em caixas fechadas. Sem quantidades: sem rateio da bonificação.">
              Qtd.
              <br />
              negociada
              <span className="block font-normal normal-case tracking-normal">un epc</span>
            </th>
            <th className={cn(TH, "col-interna text-center")} style={TH_FUNDO_COMPRA} title="As unidades que vêm de graça. Com bonificação total na família, vem da divisão e fica bloqueada.">
              Un.
              <br />
              bonificadas
            </th>
            {/* A verba % e a base dela (spec 2026-12-03-simulador-verba-percentual-na-grade; Gabriel,
                03/12/2026): os mesmos campos do quadro do produto. A base só multiplica a verba %. */}
            <th className={cn(TH, "col-interna")} style={TH_FUNDO_COMPRA} title="Verba em %, sobre a Base da verba (NET ou GROSS). Soma com o sell in, o sell out e a verba (R$/un).">
              Verba
              <br />%
            </th>
            {/* O sell in, o sell out e a soma dos três (spec 2026-12-30-simulador-sell-in-e-sell-out). A soma é só leitura. */}
            <th className={cn(TH, "col-interna")} style={TH_FUNDO_COMPRA} title="Sell in em %, sempre sobre o NET (o custo depois dos créditos), qualquer que seja a Base da verba.">
              Sell in
              <br />%
            </th>
            <th className={cn(TH, "col-interna")} style={TH_FUNDO_COMPRA} title="Sell out em %, SEMPRE sobre o NET, o custo depois dos créditos, qualquer que seja a Base da verba.">
              Sell out
              <br />%
            </th>
            <th className={cn(TH, "col-interna text-center")} style={TH_FUNDO_COMPRA} title="Verba % + Sell in % + Sell out %. É só a soma: no preço, a verba entra sobre a Base da verba, e o sell in e o sell out, sobre o NET. A verba (R$/un) não entra aqui.">
              Verba
              <br />
              total %
            </th>
            <th className={cn(TH, "col-interna")} style={TH_FUNDO_COMPRA} title="Base da Verba %: NET = sobre o custo NET; GROSS = sobre o preço médio. Sem padrão: obrigatória quando há verba %. O Sell in % e o Sell out % são sempre sobre o NET.">
              Base
              <br />
              verba
            </th>
            <th className={cn(TH, "col-interna text-center")} style={TH_FUNDO_COMPRA} title="Verba fixa por unidade, em R$. A verba em % e a base NET/GROSS ficam no quadro do produto.">
              Verba
              <br />
              (R$/un)
            </th>
            {/* O "MARCAR TODOS" DA PÁGINA (spec 2026-12-04-carrinho-por-selecao-design): marca as linhas
                desta página que podem entrar no carrinho; o "Adicionar ao carrinho" fica no rodapé da grade (04/12/2026). */}
            <th className={cn(TH, "col-selecao col-interna px-1")} style={TH_FUNDO_COMPRA}>
              {selecao && (
                <MarcarTodos
                  linhas={linhas}
                  novos={novos}
                  pagina={pagina}
                  ajustes={ajustes}
                  camposReforma={camposReforma}
                  travasDaCompra={travasDaCompra}
                  contextoDe={contextoDe}
                  selecao={selecao}
                />
              )}
            </th>
            {/* Entrada, Custo e Saída com a conta do quadro (Gabriel, 28/12/2026: "Igual ao quadro"; spec
                2026-12-28-simulador-impostos-iguais-ao-quadro). Eram a conta de antes da Reforma. */}
            <th className={cn(TH_NUM, "col-bloco")} title={dicas.ipi}>IPI</th>
            <th className={cn(TH_NUM, "col-interna")} title={dicas.icmsEnt}>ICMS</th>
            <th className={cn(TH_NUM, "col-interna")} title={dicas.pisEnt}>PIS</th>
            <th className={cn(TH_NUM, "col-interna")} title={dicas.cofinsEnt}>COFINS</th>
            <th className={cn(TH_NUM, "col-interna")} title={dicas.frete}>Frete FOB</th>
            {/* Cada grupo termina no seu Totalizador, em R$ (Gabriel, 30/11/2026, opção A). */}
            <th className={cn(TH_NUM, "col-interna text-[var(--text-primary)]")} title={dicas.totalEntrada}>Totalizador</th>
            {/* A Base CBS saiu em 28/12/2026: é o Totalizador da Entrada, ao lado, e fica na dica da
                célula. Entraram o IBS e a verba, sem os quais o grupo não fecharia a soma. */}
            <th className={cn(TH_NUM, "col-bloco")} title={dicas.cbs}>CBS</th>
            <th className={cn(TH_NUM, "col-interna")} title={dicas.ibsCredito}>IBS</th>
            <th className={cn(TH_NUM, "col-interna")} title={dicas.verbaAbatida}>Verba</th>
            <th className={cn(TH_NUM, "col-interna text-[var(--text-primary)]")} title={dicas.totalCusto}>Totalizador</th>
            <th className={cn(TH_NUM, "col-bloco")} title={dicas.margem}>Margem</th>
            <th className={cn(TH_NUM, "col-interna")} title={dicas.icmsSaida}>ICMS</th>
            <th className={cn(TH_NUM, "col-interna")} title={dicas.pisSaida}>PIS</th>
            <th className={cn(TH_NUM, "col-interna")} title={dicas.cofinsSaida}>COFINS</th>
            <th className={cn(TH_NUM, "col-interna")} title={dicas.indice}>Índice</th>
            {/* CMV: nome dado pelo Gabriel em 30/11/2026. */}
            <th className={cn(TH_NUM, "col-interna text-[var(--text-primary)]")} title={dicas.cmv}>CMV</th>
            {/* A Reforma antes do Preço (Gabriel, 29/12/2026). */}
            <CabecalhoReforma />
            <th className={cn(TH_NUM, "col-bloco")} style={TH_FUNDO_PRECO} title="O VLST da tabela de preço da região, em R$. Não depende do custo de compra.">ST</th>
            <th className={cn(TH_NUM, "col-interna")} style={TH_FUNDO_PRECO} title={dicas.precoAntes}>
              {/* Em duas linhas (30/11/2026): numa só, o título alargava a coluna inteira. */}
              Preço antes
              <br />
              reforma
            </th>
            {/* Só leitura (Gabriel, 23/12/2026), ao lado do preço simulado, para comparar. */}
            <th
              className={cn(TH_NUM, "col-interna")}
              style={TH_FUNDO_PRECO}
              title="O preço da oferta que vale hoje para o produto, na filial e na região dela (PCPRECOPROM.PRECOFIXO). Com mais de uma oferta, a de maior preço. Zero: sem oferta nessa região."
            >
              Preço
              <br />
              oferta
            </th>
            <th
              className={cn(TH_NUM, "col-interna")}
              style={TH_FUNDO_PRECO}
              title="O preço revista da tabela de preço (PCTABPR.PRECOREVISTA), na região da filial. Zero: não cadastrado."
            >
              Preço
              <br />
              revista
            </th>
            {/* A última da grade, com o Preço revista à esquerda (Gabriel, 29/12/2026). */}
            <CabecalhoDoPrecoSugerido />
          </tr>
        </thead>
        <tbody>
          {novos.length > 0 && (
            <>
              <TituloDoGrupo texto={`Produtos novos simulados (${novos.length})`} colunas={colunasVisiveis} />
              {novos.map(({ produto, chave }, i) => (
                <Linha
                  key={chave}
                  produto={produto}
                  chave={chave}
                  ajuste={undefined}
                  campos={undefined}
                  modo="novo"
                  fonteDoCustoMedio={fonteDoCustoMedio}
                  onPreco={onPreco}
                  onRedefinir={onRemoverNovo}
                  onAbrir={onAbrirNovo}
                  reforma={contextoDe(produto, chave)}
                  // Na impressão (modo Simulação), o produto novo também se marca (07/12/2026).
                  ordem={ordemDaLinha(pagina, i, true)}
                  paraQue={selecao?.paraQue}
                  selecionada={selecao?.marcadas.has(chave) ?? false}
                  onSelecionar={selecao?.onSelecionar}
                  onAtualizarSelecao={selecao?.onAtualizar}
                />
              ))}
              {linhas.length > 0 && (
                <>
                  {/* Um respiro entre os grupos: o comprador não confunde produto novo com produto
                      da consulta (spec salvar-limpar, 23/11/2026). */}
                  <tr aria-hidden="true">
                    <td colSpan={colunasVisiveis} className="h-5 border-0 p-0" style={{ backgroundColor: "var(--surface-1)" }} />
                  </tr>
                  <TituloDoGrupo texto="Produtos da consulta" colunas={colunasVisiveis} />
                </>
              )}
            </>
          )}
          {linhas.map(({ produto, chave }, i) => (
            <Fragment key={chave}>
            <Linha
              // Com a linha de total, a divisória forte de fim de produto passa para ela.
              fimDoProduto={variasFiliais && linhas[i + 1]?.produto.codProd !== produto.codProd && !totais.has(i)}
              produto={produto}
              chave={chave}
              ajuste={ajustes[chave]}
              campos={camposReforma[chave]}
              modo="consulta"
              fonteDoCustoMedio={fonteDoCustoMedio}
              vencimentoIndisponivel={vencimentoIndisponivel}
              onPreco={onPreco}
              onRedefinir={onRedefinir}
              onAbrir={onAbrir}
              reforma={contextoDe(produto, chave)}
              travas={travasDaCompra?.[chave]}
              onCampoDaCompra={onCampoDaCompra}
              onBaseDaVerba={onBaseDaVerba}
              // Booleanos por linha, e não os conjuntos: o `memo` só redesenha a linha que mudou.
              selecionada={selecao?.marcadas.has(chave) ?? false}
              onSelecionar={selecao?.onSelecionar}
              onAtualizarSelecao={selecao?.onAtualizar}
              paraQue={selecao?.paraQue}
              ordem={ordemDaLinha(pagina, i, false)}
              noCarrinho={noCarrinho?.has(chave) ?? false}
            />
            {totais.has(i) && (
              <LinhaDeTotal
                valores={totais.get(i)!.valores}
                filiais={totais.get(i)!.filiais}
                coberturas={totais.get(i)!.coberturas}
                caixa={caixaQueVale(produto.qtUnitCx)}
              />
            )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
    {/* Página, busca ou classe que ainda não veio do banco: a tabela anterior fica esmaecida e o
        relógio aparece POR CIMA, no centro (Gabriel, 24/11/2026). Página já vista volta do cache
        sem passar por aqui. `pointer-events-none` no fundo: a tabela continua rolável. */}
    {carregando && (
      <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center p-4">
        <ConsultandoProdutos sobreposto />
      </div>
    )}
    </div>
  );
}

/**
 * A linha que abre um grupo dentro da tabela ("Produtos novos simulados", "Produtos da
 * consulta"). Uma célula só, da largura da tabela; o texto fica no CENTRO DA ÁREA VISÍVEL
 * (spec salvar-limpar, 23/11/2026) e acompanha a rolagem lateral: `sticky` com `left: 50%` o
 * segura no meio do que está à vista, e o `translateX(-50%)` centra o próprio texto. Por isso a
 * célula é `text-left`: com `text-center` o texto nasceria no meio da tabela inteira, fora da
 * vista numa tela estreita. Fundo por `backgroundColor` (ver o topo do arquivo).
 */
function TituloDoGrupo({ texto, colunas }: { texto: string; colunas: number }) {
  return (
    <tr className="border-b border-[var(--border-strong)]">
      {/* `colunas`: as visíveis — com grupo encolhido, um colSpan maior criaria colunas fantasmas. */}
      <th scope="colgroup" colSpan={colunas} className={cn(TH_GRUPO, "text-left")} style={TD_FUNDO_SIMULADA}>
        <span className="sticky left-1/2 inline-block -translate-x-1/2">{texto}</span>
      </th>
    </tr>
  );
}

/**
 * Uma linha. `memo`: digitar num preço só redesenha a linha daquele preço.
 */
const Linha = memo(function Linha({
  produto: p,
  chave,
  ajuste,
  campos,
  modo,
  fonteDoCustoMedio,
  vencimentoIndisponivel = false,
  onPreco,
  onRedefinir,
  onAbrir,
  reforma: contexto,
  fimDoProduto = false,
  travas,
  onCampoDaCompra,
  onBaseDaVerba,
  selecionada = false,
  onSelecionar,
  onAtualizarSelecao,
  paraQue = "carrinho",
  ordem = 0,
  noCarrinho = false,
}: {
  produto: ProdutoSimulado;
  chave: string;
  ajuste: AjusteDaLinha | undefined;
  /** Os campos da Reforma efetivos (com a parte dos totais da negociação). */
  campos: CamposDaReforma | undefined;
  modo: "consulta" | "novo";
  /** A fonte do custo médio da consulta (18/12/2026). */
  fonteDoCustoMedio: FonteDoCustoMedio;
  /** A busca do próximo vencimento falhou: a dica da célula diz isso. */
  vencimentoIndisponivel?: boolean;
  onPreco: (chave: string, texto: string) => void;
  onRedefinir: (chave: string) => void;
  onAbrir: (chave: string) => void;
  reforma: ContextoReforma;
  /**
   * A última linha de um produto com várias filiais (01/12/2026): a divisória de baixo fica mais
   * marcada, e o grupo do produto se lê junto. Com uma filial só, nunca.
   */
  fimDoProduto?: boolean;
  /** As células da Compra bloqueadas pelos totais da negociação (02/12/2026). */
  travas?: TravasDaCompra;
  /** Grava qtd. negociada, qtd. bonificada, verba % ou verba (R$/un) — nulo apaga. */
  onCampoDaCompra?: (chave: string, campo: CampoDaCompra, valor: number | null, familia: number | null) => void;
  /** Grava a base da verba % (NET/GROSS) — nulo apaga. */
  onBaseDaVerba?: (chave: string, base: "NET" | "GROSS" | null) => void;
  /** A linha está marcada (para o carrinho ou para imprimir). */
  selecionada?: boolean;
  /** O checkbox da linha: com a linha marcada, marca; nulo, desmarca. Sem ele, sem checkbox. */
  onSelecionar?: (chave: string, marcada: LinhaMarcada | null) => void;
  /** A linha marcada avisa a conta nova (ou nulo, se deixou de poder entrar no carrinho). */
  onAtualizarSelecao?: (chave: string, marcada: LinhaMarcada | null) => void;
  /** Para que é a marcação (07/12/2026): o carrinho (modo Compra) ou a impressão (modo Simulação). */
  paraQue?: ParaQue;
  /** A posição da linha na folha impressa (`ordemDaLinha`). Número, para o `memo` não redesenhar à toa. */
  ordem?: number;
  /** Esta filial deste produto já está no carrinho (03/12/2026): o check verde. */
  noCarrinho?: boolean;
}) {
  const novo = modo === "novo";
  // O campo é o NET: numa simulação salva antes, o NET equivalente (revisão final I1).
  const texto = textoDoNet(p, ajuste);
  // O custo com ST, o NET e o ST de entrada da linha (spec 2026-12-10): um lugar só decide.
  // Sem useMemo: o React Compiler memoiza (a regra preserve-manual-memoization recusava o manual).
  const compra = compraDaLinha(p, ajuste);
  const netDoSql = compraDaLinha(p, undefined).net;
  const invalido = Number.isNaN(lerPreco(texto));
  const simulado = !novo && linhaSimulada(p, ajuste);
  const trocado = (campo: CampoPercentual) => ajuste?.percentuais?.[campo] !== undefined;
  // A caixa da conta: a do cadastro.
  const caixa = caixaQueVale(p.qtUnitCx);
  // Quantas caixas há numa camada e num palete nesta filial.
  const porEmbalagem = caixasDoPalete(p);
  const lastroVezesAltura = paleteNaoConfere(p);

  // A nossa conta, com o preço, os percentuais e o ST que valem na linha. É a entrada do preço
  // novo SEMPRE (spec RTC, seção 3: "as edições de hoje valem para o preço novo") e, desde 28/12/2026,
  // da Entrada, do Custo e da Saída. No Preço antes reforma, só quando a linha está simulada — sem
  // edição, ele mostra o SQL, como veio (A3).
  const conta = useMemo(
    () => (novo ? null : linhaCalculada(p, ajuste)),
    [novo, p, ajuste],
  );
  const r = simulado ? conta : null;

  // O preço novo: uma vez por linha, e de novo só quando a linha, o cenário ou as alíquotas mudam.
  // Produto novo fica fora (sem NCM nem classe): "—".
  const reforma = useMemo(
    () =>
      conta === null
        ? null
        : reformaDaLinha(
            {
              produto: p,
              linha: conta,
              percentuais: percentuaisEfetivos(p, ajuste),
              st: stEfetivo(p, ajuste),
              campos,
            },
            contexto,
          ),
    [conta, p, ajuste, campos, contexto],
  );
  const pc = simulado ? percentuaisEfetivos(p, ajuste) : percentuaisDe(p);

  // A LINHA MARCADA (spec 2026-12-07-simulador-impressao-da-grade-design): o que a seleção guarda
  // desta linha. No carrinho, só com pedido (qtd. negociada e preço novo — a regra do quadro); na
  // impressão, toda linha, com o contexto da Reforma desta página. A mesma conta do "marcar todos".
  const marcada = useMemo<LinhaMarcada | null>(
    () =>
      onSelecionar
        ? linhaMarcada({ chave, ordem, novo, produto: p, ajuste, campos, contexto, travas, caixa }, paraQue)
        : null,
    [onSelecionar, chave, ordem, novo, p, ajuste, campos, contexto, travas, caixa, paraQue],
  );
  // A linha MARCADA acompanha as edições: a cada conta nova, a seleção guarda a nova; se a linha
  // deixou de poder entrar no carrinho, sai da seleção sozinha (spec 2026-12-04-carrinho-por-selecao-design).
  useEffect(() => {
    if (selecionada) onAtualizarSelecao?.(chave, marcada);
  }, [selecionada, marcada, chave, onAtualizarSelecao]);

  const vl = <K extends keyof NonNullable<typeof r> & keyof ProdutoSimulado>(k: K) =>
    (r ? r[k] : p[k]) as number | null;

  const prFuturo = vl("prFuturo");
  const prFinal = vl("prFinal");
  const indice = vl("indice");
  // D16: índice ≤ 0 (impostos + margem ≥ 100%) não tem preço que faça sentido.
  const semPreco = indice === null || indice <= 0 || prFuturo === null;
  // A Entrada, o Custo e a Saída: as MESMAS parcelas do quadro (28/12/2026). Produto novo não vai à
  // calculadora: fica com a conta de antes da Reforma, como o quadro dele.
  const impostos = novo ? impostosDoProdutoNovo(p, pc) : impostosDaLinha(reforma);
  const { entrada, custo, saida } = impostos ?? {};
  const semNumero = motivoSemConta(reforma);
  const semCreditoDeIcms = !novo && p.simplesNacional === "S";
  const variacao =
    simulado && !semPreco && p.prFinal !== null && prFinal !== null ? prFinal - p.prFinal : null;

  const temAjuste = ajuste !== undefined;

  return (
    // A LINHA DO DRE (TabelaDre.tsx): o realce sob o ponteiro mora no globals.css ("A LINHA SOB O
    // PONTEIRO"), que o pinta célula a célula — um `hover:bg-…` aqui o dobraria nas células
    // comuns e não chegaria às que têm fundo próprio. A zebra é a do DRE, mas só em linha não
    // simulada: `odd:` tem especificidade maior e apagaria o fundo da simulada.
    // O F2 em qualquer campo da linha abre o quadro do produto (Gabriel, 02/12/2026): o título saiu
    // do caminho do Tab, e o teclado precisa de outro jeito de chegar ao quadro.
    <tr
      className={cn(
        "group border-b border-[var(--border)]",
        simulado ? "bg-[var(--linha-editada)]" : "odd:bg-[var(--zebra)]",
        fimDoProduto && "fim-de-produto",
      )}
      onKeyDown={(e) => {
        if (e.key === "F2") {
          e.preventDefault();
          onAbrir(chave);
          return;
        }
        // As setas andam pelos mesmos campos do Tab (Gabriel, 04/12/2026).
        navegarComSetas(e);
      }}
    >
      {/*
        UMA COLUNA FIXA SÓ, com o código dentro (spec de 23/11/2026, objetivo 2). Duas colunas
        fixas lado a lado é o defeito documentado no globals.css: o navegador não respeita a
        largura pedida, e os valores passam pela fresta entre elas. Desde 24/11/2026 a célula tem
        DUAS PARTES (`.codigo-e-produto`): o código com o fornecedor embaixo, e o produto.

        A marca da linha simulada é uma sombra por dentro à esquerda — com `border-collapse` a
        borda é da tabela, e não da célula. O fundo vai por `style` (ver o topo do arquivo).
      */}
      <td
        className={cn(
          "py-[var(--celula-y)] align-top celula-descricao largura-codigo-e-produto",
          // A marca da simulada mora no globals.css (`marca-simulada`): a célula fixa tem também a
          // divisória da direita, e box-shadow não soma entre regras (02/12/2026).
          simulado && "marca-simulada",
        )}
        style={simulado ? TD_FUNDO_EDITADA : undefined}
      >
        {/* O produto inteiro é o botão do quadro (D21): é onde a mão vai para "abrir o item". */}
        {/* Fora do Tab (Gabriel, 02/12/2026): o Tab anda só pelos campos de digitação, de linha em
            linha. Pelo teclado, o quadro abre com F2 num campo da linha. */}
        <button
          type="button"
          tabIndex={-1}
          onClick={() => onAbrir(chave)}
          className={cn(FOCO, "codigo-e-produto w-full text-left")}
          title={`${p.descricao}\n${novo ? "Abrir o quadro para editar" : "Abrir o quadro do produto"} (F2 num campo da linha)`}
        >
          {/* A parte do código: o código do produto e, embaixo, o fornecedor (código e nome curto,
              o nome inteiro no title). No produto novo, "Simulado" (Gabriel, 24/11/2026). */}
          <span className="min-w-0 px-[var(--celula-x)]">
            {novo ? (
              <span className="rounded-[var(--radius-sm)] bg-[var(--primary-dim)] px-1.5 py-0.5 text-[length:var(--fs-apoio)] font-medium text-[var(--primary)]">
                Simulado
              </span>
            ) : (
              <>
                <span className="tabular block text-[var(--text-primary)]">{p.codProd}</span>
                <span
                  className="mt-0.5 block truncate text-[length:var(--fs-apoio)] text-[var(--text-muted)]"
                  title={p.fornecedor ? `Fornecedor ${p.codFornec} · ${p.fornecedor}` : undefined}
                >
                  <span className="tabular">{p.codFornec ?? "—"}</span>
                  {p.fornecedor && ` · ${p.fornecedor}`}
                </span>
              </>
            )}
          </span>
          <span className="min-w-0 px-[var(--celula-x)]">
            <span className="line-clamp-2 text-[var(--text-primary)] group-hover:text-[var(--primary)]">
              {p.descricao}
            </span>
            {/* O NCM e a tributação saíram daqui para coluna própria, depois do CST (Gabriel,
                26/11/2026). Fica só o aviso do produto hipotético, que não tem NCM. */}
            {novo && (
              <span className="mt-0.5 block text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                Produto hipotético · percentuais digitados
              </span>
            )}
          </span>
          {/* A filial da linha (várias filiais, 01/12/2026): o mesmo produto vem uma vez por filial,
              em linhas seguidas, e cada uma diz a sua. */}
          <span className="tabular min-w-0 px-1 text-center text-[var(--text-secondary)]">
            {p.codFilial ? `F${p.codFilial.trim()}` : ""}
          </span>
        </button>
      </td>

      <td className={cn(TD, "text-center font-semibold text-[var(--text-secondary)]")}>{novo ? "—" : (p.classeVenda ?? "—")}</td>
      <td className={cn(TD, "col-interna text-center font-semibold text-[var(--text-secondary)]")}>{novo ? "—" : (p.classeComissao ?? "—")}</td>
      {/* Divisória fina (col-interna) entre Classe, Classe de tributação e CST (Gabriel, 25/11/2026). */}
      <td className={cn(TD, "col-interna tabular text-center whitespace-nowrap text-[var(--text-secondary)]")}>{p.cClassTrib ?? "—"}</td>
      <td className={cn(TD, "col-interna tabular text-center whitespace-nowrap text-[var(--text-secondary)]")}>{p.cst ?? "—"}</td>
      {/* NCM e a tributação de CBS do NCM, em coluna própria (Gabriel, 26/11/2026). Antes
          ficavam embaixo do nome do produto. Tributação longa quebra em até duas linhas. */}
      {/* Grade compacta (03/12/2026, só na leitura padrão): o globals.css esconde a tributação
          (`trib-do-ncm`) e solta a largura (`ncm-da-grade`); ela fica na dica da célula. */}
      <td
        className={cn(TD, "col-interna text-left text-[length:var(--fs-apoio)] text-[var(--text-secondary)]")}
        title={novo ? undefined : p.descricaoTributacao ?? "sem tributação de CBS"}
      >
        {novo ? (
          "—"
        ) : (
          <span className="ncm-da-grade block w-44">
            <span className="tabular block whitespace-nowrap">NCM {p.ncm ?? "—"}</span>
            <span className="trib-do-ncm line-clamp-2 text-[var(--text-muted)]">
              {p.descricaoTributacao ?? "sem tributação de CBS"}
            </span>
          </span>
        )}
      </td>

      {/* ── Estoque (PCEST, Gabriel, 01/12/2026). Nulo fica em branco, a pedido; disponível
          negativo em vermelho. Produto novo não tem estoque: em branco. ── */}
      <td className={cn(TD_NUM, "col-bloco text-[var(--text-secondary)]")}>{quantidade(p.qtEstGer)}</td>
      <td className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")}>{quantidade(p.qtReserv)}</td>
      <td className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")}>{quantidade(p.qtBloqueada)}</td>
      <td
        className={cn(
          TD_NUM,
          "col-interna font-semibold",
          p.estoqueDisponivel !== null && p.estoqueDisponivel < 0 ? "text-[var(--negative)]" : "text-[var(--text-primary)]",
        )}
      >
        {quantidade(p.estoqueDisponivel)}
      </td>
      <CelulaDoVencimento data={p.proxVencimento ?? null} novo={novo} indisponivel={vencimentoIndisponivel} />

      {/* ── Vendas da filial (02/12/2026; data mart, líquidas, desde 17/12/2026). Produto novo: em branco. ── */}
      {/* Do mais antigo ao corrente (03/12/2026), como os títulos. */}
      <td className={cn(TD_NUM, "col-bloco text-[var(--text-secondary)]")}>{quantidade(p.qtVendMes3)}</td>
      <td className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")}>{quantidade(p.qtVendMes2)}</td>
      <td className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")}>{quantidade(p.qtVendMes1)}</td>
      <td className={cn(TD_NUM, "col-interna text-[var(--text-primary)]")}>{quantidade(p.qtVendMes)}</td>
      <CelulasDaCobertura produto={p} />

      {/* ── Compra: o custo médio (18/12/2026), só leitura, da fonte da consulta; vazio = "—" ── */}
      <CelulaDoCustoMedio produto={p} fonte={fonteDoCustoMedio} />
      {/* ── O custo com ST (só leitura desde 10/12/2026) e o ↺ da linha ── */}
      <td className={cn(TD, "col-interna")} style={TD_FUNDO_COMPRA}>
        <div className="flex items-center justify-end gap-1">
          <span
            className={cn(
              "tabular py-1",
              compra.netDigitado || (simulado && texto !== "") ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]",
            )}
          >
            {formatarValor4(compra.custo)}
          </span>
          {/* Fora do Tab (Gabriel, 02/12/2026): desfaz a linha inteira, e não deve ser apertado por
              engano no meio da digitação. Pelo mouse continua; o Esc no NET limpa o NET. */}
          <button
            type="button"
            tabIndex={-1}
            onClick={() => onRedefinir(chave)}
            title={novo ? "Remover este produto novo" : "Voltar a linha ao SQL: preço, percentuais, ST e campos da Reforma"}
            aria-label={novo ? `Remover o produto novo ${p.descricao}` : `Voltar o produto ${p.codProd} ao SQL`}
            className={cn(
              FOCO,
              // `nao-imprime`: o ↺/✕ é controle, não valor (impressão da grade, 07/12/2026).
              "nao-imprime grid size-6 place-items-center text-[var(--text-muted)] hover:bg-[var(--surface-3)]",
              novo ? "hover:text-[var(--negative)]" : "hover:text-[var(--text-primary)]",
              !novo && !temAjuste && "invisible",
            )}
          >
            {novo ? "✕" : "↺"}
          </button>
        </div>
        {/* D13: sem última compra o SQL entra com zero, e não com o custo de reposição. */}
        {!novo && !invalido && p.vlUltPCompra === 0 && !simulado && (
          <div className="mt-0.5 text-center text-[length:var(--fs-apoio)] text-[var(--warning)]">sem última compra</div>
        )}
      </td>
      {/* ── O NET sem ST: o campo editável do custo (D10; NET desde 10/12/2026) ── */}
      <td className={cn(TD, "col-interna")} style={TD_FUNDO_COMPRA}>
        <div className="flex items-center justify-center gap-1">
          {novo ? (
            <span className="tabular py-1">{formatarValor4(compra.net)}</span>
          ) : (
            <input
              aria-label={`Custo NET (sem ST) do produto ${p.codProd}`}
              inputMode="decimal"
              value={texto}
              placeholder={formatarValor4(netDoSql)}
              data-campo-preco
              data-campo="custoCompra"
              onChange={(e) => onPreco(chave, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") onPreco(chave, "");
                if (e.key === "Enter") {
                  e.preventDefault();
                  irParaOutroPreco(e.currentTarget, e.shiftKey ? -1 : 1);
                }
              }}
              className={cn(
                // `em`, e não `rem`: na leitura ampliada a fonte vai de 14 para 18px sem mudar a
                // raiz, e uma largura em rem cortaria `1.234,567`.
                // `campo-custo-compra`: 6,5em na grade compacta (03/12/2026, leitura padrão; globals.css).
                "campo-custo-compra tabular h-8 w-[8.5em] rounded-[var(--radius-sm)] border bg-[var(--surface-1)] px-2 text-right",
                "focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
                invalido
                  ? "border-[var(--negative)] text-[var(--negative)]"
                  : simulado && texto !== ""
                    ? "border-[var(--primary)] text-[var(--text-primary)]"
                    : "border-[var(--border-strong)] text-[var(--text-primary)]",
              )}
            />
          )}
        </div>
        {invalido && (
          <div className="mt-0.5 text-center text-[length:var(--fs-apoio)] text-[var(--negative)]">Custo inválido</div>
        )}
      </td>
      {/* ── O ST de entrada, só leitura, com o % embaixo (Gabriel, 10/12/2026: o comprador vê o
          percentual mesmo quando o ST não vem destacado) ── */}
      <td className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")} style={TD_FUNDO_COMPRA}>
        {formatarValor4(compra.stEntrada)}
        <span className="block text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          {formatarPercentualLivre(percentualStEntrada(p))}%
        </span>
      </td>
      {/* ── As unidades por caixa do cadastro (Gabriel, 23/12/2026), só leitura: a caixa que a conversão usa.
          Produto novo não tem cadastro. ── */}
      <td className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")} style={TD_FUNDO_COMPRA}>
        {novo ? "—" : quantidade(caixa)}
      </td>
      {/* ── O palete do cadastro da filial, só leitura (Gabriel, 28/12/2026) ── */}
      {(["qtTotPal", "lastroPal", "alturaPal"] as const).map((campo) => (
        <td
          key={campo}
          className={cn(TD_NUM, "col-interna", campo === "qtTotPal" && lastroVezesAltura !== null ? "text-[var(--warning)]" : "text-[var(--text-secondary)]")}
          style={TD_FUNDO_COMPRA}
          title={campo === "qtTotPal" && lastroVezesAltura !== null ? `A revisar: lastro × altura dá ${quantidade(lastroVezesAltura)} caixas.` : undefined}
        >
          {quantidade(p[campo] ?? null) || "—"}
        </td>
      ))}
      {/* As Caixas, as Camadas e os Paletes negociados e a Qtd. negociada (28/12/2026): quatro jeitos de digitar a
          mesma quantidade, que se guarda em unidades. Só fecha caixa inteira. Produto novo: vazio. */}
      {([
        ["caixas", 1],
        ["camadas", porEmbalagem.camadas],
        ["paletes", porEmbalagem.paletes],
      ] as const).map(([medida, caixas]) => (
        <td key={medida} className={cn(TD, "col-interna")} style={TD_FUNDO_COMPRA}>
          {!novo && (
            <CelulaDaEmbalagem
              medida={medida}
              porEmbalagem={caixas}
              codProd={p.codProd}
              unidades={ajuste?.reforma?.qtdComprada ?? null}
              caixa={caixa}
              onGravar={(valor) => onCampoDaCompra?.(chave, "qtdComprada", valor, familiaDoProduto(p))}
            />
          )}
        </td>
      ))}
      <td className={cn(TD, "col-interna")} style={TD_FUNDO_COMPRA}>
        {!novo && (
          <CelulaDaQuantidade
            codProd={p.codProd}
            unidades={ajuste?.reforma?.qtdComprada ?? null}
            caixa={caixa}
            onGravar={(valor) => onCampoDaCompra?.(chave, "qtdComprada", valor, familiaDoProduto(p))}
          />
        )}
      </td>
      {/* Un. bonificadas, verba %, sell in %, sell out %, base da verba e verba (R$/un), editáveis (Gabriel, 02/12/2026; a
          verba % e a base desde 03/12/2026; o sell in e o sell out desde 30/12/2026). A bonificada é livre: não precisa
          fechar caixa (C7). A verba total % é só a soma dos três percentuais: texto, fora do Tab e das setas. Produto
          novo: vazio. */}
      {(["qtdBonificada", "verbaPct", "sellInPct", "sellOutPct", "verbaTotalPct", "baseVerba", "verbaFixa"] as const).map((campo) => (
        <td key={campo} className={cn(TD, "col-interna")} style={TD_FUNDO_COMPRA}>
          {novo ? null : campo === "baseVerba" ? (
            <CelulaDaBase
              rotulo={`Base da verba do produto ${p.codProd}`}
              base={ajuste?.reforma?.baseVerba ?? null}
              falta={faltaBaseDaVerba(ajuste?.reforma)}
              onGravar={(base) => onBaseDaVerba?.(chave, base)}
            />
          ) : campo === "verbaTotalPct" ? (
            <VerbaTotal campos={ajuste?.reforma} />
          ) : (
            <CelulaDaCompra
              campo={campo}
              rotulo={`${ROTULO_DA_COMPRA[campo]} do produto ${p.codProd}`}
              gravado={ajuste?.reforma?.[campo] ?? null}
              trava={travas?.[campo] ?? null}
              onGravar={(valor) => onCampoDaCompra?.(chave, campo, valor, familiaDoProduto(p))}
            />
          )}
        </td>
      ))}
      {/* O CHECKBOX DO CARRINHO (04/12/2026; antes, o 🛒 com uma pergunta por linha): só com qtd.
          negociada e preço novo (a regra do quadro), e FORA DO TAB — quem usa o teclado vai pelo quadro
          (F2). O CHECK VERDE (03/12/2026): esta filial deste produto já está no carrinho. Se a linha não
          puder mais entrar (mudou depois de adicionada), fica só o 🛒 apagado com o check: o item
          guardado continua no carrinho. */}
      {/* CENTRADO nos dois sentidos (Gabriel, 03/12/2026): sem o `TD`, que traz `align-top` e `px` da casa —
          o `cn` não resolve conflito, e um `align-middle` somado a ele perderia pela ordem da folha. */}
      {/* `col-selecao`: a coluna sai do papel (globals.css, impressão da grade). */}
      <td className="col-selecao col-interna px-1 py-[var(--celula-y)] text-center align-middle" style={TD_FUNDO_COMPRA}>
        {onSelecionar && marcada !== null ? (
          // O CHECKBOX (spec 2026-12-04-carrinho-por-selecao-design): FORA DO TAB, como o 🛒 era. O check
          // verde ao lado diz que esta filial já está no carrinho; marcar de novo substitui (a pergunta avisa).
          // No modo Simulação, o mesmo checkbox marca para IMPRIMIR (spec 2026-12-07), toda linha.
          <span className="relative inline-flex items-center justify-center">
            <input
              type="checkbox"
              tabIndex={-1}
              checked={selecionada}
              onChange={(e) => onSelecionar(chave, e.target.checked ? marcada : null)}
              title={
                paraQue === "impressao"
                  ? "Marcar para imprimir (Exportar ▸ Imprimir, ou Imprimir marcadas no rodapé)"
                  : noCarrinho
                    ? "Já está no carrinho. Marque para adicionar de novo (substitui)"
                    : "Marcar para adicionar ao carrinho (\"Adicionar ao carrinho\", no rodapé da grade)"
              }
              aria-label={
                paraQue === "impressao"
                  ? `Marcar o produto ${novo ? p.descricao : p.codProd} para imprimir`
                  : noCarrinho
                    ? `Marcar o produto ${p.codProd}, que já está no carrinho, para adicionar de novo`
                    : `Marcar o produto ${p.codProd} para o carrinho`
              }
              className="size-4 cursor-pointer accent-[var(--primary)]"
            />
            {noCarrinho && <CheckVerde />}
          </span>
        ) : (
          onSelecionar &&
          noCarrinho && (
            <span
              title="Já está no carrinho (com os números de quando foi adicionado). Esta linha não calcula mais o preço novo."
              className="relative inline-flex size-6 items-center justify-center"
            >
              <span aria-hidden className="opacity-40">🛒</span>
              <CheckVerde />
              <span className="sr-only">No carrinho</span>
            </span>
          )
        )}
      </td>

      {/* ── Entrada ── */}
      <CelulaDaParcela parcela={entrada?.ipi} semNumero={semNumero} trocado={trocado("percIpi")} original={p.percIpi} bloco />
      <CelulaDaParcela
        parcela={entrada?.icms}
        semNumero={semNumero}
        trocado={trocado("percIcmsEnt") || trocado("percBaseRedEnt")}
        original={p.percIcmCusto}
        titulo={
          semCreditoDeIcms
            ? "Fornecedor do Simples: sem crédito de ICMS."
            : pc.percBaseRedEnt
            ? `ICMS ${formatarPercentualLivre(pc.percIcmsEnt ?? 0)}% com base reduzida a ${formatarPercentualLivre(pc.percBaseRedEnt)}%`
            : undefined
        }
      />
      <CelulaDaParcela parcela={entrada?.pis} semNumero={semNumero} trocado={trocado("perPis")} original={p.perPisEnt} />
      <CelulaDaParcela parcela={entrada?.cofins} semNumero={semNumero} trocado={trocado("perCofins")} original={p.perCofinsEnt} />
      <CelulaDaParcela parcela={entrada?.frete} semNumero={semNumero} trocado={trocado("percFreteFob")} original={p.percFreteFobEnt} />

      {/* Totalizador da Entrada (Gabriel, 30/11/2026, opção A): preço médio + IPI + frete − créditos. */}
      <CelulaDoTotal valor={entrada?.total} semNumero={semNumero} />

      {/* ── Custo ── os créditos de CBS e IBS, a verba e o Totalizador, que é o custo líquido (28/12/2026).
          O % da CBS é o da Receita: trocar a "CBS de hoje" no quadro só mexe no Preço antes reforma. */}
      <CelulaDaParcela
        parcela={custo?.cbs}
        semNumero={semNumero}
        titulo={novo ? undefined : dicaDoCredito(custo?.base, custo?.aproveitado)}
        bloco
      />
      <CelulaDaParcela
        parcela={custo?.ibs}
        semNumero={novo ? "Produto novo: sem a conta da Reforma." : semNumero}
        titulo={dicaDoCredito(custo?.base, custo?.aproveitado)}
      />
      <CelulaDaParcela
        parcela={custo?.verba}
        semNumero={novo ? "Produto novo: sem a conta da Reforma." : semNumero}
        titulo={explicacaoDaVerba(campos)}
      />
      <CelulaDoTotal
        valor={custo?.total}
        semNumero={semNumero}
        titulo={reforma?.caso === "calculado" && reforma.resultado.verbaPassaDoCusto ? AVISO_VERBA_PASSA_DO_CUSTO : undefined}
      />

      {/* ── Saída ── */}
      <CelulaDaParcela parcela={saida?.margem} semNumero={semNumero} trocado={trocado("margem")} original={p.margem} bloco />
      <CelulaDaParcela parcela={saida?.icms} semNumero={semNumero} trocado={trocado("percIcmsSaid")} original={p.percIcmsSaid} />
      <CelulaDaParcela parcela={saida?.pis} semNumero={semNumero} trocado={trocado("perPis")} original={p.perPisSaid} />
      <CelulaDaParcela parcela={saida?.cofins} semNumero={semNumero} trocado={trocado("perCofins")} original={p.perCofinsSaid} />
      <td
        className={cn(TD_NUM, "col-interna")}
        title={
          saida === undefined
            ? semNumero
            : saida.indiceEhD
              ? "O D do quadro: com o ICMS sobre a CBS, é ele que divide o custo, e o resultado é a base de saída, não o CMV."
              : undefined
        }
      >
        {saida === undefined || saida.indice === null ? SEM_NUMERO : saida.indice.toFixed(6).replace(".", ",")}
      </td>
      {/* Totalizador da Saída (30/11/2026, opção A): o CMV, sem o ST — o preço base do quadro. */}
      <CelulaDoTotal valor={saida?.cmv} semNumero={semNumero} />

      {/* ── Reforma (calculadora RTC), antes do Preço desde 29/12/2026 ── */}
      <CelulasReforma reforma={reforma} />

      {/* ── Preço (SQL v2): o ST da tabela de preço e o FINAL em destaque (V1) ── */}
      <td
        // O fundo do grupo Preço também no ST (Gabriel, 30/11/2026): o grupo inteiro de uma cor.
        style={TD_FUNDO_PRECO}
        className={cn(TD_NUM, "col-bloco", ajuste?.st !== undefined ? "font-medium text-[var(--primary)]" : "text-[var(--text-secondary)]")}
        title={
          ajuste?.st !== undefined
            ? `Alterado no quadro · SQL: ${numero(p.vlSt)}`
            : percentualStEntrada(p) !== 0
              ? `ST de saída, da tabela de preço. O ST de entrada é outro: ${formatarPercentualLivre(percentualStEntrada(p))}% (coluna ST entrada).`
              : undefined
        }
      >
        {numero(vl("vlSt"))}
      </td>
      <td className={cn(TD_NUM, "col-interna")} style={TD_FUNDO_PRECO}>
        {semPreco ? (
          <span
            className="text-[var(--warning)]"
            title={`Impostos + margem ≥ 100%: o índice é ${indice ?? "nulo"}. O resultado da conta é ${prFinal === null ? "nulo" : formatarValor4(prFinal)}.`}
          >
            — <span className="text-[length:var(--fs-apoio)]">impostos + margem ≥ 100%</span>
          </span>
        ) : (
          <>
            <div className="font-semibold text-[var(--text-primary)]">{numero(prFinal)}</div>
            {variacao !== null && variacao !== 0 && (
              // Cor neutra de propósito: preço subir não é "ruim" nem "bom" por si — é o que a
              // simulação quer mostrar. A seta diz o sentido sem julgar.
              <div
                className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]"
                title={`SQL: ${numero(p.prFinal)}`}
              >
                {variacao > 0 ? "▲ +" : "▼ −"}
                {formatarValor4(Math.abs(variacao))}
              </div>
            )}
          </>
        )}
      </td>
      {/* A oferta de hoje e o preço revista, só leitura (Gabriel, 23/12/2026) */}
      <td className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")} style={TD_FUNDO_PRECO}>
        {numero(p.precoOferta ?? null)}
      </td>
      <td className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")} style={TD_FUNDO_PRECO}>
        {numero(p.precoRevista ?? null)}
      </td>
      <CelulaDoPrecoSugerido reforma={reforma} />
    </tr>
  );
});

/**
 * Enter leva ao preço da linha de baixo; Shift+Enter, ao de cima (D20).
 *
 * <b>Pela ordem do DOM</b>, e não pelo índice dos dados: é a ordem que a pessoa vê, já com a
 * busca aplicada. O campo de destino vem com o texto selecionado, para digitar por cima, e
 * rola para a vista sem pular a página inteira.
 */
/**
 * O que a tabela recebe da página para a seleção: o carrinho no modo Compra, a impressão no modo
 * Simulação (spec 2026-12-07-simulador-impressao-da-grade-design). A seleção guarda `LinhaMarcada`.
 */
export interface SelecaoNaGrade {
  /** Para que é a marcação: decide quais linhas podem ser marcadas e os textos da coluna. */
  paraQue: ParaQue;
  /** As chaves (na tela) das linhas marcadas. */
  marcadas: ReadonlySet<string>;
  /** O checkbox da linha: com a linha marcada, marca; nulo, desmarca. */
  onSelecionar: (chave: string, marcada: LinhaMarcada | null) => void;
  /** A linha marcada com uma conta nova (nulo: deixou de poder entrar no carrinho). */
  onAtualizar: (chave: string, marcada: LinhaMarcada | null) => void;
  /** O "marcar todos": marca (ou desmarca) estas linhas, as da página que podem ser marcadas. */
  onMarcarPagina: (linhas: LinhaMarcada[], marcar: boolean) => void;
}

/**
 * O "MARCAR TODOS" do título da coluna (spec 2026-12-04-carrinho-por-selecao-design): as linhas DESTA
 * página que podem ser marcadas. Meio marcado quando só parte delas está marcada; com todas,
 * desmarca. Fora do Tab, como os checkboxes das linhas.
 *
 * As linhas saem da mesma conta das linhas (`linhaMarcada`), feita aqui de novo para a página
 * inteira — no máximo uma página. No carrinho, só as que podem entrar; na impressão (modo Simulação,
 * 07/12/2026), todas, com os produtos novos.
 */
function MarcarTodos({
  linhas,
  novos,
  pagina,
  ajustes,
  camposReforma,
  travasDaCompra,
  contextoDe,
  selecao,
}: {
  linhas: { produto: ProdutoSimulado; chave: string }[];
  novos: { produto: ProdutoSimulado; chave: string }[];
  pagina: number;
  ajustes: Readonly<Record<string, AjusteDaLinha>>;
  camposReforma: Readonly<Record<string, CamposDaReforma | undefined>>;
  travasDaCompra?: Readonly<Record<string, TravasDaCompra>>;
  /** O contexto da Reforma de cada linha (o da filial, ou o da página). */
  contextoDe: (produto: ProdutoSimulado, chave: string) => ContextoReforma;
  selecao: SelecaoNaGrade;
}) {
  const imprimir = selecao.paraQue === "impressao";
  const marcaveis = useMemo(() => {
    const daConsulta = linhas.flatMap(({ produto, chave }, i) => {
      const m = linhaMarcada(
        {
          chave,
          ordem: ordemDaLinha(pagina, i, false),
          novo: false,
          produto,
          ajuste: ajustes[chave],
          campos: camposReforma[chave],
          contexto: contextoDe(produto, chave),
          travas: travasDaCompra?.[chave],
          caixa: caixaQueVale(produto.qtUnitCx),
        },
        selecao.paraQue,
      );
      return m === null ? [] : [m];
    });
    // Os produtos novos não têm ajuste nem campos: a linha deles mostra o que foi digitado no quadro.
    const dosNovos = novos.flatMap(({ produto, chave }, i) => {
      const m = linhaMarcada(
        { chave, ordem: ordemDaLinha(pagina, i, true), novo: true, produto, ajuste: undefined, campos: undefined, contexto: contextoDe(produto, chave), travas: undefined },
        selecao.paraQue,
      );
      return m === null ? [] : [m];
    });
    return [...dosNovos, ...daConsulta];
  }, [linhas, novos, pagina, ajustes, camposReforma, travasDaCompra, contextoDe, selecao.paraQue]);
  const estado = estadoDaPagina(
    selecao.marcadas,
    marcaveis.map((m) => m.chave),
  );
  // `indeterminate` só existe como propriedade do elemento, não como atributo do HTML.
  const caixa = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (caixa.current) caixa.current.indeterminate = estado === "algumas";
  }, [estado]);
  const nenhuma = marcaveis.length === 0;
  // O TÍTULO DA COLUNA (Gabriel, 04/12/2026): "Adicionar ao carrinho" em cima do "marcar todos", em
  // duas linhas como os vizinhos ("Verba / (R$/un)"). O título e a caixa são um `label` só: clicar
  // no texto também marca. A dica é a que o Gabriel pediu; com tudo marcado, diz que desmarca.
  // No modo Simulação, "Marcar para imprimir" (07/12/2026).
  const dica = nenhuma
    ? imprimir
      ? "Nenhuma linha nesta página"
      : "Nenhuma linha desta página pode entrar no carrinho (falta qtd. negociada, a quantidade não fecha a caixa ou falta preço novo)"
    : estado === "todas"
      ? "Clique aqui para desmarcar todos"
      : imprimir
        ? "Clique aqui para marcar todos para imprimir"
        : "Clique aqui para adicionar todos";
  return (
    <label title={dica} className={cn("flex flex-col items-center gap-1", nenhuma ? "cursor-not-allowed" : "cursor-pointer")}>
      <span>
        {imprimir ? "Marcar para" : "Adicionar"}
        <br />
        {imprimir ? "imprimir" : "ao carrinho"}
      </span>
      <input
        ref={caixa}
        type="checkbox"
        tabIndex={-1}
        checked={estado === "todas"}
        disabled={nenhuma}
        onChange={() => selecao.onMarcarPagina(marcaveis, estado !== "todas")}
        aria-label={imprimir ? "Marcar todas as linhas desta página para imprimir" : "Marcar todas as linhas desta página para o carrinho"}
        className="size-4 cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
      />
    </label>
  );
}

/** O selinho verde com o ✓ no canto do checkbox: a linha já está no carrinho. O `--positive` muda com o tema. */
function CheckVerde() {
  return (
    <span
      aria-hidden
      className="absolute -top-1.5 -right-1.5 grid size-3.5 place-items-center rounded-full border border-[var(--surface-1)] bg-[var(--positive)] text-white"
    >
      <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 6.2 5 8.5l4.5-5" />
      </svg>
    </span>
  );
}


/** A cor do próximo vencimento, nos dois temas: vermelho = já venceu; âmbar = vence logo. */
const COR_DO_VENCIMENTO = {
  vencido: "font-semibold text-[var(--negative)]",
  perto: "font-semibold text-[var(--warning)]",
} as const;

/** O próximo vencimento da filial (28/12/2026), só leitura. Produto novo não tem estoque: em branco. */
function CelulaDoVencimento({ data, novo, indisponivel }: { data: string | null; novo: boolean; indisponivel: boolean }) {
  if (novo) return <td className={cn(TD_NUM, "col-interna")} />;
  const hoje = new Date();
  const sinal = sinalDoVencimento(diasParaVencer(data, hoje));
  return (
    <td
      className={cn(TD_NUM, "col-interna", sinal ? COR_DO_VENCIMENTO[sinal] : "text-[var(--text-secondary)]")}
      title={dicaDoVencimento(data, hoje, indisponivel)}
    >
      {textoDoVencimento(data)}
    </td>
  );
}

/** A cor da cobertura, nos dois temas: vermelho = risco de faltar; âmbar = parado. */
const COR_DA_COBERTURA = {
  falta: "font-semibold text-[var(--negative)]",
  parado: "font-semibold text-[var(--warning)]",
  ok: "text-[var(--text-primary)]",
} as const;

/**
 * O G. Mês e as duas coberturas da linha (spec 2026-12-17-simulador-giro-e-cobertura). O hover de cada
 * célula é a conta com os números da linha (Gabriel, 17/12/2026: "faz com hover as explicações").
 * Produto novo (sem dias úteis lidos do banco): em branco.
 */
/** O custo médio da linha (18/12/2026), com o hover que diz a conta. É a primeira da Compra: leva a divisória. */
function CelulaDoCustoMedio({ produto: p, fonte }: { produto: ProdutoSimulado; fonte: FonteDoCustoMedio }) {
  const valor = custoMedioDaLinha(p, fonte);
  return (
    <td className={cn(TD_NUM, "col-bloco text-[var(--text-secondary)]")} style={TD_FUNDO_COMPRA} title={dicaDoCustoMedio(p, fonte)}>
      {valor === null ? "—" : formatarValor4(valor)}
    </td>
  );
}

/** O G. dia em duas casas, como a 9815 arredonda (18/12/2026). */
const DUAS_CASAS = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function CelulasDaCobertura({ produto: p }: { produto: ProdutoSimulado }) {
  if (p.diasUteisMes === null) {
    return (
      <>
        <td className={cn(TD_NUM, "col-interna")} />
        <td className={cn(TD_NUM, "col-interna")} />
        <td className={cn(TD_NUM, "col-interna")} />
        <td className={cn(TD_NUM, "col-interna")} />
      </>
    );
  }
  const meses = rotulosDasVendas(new Date());
  const giro = giroDoMes(p.qtVendMes1, p.qtVendMes2, p.qtVendMes3);
  const cobertura = coberturaEmMeses(p.estoqueDisponivel, giro);
  const ritmo = ritmoDoMes(p.qtVendMes, p.diasUteisPassados ?? 0, p.diasUteisMes);
  const noRitmo = coberturaNoRitmo(p.estoqueDisponivel, ritmo);
  // O G. dia (18/12/2026): as 4 vendas ÷ os dias úteis do período até hoje, como a 9815.
  const diario = { m0: p.qtVendMes, m1: p.qtVendMes1, m2: p.qtVendMes2, m3: p.qtVendMes3, dias: p.diasUteisGiro };
  return (
    <>
      <td className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")}>{quantidade(giro)}</td>
      <td className={cn(TD_NUM, "col-interna text-[var(--text-secondary)]")} title={dicaDoGiroDiario(diario)}>
        {DUAS_CASAS.format(giroDiario(diario))}
      </td>
      <td
        className={cn(TD_NUM, "col-interna", COR_DA_COBERTURA[sinalDaCobertura(cobertura) ?? "ok"])}
        title={dicaDaCobertura({
          disp: p.estoqueDisponivel,
          m1: p.qtVendMes1,
          m2: p.qtVendMes2,
          m3: p.qtVendMes3,
          rotulos: [meses[3], meses[2], meses[1]],
        })}
      >
        {textoDaCobertura(cobertura)}
      </td>
      <td
        className={cn(TD_NUM, "col-interna", COR_DA_COBERTURA[sinalDaCobertura(noRitmo) ?? "ok"])}
        title={dicaDoRitmo({ disp: p.estoqueDisponivel, ritmo })}
      >
        {textoDoRitmo(ritmo, noRitmo)}
      </td>
    </>
  );
}

/**
 * A LINHA "TOTAL" do produto (spec 2026-12-03-simulador-total-por-produto; Gabriel, 03/12/2026):
 * soma o Estoque, as Vendas e as Qtd. negociada e bonificada das filiais; o resto fica VAZIO, sem
 * "—" ("deixe apenas vazio campos que não terão alteração"). Mais fina que as outras (`linha-de-total`
 * no globals.css). As MESMAS 45 células da linha de produto (42 até a verba % e a base, 44 até o 🛒, 03/12/2026), com as mesmas divisórias e fundos: o CSS
 * das colunas escondidas e as faixas de cor valem para ela. Só leitura: nada de campo nem de F2.
 */
function LinhaDeTotal({
  valores: t,
  filiais,
  coberturas,
  caixa,
}: {
  valores: ValoresDaFilial;
  filiais: number;
  coberturas: ReturnType<typeof coberturaDoProduto>;
  /** A caixa que vale para o produto: é a mesma em todas as filiais. */
  caixa: number;
}) {
  const vazia = (bloco: boolean, style?: React.CSSProperties) => (
    <td className={bloco ? "col-bloco" : "col-interna"} style={style} />
  );
  const vazias = (n: number, style?: React.CSSProperties) =>
    Array.from({ length: n }, (_, k) => <Fragment key={k}>{vazia(k === 0, style)}</Fragment>);
  const soma = (v: number | null, bloco = false, style?: React.CSSProperties) => (
    <td
      // A SOMA EM AZUL (Gabriel, 03/12/2026: "diferencie na cor da fonte"): a cor primária, que existe
      // nos dois temas, separa o total das quantidades de cada filial. Negativo continua vermelho.
      className={cn(TD_NUM, bloco ? "col-bloco" : "col-interna", v !== null && v < 0 ? "text-[var(--negative)]" : "text-[var(--primary)]")}
      style={style}
    >
      {quantidade(v)}
    </td>
  );
  return (
    <tr className="linha-de-total fim-de-produto">
      <td className="celula-descricao largura-codigo-e-produto">
        <span className="block px-[var(--celula-x)] whitespace-nowrap text-[var(--primary)]">
          Total · {filiais} filiais
        </span>
      </td>
      {/* Identificação (5): vazia; a primeira sem divisória forte, como na linha do produto. */}
      {Array.from({ length: 5 }, (_, k) => <Fragment key={k}>{vazia(false)}</Fragment>)}
      {/* Estoque (5): o Próx. venc. (28/12/2026) vazio, data não se soma */}
      {soma(t.qtEstGer, true)}
      {soma(t.qtReserv)}
      {soma(t.qtBloqueada)}
      {soma(t.estoqueDisponivel)}
      {vazia(false)}
      {/* Vendas (7): os 4 meses do mais antigo ao corrente, o G. Mês e as duas coberturas */}
      {soma(t.qtVendMes3, true)}
      {soma(t.qtVendMes2)}
      {soma(t.qtVendMes1)}
      {soma(t.qtVendMes)}
      {/* G. Mês e as duas coberturas do produto: soma antes de dividir, uma vez por filial (17/12/2026). */}
      <td className={cn(TD_NUM, "col-interna text-[var(--primary)]")}>{quantidade(coberturas.giroMes)}</td>
      {/* O G. dia do produto: a soma das filiais, cada uma uma vez (18/12/2026). */}
      <td className={cn(TD_NUM, "col-interna text-[var(--primary)]")} title="G. dia do produto: a soma do G. dia de cada filial.">
        {DUAS_CASAS.format(coberturas.giroDiario)}
      </td>
      <td
        className={cn(TD_NUM, "col-interna", COR_DA_COBERTURA[sinalDaCobertura(coberturas.cobertura) ?? "ok"])}
        title="Meses de estoque pela média de 3 meses, do produto: soma dos disponíveis ÷ soma dos G. Mês das filiais (cada filial uma vez)."
      >
        {textoDaCobertura(coberturas.cobertura)}
      </td>
      <td
        className={cn(TD_NUM, "col-interna", COR_DA_COBERTURA[sinalDaCobertura(coberturas.coberturaRitmo) ?? "ok"])}
        title="Meses de estoque pela venda deste mês, do produto: soma dos disponíveis ÷ soma das vendas do mês projetadas (o ritmo), só das filiais que já têm ritmo."
      >
        {coberturas.coberturaRitmo === null ? "—" : textoDaCobertura(coberturas.coberturaRitmo)}
      </td>
      {/* Compra (20): custo médio (18/12/2026), custo, NET e ST entrada (10/12/2026), Qt unid. cx (23/12/2026) e palete (28/12/2026) vazios,
          caixas; camadas e paletes vazios; negociada, bonificada; verba %, sell in %, sell out %, verba total %, base, verba (R$/un) e o 🛒 vazios (30/12/2026) */}
      {/* O custo médio (18/12/2026): por filial, sem soma. */}
      {vazia(true, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {/* A Qt unid. cx (23/12/2026): é do cadastro, igual em todas as filiais; somar não diz nada. */}
      {vazia(false, TD_FUNDO_COMPRA)}
      {/* O palete (28/12/2026): cada filial monta o seu; somar também não diz nada. */}
      {vazia(false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {/* As caixas do produto (28/12/2026): as unidades somadas ÷ a caixa. */}
      {soma(caixasDasUnidades(t.qtdComprada, caixa), false, TD_FUNDO_COMPRA)}
      {/* Camadas e paletes (28/12/2026): cada filial monta o seu, e a soma não teria um tamanho só. */}
      {vazia(false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {soma(t.qtdComprada, false, TD_FUNDO_COMPRA)}
      {soma(t.qtdBonificada, false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {vazia(false, TD_FUNDO_COMPRA)}
      {/* Entrada (6), Custo (4: CBS, IBS, verba e total, 28/12/2026), Saída (6), Reforma (9) e Preço (5, com o sugerido de 29/12/2026): vazios */}
      {vazias(6)}
      {vazias(4)}
      {vazias(6)}
      {vazias(9)}
      {vazias(5, TD_FUNDO_PRECO)}
    </tr>
  );
}

/**
 * AS SETAS NA GRADE (Gabriel, 04/12/2026: "as setas do teclado precisam navegar entre os inputs que o
 * tab navega"). Os campos do Tab são os marcados com `data-campo`: o custo de compra, as qtd.
 * negociada e bonificada, a verba %, o sell in, o sell out, a base da verba e a verba (R$/un). O resto da linha está fora do
 * Tab (`tabIndex={-1}`) e fica fora das setas também.
 *
 * - ↑ e ↓: o MESMO campo na linha de cima ou de baixo (célula travada pelos totais não é campo: pula).
 * - ← e →: o campo anterior ou o seguinte, na ordem do Tab — inclusive de uma linha para a outra.
 *   Num campo de texto, só quando o cursor já está na ponta (ou o texto todo selecionado, como fica
 *   ao chegar pelo Tab ou pelas setas): no meio do número, a seta continua andando pelo texto.
 * - Na lista da base (NET/GROSS), as setas também navegam; a escolha é pela letra (N, G) ou pelo
 *   Alt+↓, que abre a lista. Senão, ↑ e ↓ trocariam a base sem querer ao passar por ela.
 *
 * Pela ordem do DOM, e não pelo índice dos dados: é a ordem que a pessoa vê, já com a busca.
 */
function navegarComSetas(e: React.KeyboardEvent<HTMLElement>) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const alvo = e.target;
  if (!(alvo instanceof HTMLInputElement || alvo instanceof HTMLSelectElement)) return;
  const campo = alvo.dataset.campo;
  if (!campo) return;
  const tabela = alvo.closest("table");
  if (!tabela) return;
  let destino: HTMLInputElement | HTMLSelectElement | undefined;
  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    const daColuna = Array.from(tabela.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[data-campo="${campo}"]`));
    destino = daColuna[daColuna.indexOf(alvo) + (e.key === "ArrowDown" ? 1 : -1)];
  } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const direita = e.key === "ArrowRight";
    if (alvo instanceof HTMLInputElement && !cursorNaPonta(alvo, direita)) return;
    const todos = Array.from(tabela.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-campo]"));
    destino = todos[todos.indexOf(alvo) + (direita ? 1 : -1)];
  } else {
    return;
  }
  // Na primeira ou na última, a seta não faz nada — mas também não mexe na base nem no texto.
  e.preventDefault();
  if (!destino) return;
  destino.focus();
  if (destino instanceof HTMLInputElement) destino.select();
  destino.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/** O cursor está na ponta para onde a seta aponta, ou o texto todo está selecionado (ou vazio). */
function cursorNaPonta(campo: HTMLInputElement, direita: boolean): boolean {
  const { selectionStart: ini, selectionEnd: fim, value } = campo;
  if (ini === null || fim === null) return true;
  if (ini === 0 && fim === value.length) return true;
  if (ini !== fim) return false;
  return direita ? fim === value.length : ini === 0;
}

function irParaOutroPreco(atual: HTMLInputElement, passo: 1 | -1) {
  const campos = Array.from(
    atual.closest("table")?.querySelectorAll<HTMLInputElement>("input[data-campo-preco]") ?? [],
  );
  const destino = campos[campos.indexOf(atual) + passo];
  if (!destino) return;
  destino.focus();
  destino.select();
  destino.scrollIntoView({ block: "nearest" });
}

/** A marca de coluna em revisão, embaixo do título (Gabriel, 28/12/2026: o QTTOTPAL). */
function EmRevisao() {
  return <span className="block font-normal tracking-normal whitespace-nowrap text-[var(--warning)] normal-case">em revisão</span>;
}

function numero(valor: number | null): string {
  return valor === null ? "—" : formatarValor4(valor);
}

/**
 * Quantidade de estoque (Gabriel, 01/12/2026): sem moeda, até três casas, com separador de
 * milhar e sinal de menos. Nulo vira célula em branco (pedido do Gabriel), e não "—".
 */
const QUANTIDADE = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 });
function quantidade(valor: number | null): string {
  return valor === null ? "" : QUANTIDADE.format(valor);
}

const percentual = (v: number | null) => (v === null ? "—" : `${formatarPercentualLivre3(v)}%`);

const SEM_NUMERO = <span className="text-[var(--text-muted)]">—</span>;

/**
 * Uma parcela da Entrada, do Custo ou da Saída: o valor em reais e, embaixo, o percentual que o gerou.
 * Percentual trocado no quadro fica em azul, com o do SQL no `title` (D25). Sem valor, "—" com o
 * motivo no `title`; sem valor nem percentual (a Reforma não calculou), um "—" só.
 */
function CelulaDaParcela({
  parcela,
  semNumero,
  trocado,
  original,
  titulo,
  bloco,
}: {
  parcela: Parcela | undefined;
  /** Por que falta o número: a dica de quem está sem valor. */
  semNumero?: string;
  trocado?: boolean;
  original?: number | null;
  titulo?: string;
  bloco?: boolean;
}) {
  const { valor = null, pct = null } = parcela ?? {};
  const dica = trocado ? `Alterado no quadro · SQL: ${percentual(original ?? null)}` : titulo;
  return (
    <td className={cn(TD_NUM, bloco ? "col-bloco" : "col-interna")} title={valor === null ? (semNumero ?? dica) : dica}>
      {valor === null ? SEM_NUMERO : <div className="text-[var(--text-primary)]">{numero(valor)}</div>}
      {(valor !== null || pct !== null) && (
        <div className={cn("text-[length:var(--fs-apoio)]", trocado ? "font-medium text-[var(--primary)]" : "text-[var(--text-muted)]")}>
          {percentual(pct)}
        </div>
      )}
    </td>
  );
}

/** O Totalizador de um grupo, em destaque; sem valor, "—" com o motivo no `title`. */
function CelulaDoTotal({ valor, semNumero, titulo }: { valor: number | null | undefined; semNumero?: string; titulo?: string }) {
  const vazio = valor === null || valor === undefined;
  return (
    <td className={cn(TD_NUM, "col-interna font-semibold text-[var(--text-primary)]")} title={vazio ? semNumero : titulo}>
      {vazio ? SEM_NUMERO : numero(valor)}
    </td>
  );
}

/** A dica do crédito de CBS e IBS: a base (a coluna que saiu em 28/12/2026) e, se não for inteiro, o aproveitado. */
function dicaDoCredito(base: number | null | undefined, aproveitado: number | null | undefined): string | undefined {
  if (base === null || base === undefined) return undefined;
  const parte =
    aproveitado === null || aproveitado === undefined || aproveitado === 100
      ? ""
      : aproveitado === 0
        ? " · o CST não gera crédito"
        : ` · fornecedor do Simples: ${formatarPercentualLivre(aproveitado)}% do crédito`;
  return `Base do crédito: ${numero(base)}, o valor da nota do fornecedor sem ST, IPI, ICMS, PIS e COFINS${parte}`;
}

/**
 * A VERBA TOTAL % (spec 2026-12-30-simulador-sell-in-e-sell-out): a soma da verba, do sell in e do sell out digitados, só
 * leitura. A dica conta só os percentuais, com a base de cada um.
 */
function VerbaTotal({ campos }: { campos: CamposDaReforma | undefined }) {
  const total = verbaTotalPct(campos);
  return (
    <span
      title={explicacaoDaVerba({ ...campos, verbaFixa: 0 })}
      className={cn(
        "tabular block py-1 text-right",
        total > 0 ? "font-semibold text-[var(--text-primary)]" : "text-[var(--text-secondary)]",
      )}
    >
      {NUMERO_DA_COMPRA.format(total)}
    </span>
  );
}

/** As células da Compra bloqueadas pelos totais. Mora em lib/edicaoDaCompra.ts desde 07/12/2026 (a linha marcada usa). */
export type { TravasDaCompra } from "@/lib/edicaoDaCompra";

const ROTULO_DA_COMPRA: Record<CampoDaCompra, string> = {
  qtdComprada: "Quantidade negociada",
  qtdBonificada: "Unidades bonificadas",
  verbaPct: "Verba em percentual",
  sellInPct: "Sell in em percentual",
  sellOutPct: "Sell out em percentual",
  verbaFixa: "Verba por unidade",
};

/**
 * A BASE DA VERBA % na grade (spec 2026-12-03-simulador-verba-percentual-na-grade): a mesma lista do
 * quadro do produto — vazia, NET, GROSS. Sem padrão: com verba % e sem base, fica vermelha e a
 * linha fica sem preço novo. Nunca trava (a verba total da negociação substitui só a fixa).
 */
function CelulaDaBase({
  rotulo,
  base,
  falta,
  onGravar,
}: {
  rotulo: string;
  base: "NET" | "GROSS" | null;
  /** Há verba % e nenhuma base: a célula pede a escolha. */
  falta: boolean;
  onGravar: (base: "NET" | "GROSS" | null) => void;
}) {
  return (
    <select
      aria-label={rotulo}
      aria-invalid={falta}
      data-campo="baseVerba"
      title={falta ? "Escolha NET ou GROSS: com verba % e sem base não há preço novo." : undefined}
      value={base ?? ""}
      onChange={(e) => onGravar(e.target.value === "NET" ? "NET" : e.target.value === "GROSS" ? "GROSS" : null)}
      className={cn(
        "h-8 w-[5.5em] rounded-[var(--radius-sm)] border bg-[var(--surface-1)] px-1 text-[var(--text-primary)]",
        "focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
        falta
          ? "border-[var(--negative)] text-[var(--negative)]"
          : base !== null
            ? "border-[var(--primary)]"
            : "border-[var(--border-strong)]",
      )}
    >
      <option value="">—</option>
      <option value="NET">NET</option>
      <option value="GROSS">GROSS</option>
    </select>
  );
}

const NUMERO_DA_COMPRA = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 });

/**
 * Uma célula editável da Compra (02/12/2026). Enquanto a pessoa digita, a célula guarda o TEXTO;
 * fora do foco, mostra o número gravado. Texto válido grava na hora (o preço da linha recalcula);
 * inválido fica em vermelho e não grava; vazio apaga (volta ao padrão, zero); Esc limpa. Com total
 * da negociação, a célula fica bloqueada e mostra a parte do produto.
 */
function CelulaDaCompra({
  campo,
  rotulo,
  gravado,
  trava,
  onGravar,
}: {
  /** O campo da coluna (`data-campo`): as setas ↑ ↓ andam por ele, de linha em linha. */
  campo: CampoDaCompra;
  rotulo: string;
  gravado: number | null;
  trava: { valor: number; dica: string } | null;
  onGravar: (valor: number | null) => void;
}) {
  const [texto, setTexto] = useState<string | null>(null);
  const exibido = gravado === null ? "" : NUMERO_DA_COMPRA.format(gravado).replace(/\./g, "");
  const lido = texto === null ? null : lerCampoDaCompra(texto);
  const invalido = lido !== null && Number.isNaN(lido);
  if (trava) {
    return (
      <span
        title={trava.dica}
        className="tabular block w-[6em] cursor-help rounded-[var(--radius-sm)] border border-dashed border-[var(--border-strong)] px-2 py-1 text-right text-[var(--text-secondary)]"
      >
        {NUMERO_DA_COMPRA.format(trava.valor)}
      </span>
    );
  }
  return (
    <input
      aria-label={rotulo}
      aria-invalid={invalido}
      inputMode="decimal"
      data-campo={campo}
      value={texto ?? exibido}
      placeholder="0"
      onFocus={() => setTexto(exibido)}
      onBlur={() => setTexto(null)}
      onChange={(e) => {
        const novo = e.target.value;
        setTexto(novo);
        const valor = lerCampoDaCompra(novo);
        if (valor === null || !Number.isNaN(valor)) onGravar(valor);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setTexto("");
          onGravar(null);
        }
      }}
      className={cn(
        "tabular h-8 w-[6em] rounded-[var(--radius-sm)] border bg-[var(--surface-1)] px-2 text-right",
        "focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
        invalido
          ? "border-[var(--negative)] text-[var(--negative)]"
          : gravado !== null && gravado !== 0
            ? "border-[var(--primary)] text-[var(--text-primary)]"
            : "border-[var(--border-strong)] text-[var(--text-primary)]",
      )}
    />
  );
}

/**
 * O título de um grupo que encolhe (02/12/2026): o nome e a setinha (▾ aberto, ▸ encolhido), num
 * botão só. Fora do Tab — o Tab da grade anda só pelos campos de digitação; o mouse alterna.
 */
/**
 * O "+/−" de todos os grupos, no canto da grade (03/12/2026): o mesmo quadradinho dos títulos, no
 * tamanho do botão de colunas. Fora do Tab, como os outros botões do cabeçalho.
 */
function BotaoTodosOsGrupos({ tudoAberto, onAlternar }: { tudoAberto: boolean; onAlternar: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      onClick={onAlternar}
      aria-label={tudoAberto ? "Encolher todos os grupos" : "Expandir todos os grupos"}
      title={tudoAberto ? "Encolher todos os grupos (e o nome do produto)" : "Expandir todos os grupos"}
      className="grid size-6 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]"
    >
      <svg aria-hidden viewBox="0 0 10 10" className="size-3" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
        <path d="M2 5h6" />
        {!tudoAberto && <path d="M5 2v6" />}
      </svg>
    </button>
  );
}

function TituloRecolhivel({
  texto,
  recolhido,
  onAlternar,
  dicas,
  cor = "var(--text-muted)",
}: {
  texto: string;
  /** A borda do quadradinho: a cor CHEIA do grupo (as mesmas barras do painel de colunas). */
  cor?: string;
  recolhido: boolean;
  onAlternar: () => void;
  /** [ao expandir, ao encolher]; sem elas, as dos grupos de colunas. */
  dicas?: readonly [string, string];
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-expanded={!recolhido}
      onClick={onAlternar}
      title={
        dicas
          ? dicas[recolhido ? 0 : 1]
          : recolhido
            ? `Expandir ${texto}: mostrar todas as colunas`
            : `Encolher ${texto}: ficar só com o total`
      }
      className={cn(FOCO, "group/titulo inline-flex items-center gap-1.5 uppercase tracking-[inherit] hover:text-[var(--primary)]")}
    >
      {/* O QUADRADINHO "−" / "+" do "Agrupar" do Excel (Gabriel, 03/12/2026: mais visual que a
          setinha, que lembra lista que abre para baixo). "−" encolhe, "+" mostra de volta. Em `em`,
          para crescer com a leitura ampliada; a borda é a cor do grupo, e azul ao passar o mouse. */}
      <span
        aria-hidden
        // `nao-imprime` (07/12/2026): no papel fica só o nome do grupo.
        className="nao-imprime grid size-[1.25em] shrink-0 place-items-center rounded-[3px] border-[1.5px] group-hover/titulo:border-[var(--primary)]!"
        style={{ borderColor: cor }}
      >
        <svg viewBox="0 0 10 10" className="size-[0.75em]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
          <path d="M2 5h6" />
          {recolhido && <path d="M5 2v6" />}
        </svg>
      </span>
      {texto}
    </button>
  );
}
